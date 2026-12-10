import { describe, expect, test } from 'vitest'
import {
  applyOps,
  doneOn,
  EMPTY_RECORDS,
  formatDay,
  formatJst,
  formatJstMinutes,
  itemState,
  jstDate,
  parseRecords,
  type Records,
  serializeRecords,
  tally,
  toJstIso,
} from './records'
import type { Room } from './rooms'

const ROOMS: Room[] = [
  { floor: '33F', room: 3301, type: 'ST3', task: 'door' },
  { floor: '33F', room: 3302, type: 'S2', task: 'door' },
  { floor: '33F', room: 3302, type: 'S2', task: 'sensor' },
  { floor: '33F', room: 3302, type: 'S2', task: 'np' },
  { floor: '33F', room: 3303, type: 'SK2', task: 'door' },
]
const AKITA = { doneAt: '2026-12-07T10:00:00+09:00', by: '秋田' }
const FURUDATE = { doneAt: '2026-12-07T10:05:00+09:00', by: '古舘' }
const LONG_STAY = { reason: '長期滞在', at: '2026-12-07T09:00:00+09:00', by: '管理者' }
const DAY_END = { at: '2026-12-07T17:02:00+09:00', by: '秋田' }

describe('applyOps', () => {
  test('records who finished a piece of work and when', () => {
    const result = applyOps(EMPTY_RECORDS, [{ kind: 'done', room: 3301, task: 'door', done: AKITA }])

    expect(result.done).toEqual({ '3301:door': AKITA })
  })

  test('keeps the pieces of work in a suite apart', () => {
    const result = applyOps(EMPTY_RECORDS, [
      { kind: 'done', room: 3302, task: 'door', done: AKITA },
      { kind: 'done', room: 3302, task: 'np', done: FURUDATE },
      { kind: 'done', room: 3302, task: 'door', done: null },
    ])

    expect(result.done).toEqual({ '3302:np': FURUDATE })
  })

  test('applies ops in order so a redo after an undo keeps the later time', () => {
    const later = { doneAt: '2026-12-07T10:20:00+09:00', by: '秋田' }

    const result = applyOps(EMPTY_RECORDS, [
      { kind: 'done', room: 3301, task: 'door', done: AKITA },
      { kind: 'done', room: 3301, task: 'door', done: null },
      { kind: 'done', room: 3301, task: 'door', done: later },
    ])

    expect(result.done).toEqual({ '3301:door': later })
  })

  test('blocks and unblocks a room', () => {
    const blocked = applyOps(EMPTY_RECORDS, [{ kind: 'block', room: 3302, block: LONG_STAY }])
    const unblocked = applyOps(blocked, [{ kind: 'block', room: 3302, block: null }])

    expect(blocked.blocks).toEqual({ 3302: LONG_STAY })
    expect(unblocked.blocks).toEqual({})
  })

  test('does not mutate the base records', () => {
    const base: Records = { ...EMPTY_RECORDS, done: { '3301:door': AKITA }, blocks: { 3302: LONG_STAY } }

    applyOps(base, [
      { kind: 'done', room: 3301, task: 'door', done: null },
      { kind: 'block', room: 3302, block: null },
    ])

    expect(base).toEqual({ ...EMPTY_RECORDS, done: { '3301:door': AKITA }, blocks: { 3302: LONG_STAY } })
  })
})

describe('itemState / tally', () => {
  test('a blocked room stops both pieces of work in a suite', () => {
    const records: Records = { ...EMPTY_RECORDS, done: {}, blocks: { 3302: LONG_STAY } }

    expect(itemState(ROOMS[1], records)).toBe('blocked')
    expect(itemState(ROOMS[2], records)).toBe('blocked')
    expect(itemState(ROOMS[0], records)).toBe('open')
  })

  test('finished work stays finished even if its room is blocked afterwards', () => {
    const records: Records = { ...EMPTY_RECORDS, done: { '3302:door': AKITA }, blocks: { 3302: LONG_STAY } }

    expect(itemState(ROOMS[1], records)).toBe('done')
    expect(itemState(ROOMS[2], records)).toBe('blocked')
  })

  test('leaves blocked work out of the goal and counts blocked rooms once', () => {
    const records: Records = { ...EMPTY_RECORDS, done: { '3301:door': AKITA }, blocks: { 3302: LONG_STAY } }

    expect(tally(ROOMS, records)).toEqual({ done: 1, total: 2, open: 1, blockedRooms: 1 })
  })
})

describe('toJstIso', () => {
  test('converts a UTC instant to Japan time with a +09:00 offset', () => {
    expect(toJstIso(new Date('2026-11-13T01:42:17Z'))).toBe('2026-11-13T10:42:17+09:00')
  })

  test('rolls over to the next day in Japan while UTC is still the previous day', () => {
    expect(toJstIso(new Date('2026-11-13T15:30:00Z'))).toBe('2026-11-14T00:30:00+09:00')
  })
})

describe('formatJst', () => {
  test('shows month, day and time to the second', () => {
    expect(formatJst('2026-11-13T10:42:17+09:00')).toBe('11/13 10:42:17')
  })

  test('can stop at the minute', () => {
    expect(formatJstMinutes('2026-11-13T10:42:17+09:00')).toBe('11/13 10:42')
  })
})

describe('serializeRecords / parseRecords', () => {
  const records: Records = {
    done: { '3303:door': FURUDATE, '3302:np': AKITA },
    blocks: { 3302: LONG_STAY },
    dayEnds: { '2026-12-07': DAY_END },
  }

  test('writes work in room-list order with the worker, then blocks by room', () => {
    const file = JSON.parse(serializeRecords(records, ROOMS, '2026-12-07T10:05:01+09:00'))

    expect(file).toEqual({
      updatedAt: '2026-12-07T10:05:01+09:00',
      records: [
        { room: 3302, task: 'np', ...AKITA },
        { room: 3303, task: 'door', ...FURUDATE },
      ],
      blocks: [{ room: 3302, ...LONG_STAY }],
      dayEnds: [{ date: '2026-12-07', ...DAY_END }],
    })
  })

  test('keeps records for work that is not in the room list', () => {
    const withUnlisted: Records = { ...records, done: { ...records.done, '9999:door': AKITA } }

    const file = JSON.parse(serializeRecords(withUnlisted, ROOMS, '2026-12-07T11:00:01+09:00'))

    expect(file.records).toHaveLength(3)
    expect(file.records.at(-1)).toEqual({ room: 9999, task: 'door', ...AKITA })
  })

  test('reads back what it wrote', () => {
    const text = serializeRecords(records, ROOMS, '2026-12-07T10:05:01+09:00')

    expect(parseRecords(text)).toEqual(records)
  })

  test('reads an old night record as both the motion sensor and the night panel', () => {
    const text = JSON.stringify({ records: [{ room: 3323, task: 'night', ...AKITA }] })

    expect(parseRecords(text).done).toEqual({ '3323:sensor': AKITA, '3323:np': AKITA })
  })

  test('keeps the note written when the day was ended', () => {
    const noted: Records = { ...records, dayEnds: { '2026-12-07': { ...DAY_END, note: '3512 照明確認' } } }

    expect(parseRecords(serializeRecords(noted, ROOMS, '2026-12-07T18:00:00+09:00'))).toEqual(noted)
  })

  test('reads a fresh file that has no blocks yet', () => {
    expect(parseRecords('{"updatedAt": null, "records": []}')).toEqual(EMPTY_RECORDS)
  })

  test('throws on malformed content instead of treating it as empty', () => {
    expect(() => parseRecords('not json')).toThrow()
    expect(() => parseRecords('{"records": "oops"}')).toThrow()
    expect(() => parseRecords('{"records": [{"room": 3301, "task": "door", "doneAt": "x"}]}')).toThrow()
    expect(() => parseRecords('{"records": [], "blocks": [{"room": 3302}]}')).toThrow()
    expect(() => parseRecords('{"records": [], "dayEnds": [{"date": "2026-12-07"}]}')).toThrow()
    expect(() =>
      parseRecords('{"records": [], "dayEnds": [{"date": "2026-12-07", "at": "x", "by": "y", "note": 1}]}'),
    ).toThrow()
  })
})

describe('day end', () => {
  test('ends a day and takes it back', () => {
    const ended = applyOps(EMPTY_RECORDS, [{ kind: 'dayEnd', date: '2026-12-07', end: DAY_END }])
    const reopened = applyOps(ended, [{ kind: 'dayEnd', date: '2026-12-07', end: null }])

    expect(ended.dayEnds).toEqual({ '2026-12-07': DAY_END })
    expect(reopened.dayEnds).toEqual({})
  })

  test('uses the Japan date, so work after midnight UTC still belongs to the same day', () => {
    expect(jstDate(new Date('2026-12-07T14:59:00Z'))).toBe('2026-12-07')
    expect(jstDate(new Date('2026-12-07T15:00:00Z'))).toBe('2026-12-08')
  })

  test('labels a date with its weekday', () => {
    expect(formatDay('2026-12-09')).toBe('12/9（水）')
  })

  test('counts the work finished on a date by every worker', () => {
    const records: Records = {
      ...EMPTY_RECORDS,
      done: { '3301:door': AKITA, '3303:door': FURUDATE, '3302:door': { doneAt: '2026-12-08T09:00:00+09:00', by: '秋田' } },
    }

    expect(doneOn(records, '2026-12-07')).toBe(2)
    expect(doneOn(records, '2026-12-08')).toBe(1)
  })
})
