import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { backend } from '../backend/adapter.js'
import { useToast } from './ToastContext.jsx'
import { usePublish } from './PublishContext.jsx'

/**
 * The data layer for the Flavors and Pricing screens: they read and write
 * through here. (The visual editor keeps its own draft of the words, photos,
 * shows and gift packages: visual/editorData.js.)
 *
 * Writes go through the adapter first and update local state from what comes
 * back, so the UI can never drift from what was actually stored. The one
 * exception is the sold-out toggle, which flips optimistically and rolls back
 * on failure — it is the most-used control in the whole tool and waiting half a
 * second for a checkbox to move feels broken.
 */

const DataContext = createContext(null)

export function DataProvider({ children }) {
  const toast = useToast()
  // Every successful write tells the publisher, which flags the website as
  // behind until she publishes. Failed writes and plain reads don't.
  const { changed } = usePublish()

  const [flavors, setFlavors] = useState([])
  const [pricing, setPricing] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const [nextFlavors, nextPricing] = await Promise.all([
        backend.flavors.list(),
        backend.pricing.get(),
      ])
      setFlavors(nextFlavors)
      setPricing(nextPricing)
    } catch (err) {
      setLoadError(err?.message || "Couldn't load your content.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  // --- flavors -------------------------------------------------------------

  const createFlavor = useCallback(
    async (draft) => {
      const saved = await backend.flavors.create(draft)
      changed()
      setFlavors((prev) => [...prev, saved])
      toast.success(
        'Flavor added',
        backend.feedsSite
          ? `${saved.name} is saved. Publish to put it on the website.`
          : `${saved.name} was added to the sample data.`
      )
      return saved
    },
    [toast, changed]
  )

  const updateFlavor = useCallback(
    async (id, patch) => {
      const saved = await backend.flavors.update(id, patch)
      changed()
      setFlavors((prev) => prev.map((f) => (f.id === id ? saved : f)))
      toast.success('Changes saved', `${saved.name} is up to date.`)
      return saved
    },
    [toast, changed]
  )

  const deleteFlavor = useCallback(
    async (flavor) => {
      await backend.flavors.remove(flavor.id)
      changed()
      setFlavors((prev) => prev.filter((f) => f.id !== flavor.id))
      toast.success('Flavor deleted', `${flavor.name} was deleted.`)
    },
    [toast, changed]
  )

  /** One-field flips from the table row: optimistic, rolled back on failure. */
  const flipFlavor = useCallback(
    async (id, patch, failTitle) => {
      const before = flavors
      setFlavors((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)))
      try {
        const saved = await backend.flavors.update(id, patch)
        changed()
        setFlavors((prev) => prev.map((f) => (f.id === id ? saved : f)))
      } catch (err) {
        setFlavors(before)
        toast.error(failTitle, err?.message || 'Try again in a moment.')
      }
    },
    [flavors, toast, changed]
  )

  const setSoldOut = useCallback(
    (id, soldOut) => flipFlavor(id, { soldOut }, "Couldn't update stock"),
    [flipFlavor]
  )

  // Hidden flavors stay in the dashboard but are left out of the published
  // site (scripts/build-content.mjs), so customers can't see or order them.
  const setHidden = useCallback(
    (id, hidden) => flipFlavor(id, { hidden }, "Couldn't change whether it's on the website"),
    [flipFlavor]
  )

  /**
   * Store a new flavor order, given the order the admin table is showing.
   *
   * The table shows what the site shows: in-stock flavors first, then sold-out
   * ones (`stockFirst`). The stored catalog is NOT grouped that way, and
   * flattening it to match would quietly cost something — the site's sort is
   * stable, so a flavor's catalog slot is what brings it back to its old
   * neighbourhood when it returns to stock. Normalise the catalog and every
   * returning flavor would instead reappear at the end of the in-stock block.
   *
   * So the catalog keeps its shape: walk it, and refill each in-stock slot from
   * the new in-stock sequence and each sold-out slot from the new sold-out
   * sequence. Relative order within each group becomes what the user dragged;
   * the interleaving that survives a stock change is left alone.
   *
   * Optimistic, because waiting on the round trip would snap the row back to
   * where it started and then jump it forward again.
   */
  const reorderFlavors = useCallback(
    async (orderedIds) => {
      const byId = new Map(flavors.map((f) => [f.id, f]))
      const ordered = orderedIds.map((id) => byId.get(id)).filter(Boolean)
      if (ordered.length !== flavors.length) return

      const inStock = ordered.filter((f) => !f.soldOut)
      const soldOut = ordered.filter((f) => f.soldOut)
      let s = 0
      let d = 0
      const next = flavors.map((f) => (f.soldOut ? soldOut[d++] : inStock[s++]))

      if (next.every((f, i) => f.id === flavors[i].id)) return

      const before = flavors
      setFlavors(next)

      try {
        await backend.flavors.reorder(next.map((f) => f.id))
        changed()
      } catch (err) {
        setFlavors(before)
        toast.error("Couldn't save the new order", err?.message || 'Try again in a moment.')
      }
    },
    [flavors, toast, changed]
  )

  // --- pricing -------------------------------------------------------------

  const updatePricing = useCallback(
    async (patch) => {
      const saved = await backend.pricing.update(patch)
      changed()
      setPricing(saved)
      toast.success(
        'Prices saved',
        backend.feedsSite ? 'Publish to put them on the website.' : 'The new prices are stored.'
      )
      return saved
    },
    [toast, changed]
  )

  // --- dev -----------------------------------------------------------------

  const resetSampleData = useCallback(async () => {
    await backend.dev.reset()
    await refresh()
    toast.success(
      'Sample data restored',
      'Every flavor, show and gift package is back to its starting state.'
    )
  }, [refresh, toast])

  const value = useMemo(
    () => ({
      flavors,
      pricing,
      loading,
      loadError,
      refresh,
      updatePricing,
      createFlavor,
      updateFlavor,
      deleteFlavor,
      setSoldOut,
      setHidden,
      reorderFlavors,
      resetSampleData: backend.dev ? resetSampleData : null,
    }),
    [
      flavors,
      pricing,
      loading,
      loadError,
      refresh,
      updatePricing,
      createFlavor,
      updateFlavor,
      deleteFlavor,
      setSoldOut,
      setHidden,
      reorderFlavors,
      resetSampleData,
    ]
  )

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside <DataProvider>')
  return ctx
}
