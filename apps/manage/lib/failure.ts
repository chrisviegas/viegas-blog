import { unstable_isUnrecognizedActionError } from 'next/navigation'

const FAILED = "That didn't work. Try again."
const OLD_PAGE = 'This app was updated while the page was open. Reload it and try again.'

/** What to tell the writer when an action fails. An open page can be older than the app after a deploy. */
export function failureOf(error: unknown, usual = FAILED): string {
  return unstable_isUnrecognizedActionError(error) ? OLD_PAGE : usual
}
