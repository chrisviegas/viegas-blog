const timeZone = 'America/Sao_Paulo'
const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone, ...options })
const day = part({ month: 'short', day: 'numeric' })
const dayAndYear = part({ month: 'short', day: 'numeric', year: 'numeric' })
const year = part({ year: 'numeric' })

/** `Dec 24` this year, `Dec 24, 2025` in any other. */
export function formatDate(date: Date, now = new Date()): string {
  return (year.format(date) === year.format(now) ? day : dayAndYear).format(date)
}

/** Like `formatDate`, but says `Today` for today. */
export function formatRecent(date: Date, now = new Date()): string {
  return dayAndYear.format(date) === dayAndYear.format(now) ? 'Today' : formatDate(date, now)
}

const clock = part({ hour: 'numeric', minute: '2-digit', hourCycle: 'h23' })

/** `Today, 14:05` or `Dec 24, 14:05`. */
export function formatMoment(date: Date, now = new Date()): string {
  return `${formatRecent(date, now)}, ${clock.format(date)}`
}

/** `40 seconds` or `3 minutes`. */
export function formatDuration(seconds: number): string {
  const [count, unit] = seconds < 60 ? [Math.round(seconds), 'second'] : [Math.round(seconds / 60), 'minute']
  return `${count} ${unit}${count === 1 ? '' : 's'}`
}

/** The day in São Paulo, to tell one day from another. */
export function dayOf(date: Date): string {
  return dayAndYear.format(date)
}
