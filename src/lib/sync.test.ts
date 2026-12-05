import { afterEach, expect, test, vi } from 'vitest'
import { GithubError } from './github'
import type { Op } from './records'
import type { Room } from './rooms'
import { pushOps } from './sync'

const ROOMS: Room[] = [
  { floor: '33F', room: 3301, type: 'ST3', task: 'door' },
  { floor: '33F', room: 3303, type: 'SK2', task: 'door' },
]
const NOW = new Date('2026-12-07T01:10:00Z')
const AKITA = { doneAt: '2026-12-07T10:00:00+09:00', by: '秋田' }
const FURUDATE = { doneAt: '2026-12-07T10:05:00+09:00', by: '古舘' }
const FURUDATE_OP: Op = { kind: 'done', room: 3303, task: 'door', done: FURUDATE }

function encode(text: string): string {
  return btoa(Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join(''))
}

function decode(base64: string): string {
  return new TextDecoder().decode(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)))
}

function remoteFile(records: unknown[], sha: string, blocks: unknown[] = []) {
  const text = JSON.stringify({ updatedAt: null, records, blocks })
  return new Response(JSON.stringify({ sha, content: encode(text) }), { status: 200 })
}

function stubFetch(...responses: Response[]) {
  const fetchMock = vi.fn<typeof fetch>()
  for (const response of responses) fetchMock.mockResolvedValueOnce(response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function sentFile(fetchMock: ReturnType<typeof stubFetch>, call: number) {
  const [, init] = fetchMock.mock.calls[call]
  const body = JSON.parse(init!.body as string)
  return { sha: body.sha as string, method: init!.method, file: JSON.parse(decode(body.content)) }
}

afterEach(() => vi.unstubAllGlobals())

test('applies pending ops on top of the remote file and writes it back with the fetched sha', async () => {
  const fetchMock = stubFetch(
    remoteFile([{ room: 3301, task: 'door', ...AKITA }], 'sha-1'),
    new Response('{}', { status: 200 }),
  )

  const merged = await pushOps('token', [FURUDATE_OP], ROOMS, NOW)

  expect(merged.done).toEqual({ '3301:door': AKITA, '3303:door': FURUDATE })
  const sent = sentFile(fetchMock, 1)
  expect(sent.method).toBe('PUT')
  expect(sent.sha).toBe('sha-1')
  expect(sent.file.records).toEqual([
    { room: 3301, task: 'door', ...AKITA },
    { room: 3303, task: 'door', ...FURUDATE },
  ])
})

test('keeps Japanese names and reasons intact through the base64 round trip', async () => {
  const fetchMock = stubFetch(remoteFile([], 'sha-1'), new Response('{}', { status: 200 }))
  const block = { reason: 'ホテルの指示', at: '2026-12-07T10:00:00+09:00', by: '古舘' }

  await pushOps('token', [{ kind: 'block', room: 3301, block }], ROOMS, NOW)

  expect(sentFile(fetchMock, 1).file.blocks).toEqual([{ room: 3301, ...block }])
})

test('reads again and replays when another device wrote first, keeping their work', async () => {
  const fetchMock = stubFetch(
    remoteFile([], 'sha-1'),
    new Response('{"message":"conflict"}', { status: 409 }),
    remoteFile([{ room: 3301, task: 'door', ...AKITA }], 'sha-2'),
    new Response('{}', { status: 200 }),
  )

  const merged = await pushOps('token', [FURUDATE_OP], ROOMS, NOW)

  expect(merged.done).toEqual({ '3301:door': AKITA, '3303:door': FURUDATE })
  expect(sentFile(fetchMock, 3).sha).toBe('sha-2')
})

test('gives up after a few conflicts in a row so the caller can retry later', async () => {
  const conflict = () => new Response('{}', { status: 409 })
  stubFetch(
    remoteFile([], 'a'),
    conflict(),
    remoteFile([], 'b'),
    conflict(),
    remoteFile([], 'c'),
    conflict(),
    remoteFile([], 'd'),
    conflict(),
  )

  const error = await pushOps('token', [FURUDATE_OP], ROOMS, NOW).catch((e: unknown) => e)

  expect((error as GithubError).status).toBe(409)
})

test('only reads the remote file when there is nothing to send', async () => {
  const fetchMock = stubFetch(remoteFile([{ room: 3301, task: 'door', ...AKITA }], 'sha-1'))

  const merged = await pushOps('token', [], ROOMS, NOW)

  expect(merged.done).toEqual({ '3301:door': AKITA })
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

test('reports the HTTP status when GitHub rejects the request', async () => {
  stubFetch(new Response('{"message":"Bad credentials"}', { status: 401 }))

  const error = await pushOps('bad-token', [], ROOMS, NOW).catch((e: unknown) => e)

  expect(error).toBeInstanceOf(GithubError)
  expect((error as GithubError).status).toBe(401)
})

test('never sends the token anywhere except the Authorization header', async () => {
  const fetchMock = stubFetch(remoteFile([], 'sha-1'), new Response('{}', { status: 200 }))

  await pushOps('secret-token', [FURUDATE_OP], ROOMS, NOW)

  for (const [url, init] of fetchMock.mock.calls) {
    expect(String(url)).not.toContain('secret-token')
    expect(String(init?.body ?? '')).not.toContain('secret-token')
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer secret-token')
  }
})
