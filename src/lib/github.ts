import job from '@/data/job.json'

// Completion records live in a separate private repository, one per job. The app only ever touches this one file,
// and the write token is sent nowhere else.
const RECORDS_URL = `https://api.github.com/repos/${job.recordsRepo}/contents/records.json`

/** Status GitHub returns when the file changed since it was read (another device wrote first). */
export const CONFLICT_STATUS = 409

export class GithubError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`GitHub API responded with ${status}`)
    this.name = 'GithubError'
    this.status = status
  }
}

export interface RemoteFile {
  text: string
  sha: string
}

async function request(token: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(RECORDS_URL, {
    ...init,
    cache: 'no-store',
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new GithubError(response.status)
  return response.json()
}

export async function fetchRemote(token: string): Promise<RemoteFile> {
  const file = (await request(token)) as { sha?: unknown; content?: unknown } | null
  if (typeof file?.sha !== 'string' || typeof file.content !== 'string') {
    throw new Error('Unexpected GitHub response')
  }
  return { text: decodeBase64Utf8(file.content), sha: file.sha }
}

// Worker names and block reasons are Japanese, so the file is UTF-8, not ASCII: atob/btoa alone would garble it.
function decodeBase64Utf8(base64: string): string {
  const binary = atob(base64.replace(/\s/g, ''))
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)))
}

function encodeBase64Utf8(text: string): string {
  return btoa(Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join(''))
}

export async function putRemote(token: string, text: string, sha: string, message: string): Promise<void> {
  await request(token, { method: 'PUT', body: JSON.stringify({ message, content: encodeBase64Utf8(text), sha }) })
}
