import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import job from '@/data/job.json'
import { GithubError } from './github'
import { applyOps, type Block, EMPTY_RECORDS, type Op, type Records, toJstIso } from './records'
import { ROOMS, type Task } from './rooms'
import { pushOps } from './sync'

/**
 * When true, taps stay on this device and are never sent anywhere (used between jobs and for trying the app out).
 * Set to false for a real job.
 */
export const IS_PRACTICE_MODE = false

// Keys carry the job id, so a phone that was used on an earlier job starts clean.
const STATE_KEY = IS_PRACTICE_MODE ? `rwc.${job.id}.practice.state` : `rwc.${job.id}.state`
const TOKEN_KEY = `rwc.${job.id}.token`
/** Keys from the first job, before they were per job. */
const LEGACY_KEYS = ['rwc.state', 'rwc.token', 'rwc.practice.state']
const RETRY_MS = 15_000
// Other workers' taps show up on this phone within this interval.
const POLL_MS = 60_000
// Statuses GitHub returns when the token is wrong, expired, or cannot see the records repository.
// 403 is left out on purpose: it is also used for temporary rate limits, so it is retried.
const REJECTED_STATUSES = [401, 404]

/**
 * local: no token on this device, records stay here only.
 * waiting: there are unsent taps and the next attempt is scheduled.
 * rejected: GitHub refused the token.
 */
export type SyncStatus = 'local' | 'syncing' | 'synced' | 'waiting' | 'rejected'

interface State {
  /** Records as last confirmed by GitHub. */
  base: Records
  /** Taps made on this device that GitHub has not confirmed yet. */
  pending: Op[]
}

export interface RecordsStore {
  records: Records
  status: SyncStatus
  pendingCount: number
  mark: (room: number, task: Task, done: boolean) => void
  /** Pass a reason to block the room, or null to unblock it. */
  setBlock: (room: number, reason: string | null) => void
  /** Declares the given Japan date's work over, or (ended = false) takes that back. */
  setDayEnded: (date: string, ended: boolean, note?: string) => void
}

/**
 * A field link carries the write token in the URL fragment (#k=...). Keep it on this device only
 * and remove it from the address bar so it is not shared or bookmarked by accident.
 */
export function adoptTokenFromUrl(): void {
  for (const key of LEGACY_KEYS) localStorage.removeItem(key)
  if (IS_PRACTICE_MODE) localStorage.removeItem(TOKEN_KEY)
  const match = /^#k=(.+)$/.exec(window.location.hash)
  if (!match) return
  if (!IS_PRACTICE_MODE) localStorage.setItem(TOKEN_KEY, decodeURIComponent(match[1]))
  window.history.replaceState(null, '', window.location.pathname)
}

function loadState(): State {
  try {
    const saved = JSON.parse(localStorage.getItem(STATE_KEY) ?? 'null') as Partial<State> | null
    if (saved?.base?.done && saved.base.blocks && Array.isArray(saved.pending)) {
      return { base: { ...EMPTY_RECORDS, ...saved.base }, pending: saved.pending }
    }
  } catch {
    // Unreadable local data cannot be recovered; start from what GitHub holds.
  }
  return { base: EMPTY_RECORDS, pending: [] }
}

export function useRecords(worker: string): RecordsStore {
  const [token] = useState(() => (IS_PRACTICE_MODE ? null : localStorage.getItem(TOKEN_KEY)))
  const [state, setState] = useState(loadState)
  const [status, setStatus] = useState<SyncStatus>(token ? 'syncing' : 'local')
  const stateRef = useRef(state)
  const inFlight = useRef(false)

  const commit = useCallback((next: State) => {
    stateRef.current = next
    localStorage.setItem(STATE_KEY, JSON.stringify(next))
    setState(next)
  }, [])

  const sync = useCallback(async () => {
    if (!token || inFlight.current) return
    inFlight.current = true
    setStatus('syncing')
    try {
      // Taps made while a request is in flight are picked up by the next round.
      do {
        const sent = stateRef.current.pending
        const base = await pushOps(token, sent, ROOMS)
        commit({ base, pending: stateRef.current.pending.slice(sent.length) })
      } while (stateRef.current.pending.length > 0)
      setStatus('synced')
    } catch (error) {
      const rejected = error instanceof GithubError && REJECTED_STATUSES.includes(error.status)
      setStatus(rejected ? 'rejected' : 'waiting')
    } finally {
      inFlight.current = false
    }
  }, [token, commit])

  useEffect(() => {
    void sync()
    const syncWhenVisible = () => {
      if (document.visibilityState === 'visible') void sync()
    }
    const timer = setInterval(syncWhenVisible, POLL_MS)
    window.addEventListener('online', sync)
    document.addEventListener('visibilitychange', syncWhenVisible)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', sync)
      document.removeEventListener('visibilitychange', syncWhenVisible)
    }
  }, [sync])

  useEffect(() => {
    if (status !== 'waiting') return
    const timer = setTimeout(sync, RETRY_MS)
    return () => clearTimeout(timer)
  }, [status, sync])

  const push = useCallback(
    (op: Op) => {
      commit({ ...stateRef.current, pending: [...stateRef.current.pending, op] })
      void sync()
    },
    [commit, sync],
  )

  const mark = useCallback(
    (room: number, task: Task, done: boolean) => {
      // The timestamp is taken at the tap, not when the record reaches GitHub.
      push({ kind: 'done', room, task, done: done ? { doneAt: toJstIso(new Date()), by: worker } : null })
    },
    [push, worker],
  )

  const setBlock = useCallback(
    (room: number, reason: string | null) => {
      const block: Block | null = reason ? { reason, at: toJstIso(new Date()), by: worker } : null
      push({ kind: 'block', room, block })
    },
    [push, worker],
  )

  const setDayEnded = useCallback(
    (date: string, ended: boolean, note = '') => {
      const text = note.trim()
      const end = { at: toJstIso(new Date()), by: worker, ...(text ? { note: text } : {}) }
      push({ kind: 'dayEnd', date, end: ended ? end : null })
    },
    [push, worker],
  )

  const records = useMemo(() => applyOps(state.base, state.pending), [state])

  return { records, status, pendingCount: state.pending.length, mark, setBlock, setDayEnded }
}
