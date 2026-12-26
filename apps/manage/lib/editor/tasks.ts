import type { EditorState, TransactionSpec } from '@codemirror/state'
import { nodesIn, type Edit } from './edit'

/** Checks the tasks on these lines, or unchecks them when all are done. */
export function toggleTasks(state: EditorState, from: number, to: number): TransactionSpec | null {
  const tasks = nodesIn(state, { from: state.doc.lineAt(from).from, to: state.doc.lineAt(to).to }, 'TaskMarker')
  if (!tasks.length) return null
  const isDone = (at: number) => state.sliceDoc(at + 1, at + 2) !== ' '
  const insert = tasks.every((task) => isDone(task.from)) ? ' ' : 'x'
  return { changes: tasks.map((task) => ({ from: task.from + 1, to: task.from + 2, insert })) }
}

/** Mod-Enter on tasks. */
export const toggleTask: Edit = (state) => toggleTasks(state, state.selection.main.from, state.selection.main.to)
