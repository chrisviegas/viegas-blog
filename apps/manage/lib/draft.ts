export type SaveState = 'saved' | 'waiting' | 'failed' | 'locked' | 'gone'
export type Saved = { revision: number; conflict: boolean }

/** A text kept in this browser, and the revision on the server it was written over. */
export type Copy = { text: string; base?: number }
export type Store = { read: () => Copy | null; write: (copy: Copy) => void; clear: () => void }

type Options = {
  text: string
  revision: number
  store: Store
  /** Sends a text to the server. Answers with an HTTP status when the text was not saved. */
  send: (text: string, base: number) => Promise<Saved | number>
  report: (state: SaveState) => void
  onSaved: (text: string, revision: number) => void
  /** Called when the text replaced one saved by another screen. */
  onConflict: () => void
}

const PAUSE = 1_000
const RETRY = 5_000

/** The text kept in this browser, when the server never got it. */
export function unsavedCopy(store: Store, saved: string): Copy | null {
  const copy = store.read()
  if (copy && copy.text !== saved) return copy
  if (copy) store.clear()
  return null
}

/**
 * Saves a text while it is being written. Each change is kept in the browser at once and sent to the server
 * one second after the last one. One request runs at a time, so an old text never lands on top of a new one.
 */
export class DraftSaver {
  private text: string
  private saved: string
  private revision: number
  private timer: ReturnType<typeof setTimeout> | undefined
  private running: Promise<boolean> | null = null
  private stopped = false

  constructor(private readonly options: Options) {
    this.text = this.saved = options.text
    this.revision = options.revision
  }

  /** Continues from a text that never reached the server. */
  resume(copy: Copy): void {
    this.revision = copy.base ?? 0
    this.change(copy.text)
  }

  change(text: string): void {
    this.text = text
    this.keep()
    this.schedule(PAUSE)
  }

  /** Saves now. True when the server has the latest text. */
  flush(): Promise<boolean> {
    return this.running ?? this.occupy(this.run())
  }

  /** Publishes the latest text after any save that is running. What is typed meanwhile is saved right after. */
  async publish<Result extends Saved | { error: string }>(
    send: (text: string, base: number) => Promise<Result>,
  ): Promise<{ text: string; result: Result }> {
    while (this.running) await this.running
    const text = this.text
    const answer = send(text, this.revision).then((result) => {
      if ('revision' in result) this.accept(text, result)
      return { text, result }
    })
    void this.occupy(answer.then(() => this.run(), () => this.run()))
    return answer
  }

  stop(): void {
    this.stopped = true
    clearTimeout(this.timer)
  }

  private occupy(work: Promise<boolean>): Promise<boolean> {
    clearTimeout(this.timer)
    this.running = work.finally(() => {
      this.running = null
    })
    return this.running
  }

  private async run(): Promise<boolean> {
    while (this.text !== this.saved) {
      const text = this.text
      this.options.report('waiting')
      const answer = await this.options.send(text, this.revision).catch(() => 0)
      if (typeof answer === 'number') return this.fail(answer)
      this.accept(text, answer)
    }
    clearTimeout(this.timer)
    if (this.options.store.read()?.text === this.text) this.options.store.clear()
    this.options.report('saved')
    return true
  }

  private accept(text: string, { revision, conflict }: Saved): void {
    this.saved = text
    this.revision = revision
    this.options.onSaved(text, revision)
    if (this.text !== text) this.keep()
    if (conflict) this.options.onConflict()
  }

  private fail(status: number): boolean {
    this.options.report(status === 401 ? 'locked' : status === 410 ? 'gone' : 'failed')
    if (status !== 410) this.schedule(RETRY)
    return false
  }

  private keep(): void {
    this.options.store.write({ text: this.text, base: this.revision })
  }

  private schedule(wait: number): void {
    clearTimeout(this.timer)
    if (!this.stopped) this.timer = setTimeout(() => void this.flush(), wait)
  }
}
