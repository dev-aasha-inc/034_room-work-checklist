import roomsData from '@/data/rooms.json'

export type Task = 'door' | 'night'

/** One piece of work in one room. A suite has two: the door switch and the night panel. */
export interface Room {
  floor: string
  room: number
  type: string
  task: Task
}

export const TASK_LABEL: Record<Task, string> = {
  door: 'ドアSW バイパス',
  night: 'ナイトパネル＋音対策',
}

/** Short label for the floor grid, where space is tight. */
export const TASK_SHORT_LABEL: Record<Task, string> = {
  door: 'ドア',
  night: 'ナイト',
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
