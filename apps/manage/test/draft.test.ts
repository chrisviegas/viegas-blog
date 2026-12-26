import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { DraftSaver, unsavedCopy, type Copy, type Saved, type SaveState, type Store } from '../lib/draft'

let copy: Copy | null
const store: Store = { read: () => copy, write: (next) => { copy = next }, clear: () => { copy = null } }
let states: SaveState[]
let sent: string[]
let bases: number[]
let conflicts: number
let answer: (text: string, base: number) => Promise<Saved | number>
const accept = async (_text: string, base: number) => ({ revision: base + 1, conflict: false })
const saver = () => new DraftSaver({
  text: '',
  revision: 0,
  store,
  send: (text, base) => (sent.push(text), bases.push(base), answer(text, base)),
  report: (state) => states.push(state),
  onSaved: () => {},
  onConflict: () => conflicts++,
})

beforeEach(() => {
  vi.useFakeTimers()
  copy = null
  states = []
  sent = []
  bases = []
  conflicts = 0
  answer = accept
})
afterEach(() => { vi.useRealTimers() })

test('saves once, a second after the last change', async () => {
  const draft = saver()
  draft.change('a')
  await vi.advanceTimersByTimeAsync(900)
  draft.change('ab')
  expect(copy?.text).toBe('ab')
  await vi.advanceTimersByTimeAsync(900)
  expect(sent).toEqual([])
  await vi.advanceTimersByTimeAsync(100)
  expect(sent).toEqual(['ab'])
  expect(states).toEqual(['waiting', 'saved'])
  expect(copy).toBeNull()
})

test('a slow save is followed by the newer text, never mixed with it', async () => {
  const waiting: ((saved: Saved) => void)[] = []
  answer = () => new Promise((resolve) => waiting.push(resolve))
  const draft = saver()
  draft.change('a')
  const done = draft.flush()
  draft.change('ab')
  await vi.advanceTimersByTimeAsync(3000)
  expect(sent).toEqual(['a'])
  waiting[0]!({ revision: 1, conflict: false })
  await vi.advanceTimersByTimeAsync(0)
  expect(sent).toEqual(['a', 'ab'])
  expect(bases).toEqual([0, 1])
  expect(copy).toEqual({ text: 'ab', base: 1 })
  waiting[1]!({ revision: 2, conflict: false })
  expect(await done).toBe(true)
  expect(copy).toBeNull()
})

test('keeps the text and tries again when the server does not answer', async () => {
  answer = async () => { throw new Error('offline') }
  const draft = saver()
  draft.change('a')
  expect(await draft.flush()).toBe(false)
  expect(states.at(-1)).toBe('failed')
  expect(copy?.text).toBe('a')
  answer = accept
  await vi.advanceTimersByTimeAsync(5000)
  expect(states.at(-1)).toBe('saved')
})

test('says when the session ended or the post is in the trash', async () => {
  answer = async () => 401
  const draft = saver()
  draft.change('a')
  await draft.flush()
  expect(states.at(-1)).toBe('locked')
  answer = async () => 410
  await draft.flush()
  expect(states.at(-1)).toBe('gone')
  await vi.advanceTimersByTimeAsync(60_000)
  expect(sent).toHaveLength(2)
})

test('what is typed while publishing is saved after it', async () => {
  let finish = (_: Saved) => {}
  const draft = saver()
  draft.change('# One')
  const publishing = draft.publish(() => new Promise<Saved>((resolve) => { finish = resolve }))
  await vi.advanceTimersByTimeAsync(0)
  draft.change('# One more')
  const leaving = draft.flush()
  await vi.advanceTimersByTimeAsync(3000)
  expect(sent).toEqual([])
  finish({ revision: 7, conflict: false })
  expect((await publishing).text).toBe('# One')
  expect(await leaving).toBe(true)
  expect([sent, bases]).toEqual([['# One more'], [7]])
  expect(copy).toBeNull()
})

test('publishing waits for the save that is running and sends the latest text', async () => {
  let finish = (_: Saved) => {}
  answer = () => new Promise((resolve) => { finish = resolve })
  const draft = saver()
  draft.change('a')
  void draft.flush()
  const publish = vi.fn(async () => ({ revision: 2, conflict: false }))
  const publishing = draft.publish(publish)
  await vi.advanceTimersByTimeAsync(0)
  expect(publish).not.toHaveBeenCalled()
  finish({ revision: 1, conflict: false })
  await publishing
  expect(publish).toHaveBeenCalledWith('a', 1)
})

test('a text that could not be published is still saved', async () => {
  const draft = saver()
  draft.change('no title')
  await draft.publish(async () => ({ error: 'Add a title.' }))
  expect(await draft.flush()).toBe(true)
  expect(sent).toEqual(['no title'])
  draft.change('offline')
  await expect(draft.publish(async () => { throw new Error('offline') })).rejects.toThrow('offline')
  expect(await draft.flush()).toBe(true)
  expect(sent).toEqual(['no title', 'offline'])
})

test('says when another screen changed the post', async () => {
  answer = async () => ({ revision: 9, conflict: true })
  const draft = saver()
  draft.change('mine')
  await draft.flush()
  expect(conflicts).toBe(1)
  answer = accept
  draft.change('mine too')
  await draft.flush()
  expect([bases, conflicts]).toEqual([[0, 9], 1])
})

test('a text the server never got comes back with the revision it was written over', async () => {
  copy = { text: 'new', base: 3 }
  const kept = unsavedCopy(store, 'old')!
  const draft = saver()
  draft.resume(kept)
  await draft.flush()
  expect([sent, bases]).toEqual([['new'], [3]])
  copy = { text: 'same', base: 3 }
  expect(unsavedCopy(store, 'same')).toBeNull()
  expect(copy).toBeNull()
})
