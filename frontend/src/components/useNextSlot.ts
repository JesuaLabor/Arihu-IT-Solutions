import { useEffect, useState } from 'react'
import { getSlots } from '../api'

/** The first free consultation time. Undefined while loading, when the request fails and when nothing is free. */
export function useNextSlot() {
  const [start, setStart] = useState<string>()
  useEffect(() => {
    let ac = new AbortController()
    const load = () => {
      if (document.hidden) return
      ac.abort()
      ac = new AbortController()
      setStart((s) => (s && Date.parse(s) > Date.now() ? s : undefined)) // a tab left open must not offer a time that has passed
      getSlots(ac.signal).then(
        (slots) => setStart(slots[0]),
        () => {},
      )
    }
    load()
    document.addEventListener('visibilitychange', load)
    return () => {
      document.removeEventListener('visibilitychange', load)
      ac.abort()
    }
  }, [])
  return start
}
