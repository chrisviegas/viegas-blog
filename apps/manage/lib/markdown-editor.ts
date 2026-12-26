import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { deleteMarkupBackward, markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorState, Prec, type Extension } from '@codemirror/state'
import { EditorView, keymap, placeholder, type KeyBinding } from '@codemirror/view'
import { closeBracket, indentCode, newlineInCode, openCode } from './editor/code'
import { asStep, command, firstOf } from './editor/edit'
import { FileError, insertText, isImage, isTextFile, readText } from './editor/files'
import { find } from './editor/find'
import { focusParagraph } from './editor/focus'
import { imagePreviews } from './editor/images'
import { continueMarkup, leaveList, leaveQuote, nestItems, unnestItems } from './editor/lists'
import { languageFor, looks } from './editor/look'
import { BOLD, CODE, ITALIC, pasteLink, STRIKE, toggleLink, toggleMark, wrapTyped } from './editor/marks'
import { moveCell, newRow } from './editor/tables'
import { toggleTask, toggleTasks } from './editor/tasks'
import { describe } from './image'

/** Notes that stand in for images still uploading. They never leave the editor. */
const NOTES = /!\[Adding image \d+…\]\(\)\n*/g

/** Markdown, with colors for the code. */
export const language = markdown({
  base: markdownLanguage,
  codeLanguages: languageFor,
  addKeymap: false,
  pasteURLAsLink: false,
})

const always = (key: string, run: KeyBinding['run']): KeyBinding => ({ key, run, preventDefault: true })

export const writingKeys: KeyBinding[] = [
  always('Mod-b', command(toggleMark(BOLD))),
  always('Mod-i', command(toggleMark(ITALIC))),
  always('Mod-e', command(toggleMark(CODE))),
  always('Mod-Shift-x', command(toggleMark(STRIKE))),
  always('Mod-k', command(toggleLink)),
  { key: 'Mod-Enter', run: command(toggleTask) },
  { key: 'Enter', run: command(firstOf(newlineInCode, openCode, newRow, leaveList, leaveQuote)) },
  { key: 'Enter', run: continueMarkup },
  { key: 'Backspace', run: deleteMarkupBackward },
  {
    key: 'Tab',
    run: command(firstOf(moveCell(1), indentCode(1), nestItems)),
    shift: command(firstOf(moveCell(-1), indentCode(-1), unnestItems)),
  },
]

/** Wraps the selection in what is typed. Everything else goes in as it is, so HTML tags are not closed by themselves. */
const smartTyping = Prec.high(
  EditorView.inputHandler.of((view, from, to, text, insert) => {
    const { main } = view.state.selection
    const isSelection = from === main.from && to === main.to
    const spec = (isSelection && wrapTyped(view.state, text)) || closeBracket(view.state, from, to, text)
    if (spec) view.dispatch(asStep(spec))
    else if (text === '>' || text === '/') view.dispatch(insert())
    else return false
    return true
  }),
)

function clickTask(event: MouseEvent, view: EditorView): boolean {
  const box = event.target instanceof Element && event.target.closest('.md-task')
  if (!box || event.button) return false
  const at = view.posAtDOM(box)
  const spec = toggleTasks(view.state, at, at)
  if (!spec) return false
  event.preventDefault()
  view.dispatch({ ...asStep(spec), userEvent: 'task', scrollIntoView: false })
  return true
}

type Options = {
  parent: HTMLElement
  text: string
  onChange: (text: string) => void
  onSave: () => void
  onFiles: (files: File[], at: number) => void
}

const filesIn = (data: DataTransfer | null) => Array.from(data?.files ?? [])

/** A text editor that knows Markdown. The page scrolls, not the editor. */
export function createEditor({ parent, text, onChange, onSave, onFiles }: Options): EditorView {
  const save = () => {
    onSave()
    return true
  }
  const extensions: Extension[] = [
    history(),
    keymap.of([always('Mod-s', save), ...writingKeys]),
    find,
    keymap.of([...defaultKeymap, ...historyKeymap]),
    smartTyping,
    language,
    looks,
    imagePreviews,
    focusParagraph,
    placeholder('# Title'),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ 'aria-label': 'Post text in Markdown', spellcheck: 'true', autocapitalize: 'sentences', autocorrect: 'on' }),
    EditorView.scrollMargins.of(() => ({ top: 110, bottom: 140 })),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) onChange(update.state.doc.toString().replace(NOTES, ''))
    }),
    EditorView.domEventHandlers({
      mousedown: clickTask,
      paste(event, view) {
        const files = filesIn(event.clipboardData)
        const pasted = event.clipboardData?.getData('text/plain') ?? ''
        if (files.some(isTextFile) || (files.length && !pasted)) {
          onFiles(files, view.state.selection.main.head)
          return true
        }
        const link = pasteLink(view.state, pasted)
        if (link) view.dispatch(asStep(link))
        return link !== null
      },
      drop(event, view) {
        const files = filesIn(event.dataTransfer)
        if (!files.length) return false
        event.preventDefault()
        onFiles(files, view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? view.state.selection.main.head)
        return true
      },
    }),
  ]
  return new EditorView({ parent, state: EditorState.create({ doc: text, selection: { anchor: text.length }, extensions }) })
}

/** Puts dropped or pasted files in the text: first the text files, then the images. Throws when one was refused. */
export async function insertFiles(view: EditorView, at: number, files: File[], addImages: (images: File[], at: number) => Promise<void>) {
  const images = files.filter(isImage)
  let place = at
  let problem: unknown
  for (const file of files.filter((other) => !isImage(other))) {
    try {
      const text = await readText(file)
      if (text) view.dispatch(asStep(insertText(view.state, place, text)))
      if (text) place = view.state.selection.main.head
    } catch (error) {
      problem = error
    }
  }
  if (images.length) await addImages(images, Math.min(place, view.state.doc.length))
  if (problem) throw problem instanceof FileError ? problem : new FileError("The file wasn't added.")
}

let uploads = 0

/**
 * Puts a note in the text for each image, then uploads them one by one and swaps each note for its image.
 * The rest of the text can be edited meanwhile. `onDone` runs after each image, with the error if it failed.
 */
export async function insertImages(
  view: EditorView,
  at: number,
  files: File[],
  upload: (file: File) => Promise<string>,
  onDone: (error?: unknown) => void,
): Promise<void> {
  const images = files.map((file) => ({ file, note: `![Adding image ${++uploads}…]()` }))
  const line = view.state.doc.lineAt(at)
  const before = line.text.trim() ? '\n\n' : ''
  const insert = `${before}${images.map(({ note }) => `${note}\n\n`).join('')}`
  const position = before ? line.to : line.from
  view.dispatch({ changes: { from: position, insert }, selection: { anchor: position + insert.length }, scrollIntoView: true })
  for (const { file, note } of images) {
    const swap = (text: string) => {
      const from = view.state.doc.toString().indexOf(note)
      if (from >= 0) view.dispatch({ changes: { from, to: from + note.length, insert: text } })
    }
    try {
      swap(`![${describe(file.name)}](${await upload(file)})`)
      onDone()
    } catch (error) {
      swap('')
      onDone(error)
    }
  }
}
