import { itemKey, type Room, type Task } from './rooms'

/** A finished piece of work: when (ISO 8601, Japan time) and by whom (the worker's family name). */
export interface Done {
  doneAt: string
  by: string
}

/** A room nobody may work in for now, and why. Blocks stop every piece of work in the room. */
export interface Block {
  reason: string
  at: string
  by: string
}

/** The day's work was declared over: one worker taps it once all the workers have finished. */
export interface DayEnd {
  at: string
  by: string
  /** Anything else done that day, such as a check the hotel asked for. Goes into the daily report. */
  note?: string
}

export interface Records {
  /** Keyed by itemKey(): "3302:door". */
  done: Record<string, Done>
  /** Keyed by room number. */
  blocks: Record<number, Block>
  /** Keyed by the Japan date the work was done: "2026-12-09". */
  dayEnds: Record<string, DayEnd>
}

/** One tap on a device. A null value undoes (unmarks or unblocks). */
export type Op =
  | { kind: 'done'; room: number; task: Task; done: Done | null }
  | { kind: 'block'; room: number; block: Block | null }
  | { kind: 'dayEnd'; date: string; end: DayEnd | null }

export const EMPTY_RECORDS: Records = { done: {}, blocks: {}, dayEnds: {} }

const JST_OFFSET_MS = 9 * 60 * 60 * 1000

function withoutKey<T>(map: Record<string, T>, key: string): Record<string, T> {
  const { [key]: _removed, ...rest } = map
  return rest
}

export function applyOps(base: Records, ops: Op[]): Records {
  return ops.reduce<Records>((records, op) => {
    if (op.kind === 'done') {
      const key = itemKey(op)
      return { ...records, done: op.done ? { ...records.done, [key]: op.done } : withoutKey(records.done, key) }
    }
    if (op.kind === 'dayEnd') {
      return {
        ...records,
        dayEnds: op.end ? { ...records.dayEnds, [op.date]: op.end } : withoutKey(records.dayEnds, op.date),
      }
    }
    return {
      ...records,
      blocks: op.block ? { ...records.blocks, [op.room]: op.block } : withoutKey(records.blocks, String(op.room)),
    }
  }, base)
}

/** Formats an instant as Japan time regardless of the device's own time zone. */
export function toJstIso(date: Date): string {
  return `${new Date(date.getTime() + JST_OFFSET_MS).toISOString().slice(0, 19)}+09:00`
}

/** The calendar date in Japan: "2026-12-09". A working day ends at midnight Japan time. */
export function jstDate(date: Date): string {
  return toJstIso(date).slice(0, 10)
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

/** "2026-12-09" -> "12/9（水）" */
export function formatDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]
  return `${month}/${day}（${weekday}）`
}

/** "2026-11-13T10:42:17+09:00" -> "11/13 10:42:17" */
export function formatJst(iso: string): string {
  return `${iso.slice(5, 7)}/${iso.slice(8, 10)} ${iso.slice(11, 19)}`
}

/** "2026-11-13T10:42:17+09:00" -> "11/13 10:42" */
export function formatJstMinutes(iso: string): string {
  return formatJst(iso).slice(0, 11)
}

export function serializeRecords(records: Records, rooms: Room[], updatedAt: string): string {
  const listed = rooms
    .filter((room) => records.done[itemKey(room)])
    .map(({ room, task }) => ({ room, task, ...records.done[itemKey({ room, task })] }))
  // A record for work that is no longer in the list is kept, never dropped.
  const listedKeys = new Set(rooms.map(itemKey))
  const unlisted = Object.keys(records.done)
    .filter((key) => !listedKeys.has(key))
    .map((key) => {
      const [room, task] = key.split(':')
      return { room: Number(room), task, ...records.done[key] }
    })
  const blocks = Object.keys(records.blocks)
    .map(Number)
    .sort((a, b) => a - b)
    .map((room) => ({ room, ...records.blocks[room] }))
  const dayEnds = Object.keys(records.dayEnds)
    .sort()
    .map((date) => ({ date, ...records.dayEnds[date] }))
  return `${JSON.stringify({ updatedAt, records: [...listed, ...unlisted], blocks, dayEnds }, null, 2)}\n`
}

const LEGACY_NIGHT_TASK = 'night'
const NIGHT_SPLIT: Task[] = ['sensor', 'np']

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

/** Throws on anything unexpected: treating a broken file as empty would overwrite real records. */
export function parseRecords(text: string): Records {
  const file = JSON.parse(text) as { records?: unknown; blocks?: unknown; dayEnds?: unknown } | null
  if (!Array.isArray(file?.records)) throw new Error('Unexpected records file format')
  const blocks = file.blocks ?? []
  const dayEnds = file.dayEnds ?? []
  if (!Array.isArray(blocks) || !Array.isArray(dayEnds)) throw new Error('Unexpected blocks or day ends format')

  const done = Object.fromEntries(
    file.records.flatMap((entry: Record<string, unknown> | null) => {
      if (typeof entry?.room !== 'number' || !isString(entry.task) || !isString(entry.doneAt) || !isString(entry.by)) {
        throw new Error('Unexpected record entry')
      }
      const value = { doneAt: entry.doneAt, by: entry.by }
      // "night" once covered both the motion sensor and the night panel; it now stands for both pieces of work.
      const tasks = entry.task === LEGACY_NIGHT_TASK ? NIGHT_SPLIT : [entry.task]
      return tasks.map((task) => [`${entry.room}:${task}`, value])
    }),
  )
  const blockMap = Object.fromEntries(
    blocks.map((entry: Record<string, unknown> | null) => {
      if (typeof entry?.room !== 'number' || !isString(entry.reason) || !isString(entry.at) || !isString(entry.by)) {
        throw new Error('Unexpected block entry')
      }
      return [entry.room, { reason: entry.reason, at: entry.at, by: entry.by }]
    }),
  )
  const dayEndMap = Object.fromEntries(
    dayEnds.map((entry: Record<string, unknown> | null) => {
      if (!isString(entry?.date) || !isString(entry.at) || !isString(entry.by)) {
        throw new Error('Unexpected day end entry')
      }
      if (entry.note !== undefined && !isString(entry.note)) throw new Error('Unexpected day end note')
      return [entry.date, { at: entry.at, by: entry.by, ...(entry.note ? { note: entry.note } : {}) }]
    }),
  )
  return { done, blocks: blockMap, dayEnds: dayEndMap }
}

/** Pieces of work finished on a Japan date, whoever finished them. */
export function doneOn(records: Records, date: string): number {
  return Object.values(records.done).filter((done) => done.doneAt.startsWith(date)).length
}

export type ItemState = 'done' | 'blocked' | 'open'

/** Done wins over blocked: a room blocked after its work was finished still counts as finished. */
export function itemState(room: Room, records: Records): ItemState {
  if (records.done[itemKey(room)]) return 'done'
  if (records.blocks[room.room]) return 'blocked'
  return 'open'
}

export interface Tally {
  done: number
  /** Work that still counts toward the goal: everything except blocked work that is not done. */
  total: number
  open: number
  /** Rooms (not pieces of work) that are blocked. */
  blockedRooms: number
}

export function tally(rooms: Room[], records: Records): Tally {
  const states = rooms.map((room) => itemState(room, records))
  const done = states.filter((s) => s === 'done').length
  const open = states.filter((s) => s === 'open').length
  const blockedRooms = new Set(rooms.filter((room) => records.blocks[room.room]).map((room) => room.room)).size
  return { done, total: done + open, open, blockedRooms }
}
