import type { ChangeSpec, EditorState, TransactionSpec } from '@codemirror/state'
import { codeAround } from './code'
import { nodeAround, nodesIn, type Edit, type Node, type Range } from './edit'
import { cellsOf, isDivider } from './table-text'

export type Mark = { node: string; text: string }

export const BOLD: Mark = { node: 'StrongEmphasis', text: '**' }
export const ITALIC: Mark = { node: 'Emphasis', text: '*' }
export const STRIKE: Mark = { node: 'Strikethrough', text: '~~' }
export const CODE: Mark = { node: 'InlineCode', text: '`' }

/** The marks at the start of a line: quotes, list items, tasks, headings and notes. */
const LEAD = /^(?:[\s>]|(?:[-+*]|\d{1,9}[.)])\s+(?:\[[ xX]\]\s+)?)*(?:#{1,6}\s+|\[\^[^\]]+\]:\s+)?/
const RULE = /^\s*([-*_])(?:\s*\1){2,}\s*$/

/** Marks cannot go inside these, so they go around them. */
const SOLID = ['InlineCode', 'Image', 'Autolink', 'URL']
const INLINE = [...SOLID, 'Emphasis', 'StrongEmphasis', 'Strikethrough', 'Link']

const isCode = (state: EditorState, pos: number) => codeAround(state, pos) !== null

const trimmed = (state: EditorState, { from, to }: Range): Range => {
  const text = state.sliceDoc(from, to)
  const start = from + text.length - text.trimStart().length
  return { from: start, to: Math.max(start, from + text.trimEnd().length) }
}

/** The parts of the selection that can take a mark: the words of each line, and of each cell of a table. */
export function pieces(state: EditorState, { from, to }: Range): Range[] {
  const found: Range[] = []
  for (let n = state.doc.lineAt(from).number; n <= state.doc.lineAt(to).number; n++) {
    const line = state.doc.line(n)
    if (RULE.test(line.text) || isCode(state, line.from)) continue
    const inTable = line.text.includes('|') && nodeAround(state, line.to, 'Table')
    if (inTable && isDivider(line.text)) continue
    const lead = LEAD.exec(line.text)![0].length
    const parts = inTable ? cellsOf(line.text) : [{ from: lead, to: line.length }]
    for (const part of parts) {
      const start = Math.max(from, line.from + part.from)
      const end = Math.min(to, line.from + part.to)
      if (start >= end) continue
      const piece = trimmed(state, { from: start, to: end })
      if (piece.from < piece.to) found.push(piece)
    }
  }
  return found
}

/** The words of a link, without its address. Null when the node has no address. */
export function labelOf(link: Node): Range | null {
  const [open, close, address] = link.getChildren('LinkMark')
  return open && close && address ? { from: open.to, to: close.from } : null
}

/** Grows a piece until it does not cut a mark, a link or an address in half. */
function fit(state: EditorState, piece: Range): Range {
  let { from, to } = piece
  for (const node of nodesIn(state, piece, ...INLINE)) {
    if (from === to ? node.from >= from || node.to <= to : node.from >= to || node.to <= from) continue
    const label = node.name === 'Link' ? labelOf(node) : null
    const { from: first, to: last } = label ?? node
    const isWithin = first <= from && last >= to && !SOLID.includes(node.name)
    if (isWithin) continue
    from = Math.min(from, node.from)
    to = Math.max(to, node.to)
  }
  return from === piece.from && to === piece.to ? piece : fit(state, { from, to })
}

const inner = (node: Node): Range => ({ from: node.firstChild!.to, to: node.lastChild!.from })

function around(state: EditorState, { from, to }: Range, name: string): Node | null {
  return nodesIn(state, { from, to }, name).findLast((node) => node.from <= from && node.to >= to) ?? null
}

const unwrap = (node: Node): ChangeSpec[] => {
  const { from, to } = inner(node)
  return [{ from: node.from, to: from }, { from: to, to: node.to }]
}

/** The marks for a text. Code that has backticks inside needs more of them outside. */
function marksFor(mark: Mark, text: string): [string, string] {
  if (mark !== CODE) return [mark.text, mark.text]
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length))
  const ticks = '`'.repeat(longest + 1)
  const space = /^`|`$/.test(text) ? ' ' : ''
  return [ticks + space, space + ticks]
}

function wrap(state: EditorState, piece: Range, mark: Mark): ChangeSpec[] {
  const within = nodesIn(state, piece, mark.node).filter((node) => node.from >= piece.from && node.to <= piece.to)
  const [open, close] = marksFor(mark, within.length ? '' : state.sliceDoc(piece.from, piece.to))
  return [{ from: piece.from, insert: open }, ...within.flatMap(unwrap), { from: piece.to, insert: close }]
}

/** Changes the text and keeps the same words selected. */
function keepWords(state: EditorState, changes: ChangeSpec[], first: number, last: number): TransactionSpec {
  const set = state.changes(changes)
  const { anchor, head } = state.selection.main
  const from = set.mapPos(first, 1)
  const to = Math.max(from, set.mapPos(last, -1))
  return { changes: set, selection: anchor <= head ? { anchor: from, head: to } : { anchor: to, head: from } }
}

export function wordAt(state: EditorState, pos: number): Range | null {
  const line = state.doc.lineAt(pos)
  const at = pos - line.from
  const lead = LEAD.exec(line.text)![0].length
  if (at < lead) return null
  const before = /[\p{L}\p{N}\p{M}_'’-]*$/u.exec(line.text.slice(lead, at))![0]
  const after = /^[\p{L}\p{N}\p{M}_'’-]*/u.exec(line.text.slice(at))![0]
  const word = before + after
  const start = pos - before.length + /^['’-]*/.exec(word)![0].length
  const end = pos + after.length - /['’-]*$/.exec(word)![0].length
  return start < end && start <= pos && end >= pos ? { from: start, to: end } : null
}

const runBefore = (text: string, char: string) => text.length - text.replace(new RegExp(`\\${char}+$`), '').length
const runAfter = (text: string, char: string) => text.length - text.replace(new RegExp(`^\\${char}+`), '').length

/** Whether the cursor sits between two marks with nothing inside, such as `**|**`. */
function isEmptyPair(state: EditorState, pos: number, mark: Mark): boolean {
  const char = mark.text[0]!
  const run = Math.min(runBefore(state.sliceDoc(Math.max(0, pos - 4), pos), char), runAfter(state.sliceDoc(pos, pos + 4), char))
  return mark === ITALIC ? run % 2 === 1 : run >= mark.text.length
}

function toggleAtCursor(state: EditorState, mark: Mark): TransactionSpec {
  const pos = state.selection.main.head
  const line = state.doc.lineAt(pos)
  if (isCode(state, pos) || pos - line.from < LEAD.exec(line.text)![0].length) return {}
  const size = mark.text.length
  if (isEmptyPair(state, pos, mark)) return { changes: { from: pos - size, to: pos + size }, selection: { anchor: pos - size } }
  const node = nodeAround(state, pos, mark.node)
  if (node) {
    const isLeaving = pos === inner(node).to
    return isLeaving ? { selection: { anchor: node.to } } : { changes: unwrap(node) }
  }
  const piece = fit(state, wordAt(state, pos) ?? { from: pos, to: pos })
  if (piece.from === piece.to) return { changes: { from: pos, insert: mark.text + mark.text }, selection: { anchor: pos + size } }
  const changes = state.changes(wrap(state, piece, mark))
  return { changes, selection: { anchor: changes.mapPos(pos, 1) } }
}

/**
 * Puts a mark on the selection or on the word at the cursor, or takes it away. At the end of marked words, the first
 * time only leaves the mark, so the same key starts and ends a bold phrase.
 */
export const toggleMark = (mark: Mark): Edit => (state) => {
  const { main } = state.selection
  if (main.empty) return toggleAtCursor(state, mark)
  const parts = pieces(state, main).map((piece) => fit(state, piece))
  if (!parts.length) return {}
  const nodes = parts.map((piece) => around(state, piece, mark.node))
  const changes = nodes.every((node) => node !== null)
    ? [...new Map(nodes.map((node) => [node.from, node])).values()].flatMap(unwrap)
    : parts.flatMap((piece, index) => (nodes[index] ? [] : wrap(state, piece, mark)))
  return keepWords(state, changes, parts[0]!.from, parts.at(-1)!.to)
}

const ADDRESS = /^(?:https?:\/\/|mailto:|www\.)\S+$/i

const addressOf = (text: string): string | null => {
  const address = text.trim()
  if (!ADDRESS.test(address)) return null
  const full = /^www\./i.test(address) ? `https://${address}` : address
  return full.replaceAll('(', '%28').replaceAll(')', '%29').replaceAll('<', '%3C').replaceAll('>', '%3E')
}

function unlink(link: Node, label: Range): ChangeSpec[] {
  return [{ from: link.from, to: label.from }, { from: label.to, to: link.to }]
}

/** Makes a link of the selection or of the word at the cursor, or takes the link away and leaves its words. */
export const toggleLink: Edit = (state) => {
  const { main } = state.selection
  const line = state.doc.lineAt(main.head)
  if (main.empty && (isCode(state, main.head) || main.head - line.from < LEAD.exec(line.text)![0].length)) return {}
  if (state.sliceDoc(Math.max(0, main.head - 1), main.head + 3) === '[]()') {
    return main.empty ? { changes: { from: main.head - 1, to: main.head + 3 }, selection: { anchor: main.head - 1 } } : {}
  }
  const parts = main.empty ? [wordAt(state, main.head) ?? main] : pieces(state, main)
  if (parts.length !== 1) return {}
  const links = nodesIn(state, main, 'Link').filter((node) => main.empty || (node.from < main.to && node.to > main.from))
  const labels = links.map(labelOf)
  if (links.length && labels.every((label) => label !== null)) {
    const [link] = links
    const isLeaving = main.empty && main.head === link!.to - 1 && link!.getChild('URL')
    if (isLeaving) return { selection: { anchor: link!.to } }
    return { changes: links.flatMap((node, index) => unlink(node, labels[index]!)) }
  }
  const [bare] = links
  if (bare) {
    const isNote = state.sliceDoc(bare.from, bare.from + 2) === '[^'
    if (isNote || links.length > 1 || bare.getChild('LinkLabel')) return {}
    return { changes: { from: bare.to, insert: '()' }, selection: { anchor: bare.to + 1 } }
  }
  const { from, to } = fit(state, parts[0]!)
  const text = state.sliceDoc(from, to)
  if (!text) return { changes: { from, insert: '[]()' }, selection: { anchor: from + 1 } }
  const address = addressOf(text)
  return address
    ? { changes: { from, to, insert: `[](${address})` }, selection: { anchor: from + 1 } }
    : { changes: { from, to, insert: `[${text}]()` }, selection: { anchor: from + text.length + 3 } }
}

/** A web address pasted over words makes them a link. */
export function pasteLink(state: EditorState, pasted: string): TransactionSpec | null {
  const { main } = state.selection
  const address = addressOf(pasted)
  if (main.empty || !address || isCode(state, main.from) || isCode(state, main.to)) return null
  if (state.doc.lineAt(main.from).number !== state.doc.lineAt(main.to).number) return null
  const parts = pieces(state, main)
  if (parts.length !== 1) return null
  const { from, to } = fit(state, parts[0]!)
  const text = state.sliceDoc(from, to)
  const crosses = nodesIn(state, { from, to }, 'Link', 'URL', 'Autolink').some((node) => node.from < to && node.to > from)
  if (crosses) return null
  const insert = `[${text}](${address})`
  return { changes: { from, to, insert }, selection: { anchor: from + insert.length }, userEvent: 'input.paste' }
}

const PAIRS: Record<string, string> = { '*': '*', _: '_', '~': '~', '`': '`', '[': ']', '(': ')', '"': '"' }

/** One of these typed over a selection goes around it. The words stay selected, so `*` twice makes them bold. */
export function wrapTyped(state: EditorState, typed: string): TransactionSpec | null {
  const { main } = state.selection
  const close = PAIRS[typed]
  if (main.empty || !close) return null
  const whole = trimmed(state, main)
  if (whole.from === whole.to) return null
  const parts = typed === close && typed !== '"' ? pieces(state, main) : []
  const ranges = parts.length ? parts : [whole]
  const changes = ranges.flatMap(({ from, to }) => [{ from, insert: typed }, { from: to, insert: close }])
  return keepWords(state, changes, ranges[0]!.from, ranges.at(-1)!.to)
}
