import { Marked, type Token, type Tokens, type TokenizerAndRendererExtension } from 'marked'
import { escapeHtml, HtmlCleaner, imageTag, safeLink } from './html.ts'
import { slugify } from './slug.ts'

/** Colors a piece of code. Null when the language is unknown. */
export type Paint = (code: string, language: string) => string | null

type Note = Tokens.Generic & { id: string; blocks: Token[] }

const CALLOUT = /^\[!(note|tip|important|warning|caution)\][ \t]*(?:\n|$)/i

/** Removes the shared indentation from continuation lines of a footnote body. */
function unindent(raw: string): string {
  const body = raw.replace(/^[ \t]+(?=\S)/, '').replace(/^\n+/, '')
  const indents = body
    .split('\n')
    .map((line) => /^( {2,4})/.exec(line)?.[1]?.length)
    .filter((n): n is number => !!n)
  const spaces = indents.length ? Math.min(...indents) : 4
  return body.replace(new RegExp(`^(?: {2,${spaces}}|\\t)`, 'gm'), '').trim()
}

/** `[^1]: The note.` and the indented lines after it. The notes show at the end of the post. */
const footnote: TokenizerAndRendererExtension = {
  name: 'footnote',
  level: 'block',
  start: (src) => (src.includes('[^') ? /^\[\^[^\]\s]+\]:/m.exec(src)?.index : undefined),
  tokenizer(src) {
    const match = /^\[\^([^\]\s]+)\]:([^\n]*(?:\n(?![ \t]*\n|\[\^[^\]\s]+\]:)[^\n]+)*(?:\n+(?: {2,4}|\t)[^\n]*)*)(?:\n+|$)/.exec(src)
    if (!match) return undefined
    const blocks = this.lexer.blockTokens(unindent(match[2]!), [])
    return { type: 'footnote', raw: match[0], id: match[1]!.toLowerCase(), blocks }
  },
  renderer: () => '',
}

/** `[^1]` in the middle of a sentence. */
const reference: TokenizerAndRendererExtension = {
  name: 'reference',
  level: 'inline',
  start: (src) => src.indexOf('[^'),
  tokenizer(src) {
    const match = /^\[\^([^\]\s]+)\]/.exec(src)
    return match ? { type: 'reference', raw: match[0], id: match[1]!.toLowerCase() } : undefined
  },
  renderer: ({ raw, number, first }) => {
    if (!number) return escapeHtml(raw)
    return `<sup><a class="note-link" href="#note-${number}"${first ? ` id="note-from-${number}"` : ''}>${number}</a></sup>`
  },
}

const marked = new Marked({
  gfm: true,
  extensions: [footnote, reference],
  renderer: {
    html: (token) => (token as Tokens.Generic).html ?? escapeHtml(token.raw),
    code(token) {
      const { text, lang, painted } = token as Tokens.Generic
      const language = languageOf(lang)
      if (language === 'mermaid') return `<pre class="diagram"><code>${escapeHtml(text)}\n</code></pre>\n`
      return `<pre><code${language ? ` class="language-${escapeHtml(language)}"` : ''}>${painted ?? escapeHtml(text)}\n</code></pre>\n`
    },
    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens)
      return safeLink(href) ? `<a href="${escapeHtml(href.trim())}"${title ? ` title="${escapeHtml(title)}"` : ''}>${text}</a>` : text
    },
    image: ({ href, text, title }) => imageTag(href, text, title),
    paragraph({ tokens }) {
      const [only, more] = tokens
      const image = this.parser.parseInline(tokens)
      if (only?.type !== 'image' || more || !only.title || !safeLink(only.href)) return `<p>${image}</p>\n`
      return `<figure>${image}<figcaption>${escapeHtml(only.title)}</figcaption></figure>\n`
    },
    blockquote(token) {
      const { tokens, callout } = token as Tokens.Generic & { tokens: Token[] }
      const label = callout ? `<p class="callout">${callout}</p>\n` : ''
      return `<blockquote>\n${label}${this.parser.parse(tokens)}</blockquote>\n`
    },
    heading(token) {
      const level = Math.min(Math.max(token.depth, 2), 4)
      const { id } = token as Tokens.Generic
      return `<h${level}${id ? ` id="${id}"` : ''}>${this.parser.parseInline(token.tokens)}</h${level}>\n`
    },
  },
})

const isTitle = (token: Token): token is Tokens.Heading => token.type === 'heading' && token.depth === 1

/** The first word after the fence of a code block. */
const languageOf = (info: string | undefined) => /^[^\s{,]*/.exec(info?.trim() ?? '')![0].toLowerCase()

/** The text without Markdown marks. */
function plain(tokens: Token[]): string {
  return tokens
    .map((token) => {
      if (token.type === 'image' || token.type === 'html') return ''
      if (token.type === 'br') return ' '
      if ('tokens' in token && token.tokens) return plain(token.tokens)
      return 'text' in token ? String(token.text) : ''
    })
    .join('')
}

/** Splits a post into its title, which is the first `# ` line, and everything else. */
function split(text: string): { title: string; body: Token[] } {
  const tokens = marked.lexer(text)
  const at = tokens.findIndex((token) => token.type !== 'space')
  const first = tokens[at]
  if (!first || !isTitle(first)) return { title: '', body: tokens }
  return { title: plain(first.tokens).trim(), body: tokens.slice(at + 1) }
}

/** The title of a post, or an empty string when it has none yet. */
export function titleOf(text: string): string {
  return split(text).title
}

/** The first sentence of a post, shown under its title in the lists. */
export function summaryOf(text: string): string {
  const paragraph = split(text).body.find(
    (token): token is Tokens.Paragraph => token.type === 'paragraph' && plain(token.tokens ?? []).trim() !== '',
  )
  if (!paragraph) return ''
  const words = plain(paragraph.tokens).replace(/\s+/g, ' ').trim()
  const [sentence] = new Intl.Segmenter('en', { granularity: 'sentence' }).segment(words)
  const summary = (sentence?.segment ?? words).trim()
  return summary.length > 160 ? `${summary.slice(0, 157).replace(/\s+\S*$/, '')}…` : summary
}

/** The languages of the code blocks in a text, excluding Mermaid diagrams. */
export function languagesIn(text: string): string[] {
  const found = new Set<string>()
  const walk = (tokens: Token[]) => {
    marked.walkTokens(tokens, (token) => {
      if (token.type === 'code') found.add(languageOf(token.lang))
      else if (token.type === 'footnote') walk((token as Note).blocks)
    })
  }
  walk(marked.lexer(text))
  found.delete('')
  found.delete('mermaid')
  return [...found]
}

/** Takes `[!NOTE]` out of the start of a quote and returns the word to show instead. */
function takeCallout(quote: Tokens.Blockquote): string | null {
  const [paragraph] = quote.tokens
  if (paragraph?.type !== 'paragraph' || !paragraph.tokens) return null
  const match = CALLOUT.exec(paragraph.raw)
  const [first, second] = paragraph.tokens
  if (!match || first?.type !== 'text') return null
  const rest = first.raw.slice(match[0].length)
  if (rest) first.raw = first.text = rest
  else {
    paragraph.tokens.shift()
    if (second?.type === 'br') paragraph.tokens.shift()
  }
  if (!paragraph.tokens.length) quote.tokens.shift()
  return match[1]![0]!.toUpperCase() + match[1]!.slice(1).toLowerCase()
}

/** Writes in the tokens what depends on the rest of the post: heading addresses, note numbers and clean HTML. */
class Preparation {
  #paint: Paint | undefined
  #ids = new Set<string>()
  #notes = new Map<string, Note>()
  #used: Note[] = []

  constructor(paint?: Paint) {
    this.#paint = paint
  }

  render(body: Token[]): string {
    marked.walkTokens(body, (token) => {
      if (token.type === 'footnote' && !this.#notes.has(token.id)) this.#notes.set(token.id, token as Note)
    })
    const html = this.#part(body)
    let notes = ''
    for (let index = 0; index < this.#used.length; index++) {
      const back = ` <a class="note-back" href="#note-from-${index + 1}" aria-label="Back to the text">↩\uFE0E</a>`
      const note = this.#part(this.#used[index]!.blocks).trimEnd()
      const inside = note.endsWith('</p>') ? `${note.slice(0, -4)}${back}</p>` : note + back
      notes += `<li id="note-${index + 1}">${inside}</li>\n`
    }
    return notes ? `${html}<ol class="notes">\n${notes}</ol>\n` : html
  }

  #part(tokens: Token[]): string {
    const cleaner = new HtmlCleaner()
    marked.walkTokens(tokens, (token) => this.#prepare(token as Tokens.Generic, cleaner))
    return marked.parser(tokens) + cleaner.close()
  }

  #prepare(token: Tokens.Generic, cleaner: HtmlCleaner): void {
    if (token.type === 'html') token.html = cleaner.clean(token.raw)
    else if (token.type === 'code') {
      const language = languageOf(token.lang)
      if (language !== 'mermaid') token.painted = this.#paint?.(token.text, language)
    } else if (token.type === 'heading') token.id = this.#newId(plain(token.tokens ?? []))
    else if (token.type === 'blockquote') token.callout = takeCallout(token as Tokens.Blockquote)
    else if (token.type === 'reference') this.#number(token)
  }

  #newId(title: string): string {
    const base = slugify(title)
    let id = base
    for (let n = 1; id && this.#ids.has(id); n++) id = `${base}-${n}`
    this.#ids.add(id)
    return id
  }

  #number(token: Tokens.Generic): void {
    const note = this.#notes.get(token.id)
    if (!note) return
    token.first = !this.#used.includes(note)
    if (token.first) this.#used.push(note)
    token.number = this.#used.indexOf(note) + 1
  }
}

/** A post ready to show: its title and the HTML of the rest. `paint` colors the code. */
export function renderPost(text: string, paint?: Paint): { title: string; html: string } {
  const { title, body } = split(text)
  return { title, html: new Preparation(paint).render(body) }
}

/** Words a reader sees in the HTML of a post, skipping Mermaid diagram source. */
export function countWords(html: string): number {
  return html
    .replace(/<pre class="diagram">[\s\S]*?<\/pre>/g, '')
    .replace(/<\/?span[^>]*>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length
}

/** Minutes to read a post: 238 words a minute, plus 12 seconds for the first image or diagram, 11 for the next, down to 3. */
export function readingMinutes(html: string): number {
  const visuals = html.match(/<img |<pre class="diagram">/g)?.length ?? 0
  let seconds = (countWords(html) / 238) * 60
  for (let index = 0; index < visuals; index++) seconds += Math.max(12 - index, 3)
  return Math.max(1, Math.round(seconds / 60))
}
