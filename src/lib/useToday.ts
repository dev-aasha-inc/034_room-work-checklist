import { useEffect, useState } from 'react'
import { jstDate } from './records'

const CHECK_MS = 60_000

/**
 * Today's date in Japan. A phone left open overnight moves on to the new day by itself,
 * so yesterday's "work is over" screen does not stay up the next morning.
 */
export function useToday(): string {
  const [today, setToday] = useState(() => jstDate(new Date()))

  useEffect(() => {
    const check = () => setToday(jstDate(new Date()))
    const timer = setInterval(check, CHECK_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  return today
}
