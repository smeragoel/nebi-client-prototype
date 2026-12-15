import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react'

type Tour = {
  /** The tour is running (the page is dimmed and a step card is up). */
  active: boolean
  /** Finished, closed or turned down once. The first-visit prompt doesn't come back after that. */
  seen: boolean
  start: () => void
  /** Ends the tour (Done, ✕, Esc, or leaving the page) and marks it seen. */
  stop: () => void
  /** "Not now" on the first-visit prompt. */
  dismissPrompt: () => void
}

const TourContext = createContext<Tour | null>(null)

const SEEN_KEY = 'nebi-prototype:tour-seen'

function readSeen() {
  try {
    return window.localStorage.getItem(SEEN_KEY) === '1'
  } catch {
    return false
  }
}

function writeSeen() {
  try {
    window.localStorage.setItem(SEEN_KEY, '1')
  } catch {
    // Private mode or blocked storage: the prompt just comes back next time.
  }
}

/**
 * Onboarding tour state (UX review `06` 3245:15707). The first-visit prompt shows once per browser (29 Oct decision,
 * design QA F8): "seen" is remembered in localStorage. Help → Take the tour still restarts it.
 */
export function TourProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState(false)
  const [seen, setSeen] = useState(readSeen)

  const start = useCallback(() => setActive(true), [])
  const stop = useCallback(() => {
    setActive(false)
    setSeen(true)
    writeSeen()
  }, [])
  const dismissPrompt = useCallback(() => {
    setSeen(true)
    writeSeen()
  }, [])

  const value = useMemo(() => ({ active, seen, start, stop, dismissPrompt }), [active, seen, start, stop, dismissPrompt])
  return <TourContext.Provider value={value}>{children}</TourContext.Provider>
}

export function useTour() {
  const tour = useContext(TourContext)
  if (!tour) throw new Error('useTour must be used inside TourProvider')
  return tour
}
