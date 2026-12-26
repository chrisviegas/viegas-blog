import { expect, test } from 'vitest'
import { formatDate, formatDuration, formatMoment, formatRecent } from '../src/dates.ts'

const now = new Date('2026-12-26T15:00:00Z')

test('dates use the day in São Paulo', () => {
  expect(formatDate(new Date('2026-12-25T01:00:00Z'), now)).toBe('Dec 24')
  expect(formatDate(new Date('2025-12-24T12:00:00Z'), now)).toBe('Dec 24, 2025')
  expect(formatRecent(new Date('2026-12-26T04:00:00Z'), now)).toBe('Today')
  expect(formatRecent(new Date('2026-12-26T02:00:00Z'), now)).toBe('Dec 25')
  expect(formatMoment(new Date('2026-12-26T03:05:00Z'), now)).toBe('Today, 00:05')
})

test('durations read like speech', () => {
  expect(formatDuration(1)).toBe('1 second')
  expect(formatDuration(40)).toBe('40 seconds')
  expect(formatDuration(170)).toBe('3 minutes')
})
