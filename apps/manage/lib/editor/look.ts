import { LanguageDescription, syntaxHighlighting, syntaxTree } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import type { EditorState, Range as Placed } from '@codemirror/state'
import { Decoration, ViewPlugin, type DecorationSet, type EditorView, type ViewUpdate } from '@codemirror/view'
import { tagHighlighter, tags } from '@lezer/highlight'
import type { Node } from './edit'
import { labelOf } from './marks'

/** The language of a code block, from the first word after its fence. */
export function languageFor(info: string): LanguageDescription | null {
  const name = /^[^\s{,]*/.exec(info)![0].toLowerCase()
  if (!name || name === 'text') return null
  return LanguageDescription.matchLanguageName(languages, name, false) ?? LanguageDescription.matchFilename(languages, `x.${name}`)
}

/** Names for the parts of the text. The colors are in editor.css. */
const words = tagHighlighter([
  { tag: tags.heading, class: 'md-heading' },
  { tag: tags.strong, class: 'md-strong' },
  { tag: tags.emphasis, class: 'md-em' },
  { tag: tags.strikethrough, class: 'md-strike' },
  { tag: tags.quote, class: 'md-quote' },
  { tag: [tags.url, tags.labelName], class: 'md-address' },
  { tag: [tags.processingInstruction, tags.contentSeparator], class: 'md-mark' },
])

const code = tagHighlighter([
  { tag: [tags.keyword, tags.modifier, tags.operator, tags.self, tags.function(tags.punctuation)], class: 'code-keyword' },
  { tag: [tags.string, tags.regexp, tags.tagName, tags.inserted, tags.special(tags.string)], class: 'code-string' },
  {
    tag: [tags.number, tags.bool, tags.null, tags.atom, tags.constant(tags.variableName), tags.standard(tags.variableName)],
    class: 'code-constant',
  },
  {
    tag: [
      tags.function(tags.variableName),
      tags.function(tags.propertyName),
      tags.typeName,
      tags.className,
      tags.attributeName,
      tags.macroName,
    ],
    class: 'code-function',
  },
  { tag: [tags.comment, tags.meta], class: 'code-comment' },
  { tag: [tags.punctuation, tags.derefOperator], class: 'code-punctuation' },
  { tag: tags.deleted, class: 'code-deleted' },
  { tag: tags.link, class: 'code-link' },
])

const inlineCode = Decoration.mark({ class: 'md-code', attributes: { spellcheck: 'false' } })
const link = Decoration.mark({ class: 'md-link' })
const task = Decoration.mark({ class: 'md-task' })

const codeLine = (isFirst: boolean, isLast: boolean) =>
  Decoration.line({
    class: `code${isFirst ? ' code-first' : ''}${isLast ? ' code-last' : ''}`,
    attributes: { spellcheck: 'false' },
  })

function markCode(state: EditorState, node: Node, from: number, to: number, marks: Placed<Decoration>[]) {
  const first = state.doc.lineAt(node.from).number
  const last = state.doc.lineAt(node.to).number
  const end = Math.min(last, state.doc.lineAt(to).number)
  for (let n = Math.max(first, state.doc.lineAt(from).number); n <= end; n++) {
    marks.push(codeLine(n === first, n === last).range(state.doc.line(n).from))
  }
}

function look(view: EditorView): DecorationSet {
  const { state } = view
  const marks: Placed<Decoration>[] = []
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter(node) {
        if (node.name === 'FencedCode' || node.name === 'CodeBlock') {
          markCode(state, node.node, from, to, marks)
          return false
        }
        if (node.name === 'InlineCode') marks.push(inlineCode.range(node.from, node.to))
        else if (node.name === 'TaskMarker') marks.push(task.range(node.from, node.to))
        else if (node.name === 'Link') {
          const label = labelOf(node.node)
          if (label && label.from < label.to) marks.push(link.range(label.from, label.to))
        } else if (node.name === 'URL' && !/^(Link|Image|LinkReference)$/.test(node.node.parent?.name ?? '')) {
          marks.push(link.range(node.from, node.to))
        }
        return undefined
      },
    })
  }
  return Decoration.set(marks, true)
}

const shapes = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = look(view)
    }
    update(update: ViewUpdate) {
      const isParsed = syntaxTree(update.startState) !== syntaxTree(update.state)
      if (update.docChanged || update.viewportChanged || isParsed) this.decorations = look(update.view)
    }
  },
  { decorations: (plugin) => plugin.decorations },
)

/** Text that looks like what it means, and soft colors in the code. */
export const looks = [shapes, syntaxHighlighting(words), syntaxHighlighting(code)]
