import { history, undo } from '@codemirror/commands'
import { EditorSelection, EditorState, type StateCommand, type TransactionSpec } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { asStep, command, type Edit } from '../lib/editor/edit'
import { language, writingKeys } from '../lib/markdown-editor'

/** A post written with `‸` for the cursor, or `«` and `»` around the selection. */
export function post(marked: string): EditorState {
  const doc = marked.replace(/[‸«»]/g, '')
  const from = marked.search(/[‸«]/)
  const to = marked.includes('»') ? marked.indexOf('»') - 1 : from
  const selection = EditorSelection.single(from, to)
  return EditorState.create({ doc, selection, extensions: [history(), language] })
}

export function show(state: EditorState): string {
  const { from, to, empty } = state.selection.main
  const doc = state.doc.toString()
  return empty ? `${doc.slice(0, from)}‸${doc.slice(from)}` : `${doc.slice(0, from)}«${doc.slice(from, to)}»${doc.slice(to)}`
}

function apply(state: EditorState, run: StateCommand): EditorState | null {
  let next = state
  return run({ state, dispatch: (transaction) => void (next = transaction.state) }) ? next : null
}

/** Runs an edit, and checks that one undo takes all of it back. Null when the edit is not for this place. */
export function edit(change: Edit, marked: string): string | null {
  const before = post(marked)
  const after = apply(before, command(change))
  if (!after) return null
  if (!after.doc.eq(before.doc)) {
    const back = apply(after, undo)
    if (!back?.doc.eq(before.doc)) throw new Error('One undo does not take it back.')
  }
  return show(after)
}

export function typed(change: (state: EditorState) => TransactionSpec | null, marked: string): string | null {
  const state = post(marked)
  const spec = change(state)
  return spec && show(state.update(asStep(spec)).state)
}

/** Presses keys one after another, the way the editor does. Null when no command took a key. */
export function press(marked: string, ...keys: string[]): string | null {
  let state = post(marked)
  for (const name of keys) {
    const isShift = name.startsWith('Shift-')
    const key = name.replace('Shift-', '')
    const taken = writingKeys.some((binding) => {
      const run = isShift ? binding.shift : binding.run
      if (binding.key !== key || !run) return false
      const view = { state, dispatch: (transaction: { state: EditorState }) => void (state = transaction.state) }
      return run(view as unknown as EditorView)
    })
    if (!taken) return null
  }
  return show(state)
}
