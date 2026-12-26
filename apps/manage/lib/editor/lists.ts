import { insertNewlineContinueMarkupCommand } from '@codemirror/lang-markdown'
import { countColumn, type ChangeSpec, type EditorState, type StateCommand, type TransactionSpec } from '@codemirror/state'
import { nodeAround, nodesIn, quoteDepth, quoteLength, spaceAt, treeTo, type Edit, type Node, type Range } from './edit'

const isList = (node: Node | null) => node?.name === 'BulletList' || node?.name === 'OrderedList'

type Item = { node: Node; mark: string; column: number; content: number; depth: number }

/** Where an item starts and where its words start, in columns. */
function measure(state: EditorState, node: Node): Item {
  const line = state.doc.lineAt(node.from)
  const { from, to } = node.getChild('ListMark')!
  const depth = quoteDepth(node)
  const text = line.text.slice(quoteLength(line.text, depth))
  const column = countColumn(text, 4, from - line.from - (line.length - text.length))
  const space = spaceAt(state.sliceDoc(to, line.to)).length
  const mark = state.sliceDoc(from, to)
  const gap = space >= 1 && space <= 4 && to + space < line.to ? space : 1
  return { node, mark, column, depth, content: column + mark.length + gap }
}

/** The items that start on the lines of the selection, without the ones inside another selected item. */
function selectedItems(state: EditorState): Item[] {
  treeTo(state, state.doc.length)
  const { main } = state.selection
  const range = { from: state.doc.lineAt(main.from).from, to: state.doc.lineAt(main.to).to }
  const found: Node[] = []
  for (const node of nodesIn(state, range, 'ListItem')) {
    const line = state.doc.lineAt(node.from)
    const isFirst = /^[\s>]*$/.test(line.text.slice(0, node.from - line.from))
    if (node.from >= range.from && isFirst && !(found.length && node.from < found.at(-1)!.to)) found.push(node)
  }
  return found.map((node) => measure(state, node))
}

/** The item before this one at the same level, even when it is in another kind of list. */
function itemBefore(node: Node): Node | null {
  const before = (from: Node) => {
    let sibling = from.prevSibling
    while (sibling?.name === 'QuoteMark') sibling = sibling.prevSibling
    return sibling
  }
  const sibling = before(node)
  if (sibling?.name === 'ListItem') return sibling
  const list = before(node.parent!)
  return isList(list) ? list!.getChildren('ListItem').at(-1)! : null
}

/** Moves the start of lines sideways, inside the quotes they are in. */
function shift(state: EditorState, first: number, last: number, by: number, depth: number): ChangeSpec[] {
  const changes = []
  for (let n = first; by && n <= last; n++) {
    const { from, text } = state.doc.line(n)
    const start = quoteLength(text, depth)
    const space = spaceAt(text.slice(start))
    if (start + space.length === text.length) continue
    const insert = ' '.repeat(Math.max(0, countColumn(space, 4) + by))
    changes.push({ from: from + start, to: from + start + space.length, insert })
  }
  return changes
}

/** Moves an item and everything in it to a column. `mark` replaces its bullet or number. */
function moveItem(state: EditorState, { node, column, mark, depth }: Item, target: number, given = mark): ChangeSpec[] {
  const first = state.doc.lineAt(node.from).number
  const last = state.doc.lineAt(node.to).number
  const { from, to } = node.getChild('ListMark')!
  return [
    ...shift(state, first, first, target - column, depth),
    ...(given === mark ? [] : [{ from, to, insert: given }]),
    ...shift(state, first + 1, last, target - column + given.length - mark.length, depth),
  ]
}

/** Numbers the items of the lists in this part of the text again. A list inside another one starts at 1. */
function renumber(state: EditorState, { from, to }: Range): ChangeSpec[] {
  const changes: ChangeSpec[] = []
  const shifts = new Map<number, { by: number; depth: number }>()
  for (const list of nodesIn(state, { from, to }, 'OrderedList')) {
    const items = list.getChildren('ListItem').map((node) => measure(state, node))
    const start = list.parent?.name === 'ListItem' ? 1 : parseInt(items[0]!.mark)
    items.forEach(({ node, mark, depth }, index) => {
      const number = String(start + index)
      const old = mark.slice(0, -1)
      if (number === old) return
      changes.push({ from: node.getChild('ListMark')!.from, to: node.getChild('ListMark')!.to - 1, insert: number })
      const last = state.doc.lineAt(node.to).number
      for (let n = state.doc.lineAt(node.from).number + 1; n <= last && number.length !== old.length; n++) {
        shifts.set(n, { by: (shifts.get(n)?.by ?? 0) + number.length - old.length, depth })
      }
    })
  }
  return [...changes, ...[...shifts].flatMap(([n, { by, depth }]) => shift(state, n, n, by, depth))]
}

function outerList(state: EditorState, pos: number): Range {
  let found: Range = { from: pos, to: pos }
  for (let node = nodeAround(state, pos, 'ListItem'); node; node = node.parent) if (isList(node)) found = node
  return found
}

/** Applies the moves and then puts the numbers right, all as one change. */
function settle(state: EditorState, moves: ChangeSpec[]): TransactionSpec {
  const moved = state.changes(moves)
  const after = state.update({ changes: moved }).state
  const place = moved.mapPos(state.doc.lineAt(state.selection.main.from).to, 1)
  treeTo(after, after.doc.length)
  const changes = moved.compose(after.changes(renumber(after, outerList(after, place))))
  return { changes, selection: state.selection.map(changes, 1) }
}

/** The bullet or number an item gets in another list. It keeps its own when both lists are of the same kind. */
function markLike(list: Node, mark: string, state: EditorState): string {
  const { from, to } = list.getChildren('ListItem').at(-1)!.getChild('ListMark')!
  const like = state.sliceDoc(from, to)
  return /\d/.test(like) === /\d/.test(mark) ? mark : like
}

/** Tab on list items: puts them inside the item before. The first item of a list has nowhere to go. */
export const nestItems: Edit = (state) => {
  const items = selectedItems(state)
  const [first] = items
  if (!first) return null
  const before = itemBefore(first.node)
  if (!before) return {}
  const inside = before.getChildren('BulletList').concat(before.getChildren('OrderedList')).at(-1)
  const target = inside ? measure(state, inside.getChild('ListItem')!).column : measure(state, before).content
  if (target <= first.column) return {}
  const place = (item: Item) => moveItem(state, item, target, inside ? markLike(inside, item.mark, state) : item.mark)
  return settle(state, items.flatMap(place))
}

/** Shift-Tab on list items: takes them out of the item they are in. */
export const unnestItems: Edit = (state) => {
  const items = selectedItems(state)
  if (!items.length) return null
  const moves = items.flatMap((item) => {
    const outer = item.node.parent!.parent
    if (outer?.name !== 'ListItem') return item.column ? moveItem(state, item, 0) : []
    return moveItem(state, item, measure(state, outer).column, markLike(outer.parent!, item.mark, state))
  })
  return moves.length ? settle(state, moves) : {}
}

const EMPTY_ITEM = /^([\s>]*)(?:[-+*]|\d{1,9}[.)])(?:\s+\[[ xX]\])?\s*$/

/** Leaves a list or a quote. A blank line has to stay behind, or the next words would still belong to it. */
function leave(state: EditorState, lead: string): TransactionSpec {
  const line = state.doc.lineAt(state.selection.main.head)
  const above = line.number > 1 ? state.doc.line(line.number - 1).text : ''
  const insert = /^[\s>]*$/.test(above) ? lead : `${lead.trimEnd()}\n${lead}`
  return { changes: { from: line.from, to: line.to, insert }, selection: { anchor: line.from + insert.length }, userEvent: 'input' }
}

/** Enter on an empty item: one level out, and then out of the list. */
export const leaveList: Edit = (state) => {
  const { main } = state.selection
  const line = state.doc.lineAt(main.head)
  const match = EMPTY_ITEM.exec(line.text)
  if (!main.empty || main.head !== line.to || !match) return null
  const node = nodeAround(state, main.head, 'ListItem')
  if (!node || node.from < line.from || node.to > line.to) return null
  if (node.parent!.parent?.name === 'ListItem') return unnestItems(state)
  return leave(state, line.text.slice(0, quoteLength(line.text, quoteDepth(node))))
}

/** Enter on an empty line of a quote leaves it. */
export const leaveQuote: Edit = (state) => {
  const { main } = state.selection
  const line = state.doc.lineAt(main.head)
  if (!main.empty || main.head !== line.to || !/^[\s>]*>\s*$/.test(line.text)) return null
  if (!nodeAround(state, main.head, 'Blockquote')) return null
  return leave(state, line.text.replace(/>\s*$/, ''))
}

export const continueMarkup: StateCommand = insertNewlineContinueMarkupCommand({ nonTightLists: false })
