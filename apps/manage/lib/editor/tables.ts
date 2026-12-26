import type { EditorState, Line, TransactionSpec } from '@codemirror/state'
import { codeAround } from './code'
import type { Edit } from './edit'
import { cellsOf, isDivider } from './table-text'

type Align = 'left' | 'right' | 'center' | null
type Place = { row: number; column: number; offset: number }

/** A table as rows of text. The header is row 0. `place` is where the cursor is, and row -1 is the `| --- |` line. */
type Table = { from: number; to: number; lead: string; rows: string[][]; aligns: Align[]; place: Place }

const isRow = (line: Line) => line.text.includes('|') && line.text.trim() !== ''
const leadOf = (text: string) => /^[\s>]*/.exec(text)![0]

const alignOf = (cell: string): Align =>
  /^:-*:$/.test(cell) ? 'center' : cell.endsWith(':') ? 'right' : cell.startsWith(':') ? 'left' : null

/** The cell at the cursor, and how far into its words the cursor is. */
function placeIn(line: Line, pos: number, row: number): Place {
  const cells = cellsOf(line.text)
  const at = pos - line.from
  let column = cells.findIndex((cell, index) => at <= cell.to || at < (cells[index + 1]?.from ?? Infinity) - 1)
  if (column < 0) column = cells.length - 1
  const cell = cells[column]!
  return { row, column, offset: Math.min(Math.max(at - cell.from, 0), cell.text.length) }
}

export function tableAt(state: EditorState, pos: number): Table | null {
  const { doc } = state
  const line = doc.lineAt(pos)
  if (!isRow(line)) return null
  let first = line.number
  let last = line.number
  while (first > 1 && isRow(doc.line(first - 1))) first--
  while (last < doc.lines && isRow(doc.line(last + 1))) last++
  let divider = first + 1
  while (divider <= last && !isDivider(doc.line(divider).text)) divider++
  const header = divider - 1
  if (divider > last || line.number < header || codeAround(state, pos)) return null
  const cellTexts = (n: number) => cellsOf(doc.line(n).text).map((cell) => cell.text)
  const rows = [cellTexts(header)]
  for (let n = divider + 1; n <= last; n++) rows.push(cellTexts(n))
  const width = Math.max(...rows.map((row) => row.length))
  for (const row of rows) while (row.length < width) row.push('')
  const aligns = cellTexts(divider).map(alignOf)
  while (aligns.length < width) aligns.push(null)
  const row = line.number === header ? 0 : line.number === divider ? -1 : line.number - divider
  const start = doc.line(header)
  return { from: start.from, to: doc.line(last).to, lead: leadOf(start.text), rows, aligns, place: placeIn(line, pos, row) }
}

const lengthOf = (text: string) => [...text].length

function pad(text: string, width: number, align: Align): string {
  const space = width - lengthOf(text)
  const before = align === 'right' ? space : align === 'center' ? Math.floor(space / 2) : 0
  return ' '.repeat(before) + text + ' '.repeat(space - before)
}

function dashes(width: number, align: Align): string {
  const left = align === 'left' || align === 'center' ? ':' : ''
  const right = align === 'right' || align === 'center' ? ':' : ''
  return left + '-'.repeat(width - left.length - right.length) + right
}

/** Writes the table with its columns lined up, and puts the cursor in one of its cells. */
function write(state: EditorState, table: Omit<Table, 'place'>, place: Place): TransactionSpec {
  const { from, to, lead, rows, aligns } = table
  const widths = aligns.map((_, column) => Math.max(3, ...rows.map((row) => lengthOf(row[column]!))))
  const lineOf = (cells: string[]) => `${lead}| ${cells.join(' | ')} |`
  const lines = rows.map((row) => lineOf(row.map((text, column) => pad(text, widths[column]!, aligns[column]!))))
  lines.splice(1, 0, lineOf(widths.map((width, column) => dashes(width, aligns[column]!))))
  const index = place.row === 0 ? 0 : place.row + 1
  const start = from + lines.slice(0, index).reduce((sum, line) => sum + line.length + 1, 0)
  const cell = cellsOf(lines[index]!)[place.column]!
  const anchor = start + cell.from + Math.min(place.offset, cell.text.length)
  const insert = lines.join('\n')
  const isSame = state.sliceDoc(from, to) === insert
  return { selection: { anchor }, ...(!isSame && { changes: { from, to, insert } }) }
}

const END = Infinity

/** Tab at the end of a line such as `| a | b |` starts a table. */
function startTable(state: EditorState): TransactionSpec | null {
  const line = state.doc.lineAt(state.selection.main.head)
  const lead = leadOf(line.text)
  const text = line.text.slice(lead.length).trim()
  if (!/^\|.*[^\s|].*\|/.test(text) || isDivider(text) || codeAround(state, line.from)) return null
  if (line.number > 1 && isRow(state.doc.line(line.number - 1))) return null
  const cells = cellsOf(line.text)
  const place = placeIn(line, state.selection.main.head, 0)
  if (place.column < cells.length - 1) return { selection: { anchor: line.from + cells[place.column + 1]!.to } }
  const rows = [cells.map((cell) => cell.text), cells.map(() => '')]
  const table = { from: line.from, to: line.to, lead, rows, aligns: cells.map(() => null) }
  return write(state, table, { row: 1, column: 0, offset: 0 })
}

/** Tab and Shift-Tab: goes to the next or the previous cell and lines up the columns. After the last cell comes a new row. */
export const moveCell = (by: 1 | -1): Edit => (state) => {
  const table = tableAt(state, state.selection.main.head)
  if (!table) return by > 0 ? startTable(state) : null
  const { rows, aligns, place } = table
  const width = aligns.length
  if (place.row < 0) {
    if (by > 0 && rows.length === 1) rows.push(aligns.map(() => ''))
    return write(state, table, by > 0 ? { row: 1, column: 0, offset: END } : { row: 0, column: width - 1, offset: END })
  }
  const next = place.row * width + place.column + by
  if (next < 0) return write(state, table, place)
  if (next >= rows.length * width) rows.push(aligns.map(() => ''))
  return write(state, table, { row: Math.floor(next / width), column: next % width, offset: END })
}

/** Enter in a table: a new row below, or out of the table when the row is empty. */
export const newRow: Edit = (state) => {
  const { main } = state.selection
  const table = main.empty ? tableAt(state, main.head) : null
  if (!table || main.head === state.doc.lineAt(main.head).from) return null
  const { rows, aligns, place, lead } = table
  const isEmpty = place.row > 0 && rows[place.row]!.every((text) => !text)
  if (!isEmpty) {
    rows.splice(Math.max(place.row, 0) + 1, 0, aligns.map(() => ''))
    return write(state, table, { row: Math.max(place.row, 0) + 1, column: 0, offset: 0 })
  }
  const line = state.doc.lineAt(main.head)
  const quote = lead.trimEnd()
  const out = `\n${quote}\n${lead}`
  const row = { from: line.from - 1, to: line.to }
  const isLast = line.to === table.to
  const changes = state.changes(isLast ? { ...row, insert: out } : [row, { from: table.to, insert: out }])
  return { changes, selection: { anchor: changes.mapPos(table.to, 1) } }
}
