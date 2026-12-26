import { isolateHistory } from '@codemirror/commands'
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import type { EditorState, StateCommand, TransactionSpec } from '@codemirror/state'

type Tree = ReturnType<typeof syntaxTree>
export type Node = Tree['topNode']
export type Range = { from: number; to: number }

/** What a key does to the text. Null when the key is not for this place, an empty object when it does nothing. */
export type Edit = (state: EditorState) => TransactionSpec | null

/** Everything a key does is one undo step, apart from what is typed around it. */
export const asStep = (spec: TransactionSpec): TransactionSpec => ({
  userEvent: 'input.format',
  scrollIntoView: true,
  ...spec,
  annotations: isolateHistory.of('full'),
})

export const command = (edit: Edit): StateCommand => ({ state, dispatch }) => {
  const spec = edit(state)
  if (!spec) return false
  if (spec.changes || spec.selection) dispatch(state.update(asStep(spec)))
  return true
}

/** The first edit that knows what to do here. */
export const firstOf = (...edits: Edit[]): Edit => (state) => {
  for (const edit of edits) {
    const spec = edit(state)
    if (spec) return spec
  }
  return null
}

export const treeTo = (state: EditorState, to: number): Tree => ensureSyntaxTree(state, to, 100) ?? syntaxTree(state)

/** The closest node with one of these names around a place, or touching it. */
export function nodeAround(state: EditorState, pos: number, ...names: string[]): Node | null {
  const tree = treeTo(state, pos)
  for (const side of [-1, 1] as const) {
    for (let node: Node | null = tree.resolveInner(pos, side); node; node = node.parent) {
      if (names.includes(node.name)) return node
    }
  }
  return null
}

export function nodesIn(state: EditorState, { from, to }: Range, ...names: string[]): Node[] {
  const found: Node[] = []
  treeTo(state, to).iterate({ from, to, enter: (node) => void (names.includes(node.name) && found.push(node.node)) })
  return found
}

export function quoteDepth(node: Node | null): number {
  let depth = 0
  for (let up = node; up; up = up.parent) if (up.name === 'Blockquote') depth++
  return depth
}

/** The length of the `> ` marks of so many quotes at the start of a line. */
export function quoteLength(text: string, depth: number): number {
  let length = 0
  for (; depth > 0; depth--) length += /^ {0,3}> ?/.exec(text.slice(length))?.[0].length ?? 0
  return length
}

export const spaceAt = (text: string) => /^\s*/.exec(text)![0]
