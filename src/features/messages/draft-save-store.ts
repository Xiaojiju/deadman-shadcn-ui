export function createDraftSaveStore<T>(
  writeDraft: (snapshot: T) => void,
  getTimeLabel: () => string
) {
  const listeners = new Set<() => void>()
  let savedAt: string | null = null

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: () => savedAt,
    save(snapshot: T) {
      try {
        writeDraft(snapshot)
      } catch {
        return
      }
      const time = getTimeLabel()
      if (time === savedAt) return
      savedAt = time
      listeners.forEach((listener) => listener())
    },
  }
}
