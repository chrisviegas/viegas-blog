import { syntaxTree } from '@codemirror/language'
import type { EditorState, Line, TransactionSpec } from '@codemirror/state'
import { nodeAround, quoteDepth, quoteLength, spaceAt, treeTo, type Edit } from './edit'

const FENCE = /^((?:[\s>]|[-+*]\s|\d{1,9}[.)]\s)*)(`{3,}|~{3,})(.*)$/

type Fence = { lead: string; mark: string; info: string }

export function fenceOf(text: string): Fence | null {
  const [, lead, mark, rest] = FENCE.exec(text) ?? []
  if (lead === undefined || !mark || (mark[0] === '`' && rest!.includes('`'))) return null
  return { lead, mark, info: rest!.trim() }
}

const closes = (open: Fence, line: Fence) => line.mark[0] === open.mark[0] && line.mark.length >= open.mark.length

/** True when every code block in these lines opens and closes, and none has the start of another one inside. */
function isWhole(fences: Fence[]): boolean {
  let open: Fence | null = null
  for (const fence of fences) {
    if (!open) open = fence
    else if (closes(open, fence)) {
      if (fence.info) return false
      open = null
    }
  }
  return !open
}

/**
 * Whether the block that starts on this line still needs its closing fence. The parser cannot tell, because the next
 * block further down looks like the end of this one. So this looks at which reading leaves the other blocks whole.
 */
export function isOpen(state: EditorState, line: Line): boolean {
  const open = fenceOf(line.text)
  if (!open) return false
  const after: Fence[] = []
  for (let n = line.number + 1; n <= state.doc.lines; n++) {
    const fence = fenceOf(state.doc.line(n).text)
    if (fence) after.push(fence)
  }
  const end = after.findIndex((fence) => closes(open, fence))
  if (end < 0 || after[end]!.info) return true
  return isWhole(after) && !isWhole(after.slice(end + 1))
}

type Block = { first: Line; last: Line; opening: Line | null; info: string; depth: number }

/** The code block around a place. `first` and `last` are its lines of code, and `last` comes before `first` when empty. */
export function codeAround(state: EditorState, pos: number): Block | null {
  const { doc } = state
  let node = nodeAround(state, pos, 'FencedCode', 'CodeBlock')
  if (node && node.to >= syntaxTree(state).length) {
    treeTo(state, doc.length)
    node = nodeAround(state, pos, 'FencedCode', 'CodeBlock')
  }
  if (!node) return null
  const start = doc.lineAt(node.from)
  const end = doc.lineAt(Math.max(node.to, pos))
  const depth = quoteDepth(node)
  if (node.name === 'CodeBlock') return { first: start, last: end, opening: null, info: '', depth }
  const isClosed = node.getChildren('CodeMark').length > 1
  const last = isClosed ? doc.line(end.number - 1) : end
  const info = fenceOf(start.text)?.info.toLowerCase() ?? ''
  return { first: doc.line(Math.min(start.number + 1, doc.lines)), last, opening: start, info, depth }
}

const isInside = ({ first, last, opening }: Block, pos: number) =>
  pos >= first.from && pos <= last.to && opening?.from !== first.from

/** The code block around the whole selection. */
export function selectedCode(state: EditorState): Block | null {
  const { from, to } = state.selection.main
  const block = codeAround(state, from)
  return block && isInside(block, from) && isInside(block, to) ? block : null
}

/** One level of indentation, the way the block already does it. */
function unitOf(state: EditorState, block: Block): string {
  for (let n = block.first.number; n <= block.last.number; n++) {
    const { text } = state.doc.line(n)
    const space = spaceAt(text.slice(quoteLength(text, block.depth)))
    if (space.startsWith('\t')) return '\t'
    const isIndented = space.length > 1 && space.length < text.length && !spaceAt(block.opening?.text ?? '')
    if (isIndented) return space.length === 4 ? space : '  '
  }
  return /^(go|make|makefile)\b/.test(block.info) ? '\t' : '  '
}

/** Tab and Shift-Tab inside a code block. */
export const indentCode = (by: 1 | -1): Edit => (state) => {
  const block = selectedCode(state)
  if (!block) return null
  const { main } = state.selection
  const unit = unitOf(state, block)
  if (main.empty && by > 0) {
    const { from, text } = state.doc.lineAt(main.head)
    const column = main.head - from - quoteLength(text, block.depth)
    const insert = unit === '\t' ? unit : ' '.repeat(unit.length - (column % unit.length))
    return { changes: { from: main.head, insert }, selection: { anchor: main.head + insert.length } }
  }
  const changes = []
  for (let n = state.doc.lineAt(main.from).number; n <= state.doc.lineAt(main.to).number; n++) {
    const line = state.doc.line(n)
    const at = quoteLength(line.text, block.depth)
    const code = line.text.slice(at)
    if (by > 0 && code) changes.push({ from: line.from + at, insert: unit })
    const extra = code.startsWith('\t') ? 1 : Math.min(unit.length, /^ */.exec(code)![0].length)
    if (by < 0 && extra) changes.push({ from: line.from + at, to: line.from + at + extra })
  }
  return changes.length ? { changes } : {}
}

const CLOSER: Record<string, string> = { '{': '}', '[': ']', '(': ')' }

/** Enter in a code block: keeps the indentation, one level deeper after an opening bracket. */
export const newlineInCode: Edit = (state) => {
  const block = selectedCode(state)
  if (!block) return null
  const { from, to } = state.selection.main
  const line = state.doc.lineAt(from)
  const at = quoteLength(line.text, block.depth)
  const before = line.text.slice(0, from - line.from)
  const lead = before.slice(0, at + spaceAt(before.slice(at)).length)
  const last = before.trimEnd().at(-1) ?? ''
  const deeper = CLOSER[last] || (last === ':' && /^(py|python|ya?ml)\b/.test(block.info)) ? unitOf(state, block) : ''
  const insert = `\n${lead}${deeper}`
  const below = CLOSER[last] && state.sliceDoc(to, to + 1) === CLOSER[last] ? `\n${lead}` : ''
  return { changes: { from, to, insert: insert + below }, selection: { anchor: from + insert.length }, userEvent: 'input' }
}

/** Enter at the end of the line that opens a code block. */
export const openCode: Edit = (state) => {
  const { main } = state.selection
  const line = state.doc.lineAt(main.head)
  const fence = fenceOf(line.text)
  if (!main.empty || !fence || line.text.slice(main.head - line.from).trim()) return null
  const node = nodeAround(state, main.head, 'FencedCode')
  if (!node || state.doc.lineAt(node.from).number !== line.number) return null
  const lead = fence.lead.replace(/[^\s>]/g, ' ')
  const insert = `\n${lead}`
  const closing = isOpen(state, line) ? `\n${lead}${fence.mark}` : ''
  return { changes: { from: main.head, insert: insert + closing }, selection: { anchor: main.head + insert.length } }
}

/** A closing bracket typed on an empty line of code goes back one level. */
export function closeBracket(state: EditorState, from: number, to: number, text: string): TransactionSpec | null {
  if (from !== to || !/^[}\])]$/.test(text)) return null
  const block = codeAround(state, from)
  if (!block || !isInside(block, from)) return null
  const line = state.doc.lineAt(from)
  const at = line.from + quoteLength(line.text, block.depth)
  const space = state.sliceDoc(at, from)
  const unit = unitOf(state, block)
  if (!space || space.trim() || from !== line.to || !space.endsWith(unit) || line.number === block.first.number) return null
  const above = state.doc.line(line.number - 1).text
  const level = spaceAt(above.slice(quoteLength(above, block.depth))) + (CLOSER[above.trimEnd().at(-1) ?? ''] ? unit : '')
  if (level !== space) return null
  const start = from - unit.length
  return { changes: { from: start, to, insert: text }, selection: { anchor: start + 1 }, userEvent: 'input.type' }
}
