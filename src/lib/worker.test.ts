import { expect, test } from 'vitest'
import { MAX_WORKER_NAME_LENGTH, normalizeWorkerName } from './worker'

test('trims ordinary and full-width spaces', () => {
  expect(normalizeWorkerName('　秋田 ')).toBe('秋田')
})

test('returns an empty name when only spaces were typed', () => {
  expect(normalizeWorkerName(' 　 ')).toBe('')
})

test('cuts overly long input', () => {
  expect(normalizeWorkerName('あ'.repeat(50))).toHaveLength(MAX_WORKER_NAME_LENGTH)
})
