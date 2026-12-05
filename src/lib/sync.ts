import { CONFLICT_STATUS, fetchRemote, GithubError, putRemote } from './github'
import { applyOps, type Op, parseRecords, type Records, serializeRecords, toJstIso } from './records'
import type { Room } from './rooms'

// Several workers write the same file. When another device wrote between our read and our write,
// read again and replay on top of theirs. A few rounds are plenty for a handful of phones.
const MAX_CONFLICT_RETRIES = 3

function describe(op: Op): string {
  if (op.kind === 'done') return `${op.room} ${op.task} ${op.done ? 'done' : 'undone'}`
  if (op.kind === 'dayEnd') return `${op.date} ${op.end ? 'day ended' : 'day reopened'}`
  return `${op.room} ${op.block ? 'blocked' : 'unblocked'}`
}

function commitMessage(ops: Op[]): string {
  return ops.length > 1 ? `record: ${ops.length} changes` : `record: ${describe(ops[0])}`
}

/**
 * Replays the device's unsent taps on top of whatever GitHub currently holds and writes the result back.
 * Reading first means a fresh browser can never wipe records that are already stored,
 * and a conflict means another worker's taps are kept, never overwritten.
 */
export async function pushOps(token: string, ops: Op[], rooms: Room[], now: Date = new Date()): Promise<Records> {
  for (let attempt = 0; ; attempt++) {
    const remote = await fetchRemote(token)
    const merged = applyOps(parseRecords(remote.text), ops)
    if (ops.length === 0) return merged
    try {
      await putRemote(token, serializeRecords(merged, rooms, toJstIso(now)), remote.sha, commitMessage(ops))
      return merged
    } catch (error) {
      const isConflict = error instanceof GithubError && error.status === CONFLICT_STATUS
      if (!isConflict || attempt >= MAX_CONFLICT_RETRIES) throw error
    }
  }
}
