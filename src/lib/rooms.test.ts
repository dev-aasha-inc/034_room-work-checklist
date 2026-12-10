import { expect, test } from 'vitest'
import { FLOORS, itemKey, ROOMS, suiteNumber, workInRoom } from './rooms'

test('lists 167 door switch jobs, 28 motion sensor jobs and 28 night panel jobs', () => {
  expect(ROOMS.filter((r) => r.task === 'door')).toHaveLength(167)
  expect(ROOMS.filter((r) => r.task === 'sensor')).toHaveLength(28)
  expect(ROOMS.filter((r) => r.task === 'np')).toHaveLength(28)
})

test('leaves out work that was finished before the job started', () => {
  expect(ROOMS.filter((r) => r.room === 3608)).toEqual([])
  expect(ROOMS.filter((r) => [3617, 3621].includes(r.room) && r.task === 'door')).toEqual([])
  expect(ROOMS.find((r) => r.room === 3617 && r.task === 'np')).toBeDefined()
})

test('treats 3923 as an S2 suite like every other xx23 room', () => {
  expect(ROOMS.filter((r) => r.room === 3923).map((r) => r.type)).toEqual(['S2', 'S2', 'S2'])
})

test('lists each piece of work once', () => {
  expect(new Set(ROOMS.map(itemKey)).size).toBe(ROOMS.length)
})

test('lists floors from the lowest to the highest', () => {
  expect(FLOORS).toEqual(['33F', '34F', '35F', '36F', '37F', '38F', '39F', '40F'])
})

test('tells which piece of work in a suite this is', () => {
  const [door, sensor, np] = ROOMS.filter((r) => r.room === 3302)

  expect(workInRoom(door)).toEqual({ index: 1, count: 3 })
  expect(workInRoom(sensor)).toEqual({ index: 2, count: 3 })
  expect(workInRoom(np)).toEqual({ index: 3, count: 3 })
  expect(workInRoom(ROOMS[0])).toEqual({ index: 1, count: 1 })
})

test('maps a connected room to the suite it belongs to', () => {
  expect(suiteNumber(13308)).toBe(3308)
  expect(suiteNumber(3301)).toBe(3301)
})
