// The worker's family name, remembered on this phone so it is entered only once.
// localStorage rather than a cookie: it stays on the device and is never sent with any request.
const WORKER_KEY = 'rwc.worker'
export const MAX_WORKER_NAME_LENGTH = 20

export function loadWorker(): string {
  return localStorage.getItem(WORKER_KEY) ?? ''
}

export function saveWorker(name: string): void {
  localStorage.setItem(WORKER_KEY, name)
}

/** Trims spaces (including full-width ones) and returns '' when nothing usable is left. */
export function normalizeWorkerName(input: string): string {
  return input.replace(/[\s　]+/g, ' ').trim().slice(0, MAX_WORKER_NAME_LENGTH)
}
