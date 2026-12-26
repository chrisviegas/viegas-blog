import { StateEffect, StateField, type EditorState } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { codeAround } from './code'

const rest = StateEffect.define()

/** On while he types. Goes off when the editor loses focus. */
const typing = StateField.define<boolean>({
  create: () => false,
  update(value, transaction) {
    if (transaction.effects.some((effect) => effect.is(rest))) return false
    return value || transaction.isUserEvent('input') || transaction.isUserEvent('delete')
  },
  provide: (field) => EditorView.editorAttributes.from(field, (on): Record<string, string> => (on ? { class: 'typing' } : {})),
})

const farLine = Decoration.line({ class: 'far' })

/** The first and last lines of the paragraph with the cursor. A code block is one paragraph, even with blank lines. */
export function nearLines(state: EditorState): [number, number] {
  const { doc, selection } = state
  const isBlank = (n: number) => doc.line(n).text.trim() === ''
  let first = doc.lineAt(selection.main.from).number
  let last = doc.lineAt(selection.main.to).number
  const block = codeAround(state, selection.main.head)
  if (block?.opening) {
    return [Math.min(first, block.opening.number), Math.max(last, Math.min(block.last.number + 1, doc.lines))]
  }
  while (first > 1 && !isBlank(first) && !isBlank(first - 1)) first--
  while (last < doc.lines && !isBlank(last) && !isBlank(last + 1)) last++
  return [first, last]
}

function markFar(view: EditorView): DecorationSet {
  const { doc } = view.state
  const [first, last] = nearLines(view.state)
  const marks = []
  for (const { from, to } of view.visibleRanges) {
    for (let n = doc.lineAt(from).number; n <= doc.lineAt(to).number; n++) {
      if (n < first || n > last) marks.push(farLine.range(doc.line(n).from))
    }
  }
  return Decoration.set(marks, true)
}

const paragraph = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = markFar(view)
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.selectionSet || update.viewportChanged) this.decorations = markFar(update.view)
    }
  },
  { decorations: (plugin) => plugin.decorations },
)

/** Dims every paragraph but the one being written. */
export const focusParagraph = [
  typing,
  paragraph,
  EditorView.domEventHandlers({ blur: (_event, view) => view.dispatch({ effects: rest.of(null) }) }),
]
