import roomsData from '@/data/rooms.json'

export type Task = 'door' | 'sensor' | 'np'

/** One piece of work in one room. A suite has three: the door switch, the motion sensor and the night panel. */
export interface Room {
  floor: string
  room: number
  type: string
  task: Task
}

/** Every piece of work, in walking order. */
export const ROOMS = roomsData as Room[]

export const FLOORS = [...new Set(ROOMS.map((room) => room.floor))]

/** Identifies one piece of work: the same room can appear once per task. */
export function itemKey(room: Pick<Room, 'room' | 'task'>): string {
  return `${room.room}:${room.task}`
}

/** Five-digit numbers are the second room of a suite: 13308 belongs to suite 3308. */
export function suiteNumber(room: number): number {
  return room % 10000
}

/** Position of this piece of work among the room's own, e.g. { index: 1, count: 2 } for the second of two. */
export function workInRoom(target: Room): { index: number; count: number } {
  const same = ROOMS.filter((room) => room.room === target.room)
  return { index: same.findIndex((room) => room.task === target.task) + 1, count: same.length }
}
