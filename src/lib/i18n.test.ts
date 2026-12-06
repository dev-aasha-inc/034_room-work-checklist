import { describe, expect, it } from 'vitest'
import { BLOCK_REASONS, MESSAGES } from './i18n'

describe('i18n', () => {
  it('shows stored Japanese block reasons in English, and hand-typed ones as typed', () => {
    for (const reason of BLOCK_REASONS) {
      expect(MESSAGES.ja.blockReason(reason)).toBe(reason)
      expect(MESSAGES.en.blockReason(reason)).not.toBe(reason)
    }
    expect(MESSAGES.en.blockReason('水漏れ')).toBe('水漏れ')
  })

  it('formats the day in each language', () => {
    expect(MESSAGES.ja.day('2026-12-09')).toBe('12/9（水）')
    expect(MESSAGES.en.day('2026-12-09')).toBe('Wed 12/9')
  })
})
