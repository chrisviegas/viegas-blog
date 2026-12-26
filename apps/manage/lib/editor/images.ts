import { syntaxTree } from '@codemirror/language'
import { StateField, type EditorState } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view'

const TALLEST = 180
const WIDEST = 640
const SPACE = 20

/** The size of a preview, from the size in the file name, such as `photo-1200x800.webp`. */
export function previewSize(src: string): { width: number; height: number } | null {
  const [, w, h] = /-(\d+)x(\d+)\.\w+$/.exec(src) ?? []
  if (!Number(w) || !Number(h)) return null
  const scale = Math.min(1, TALLEST / Number(h), WIDEST / Number(w))
  return { width: Math.round(Number(w) * scale), height: Math.round(Number(h) * scale) }
}

/** A small image under its line. An image that does not load takes no space. */
class Preview extends WidgetType {
  constructor(readonly src: string) {
    super()
  }

  override eq(other: Preview) {
    return other.src === this.src
  }

  override get estimatedHeight() {
    const size = previewSize(this.src)
    return size ? size.height + SPACE : -1
  }

  override toDOM(view: EditorView) {
    const box = document.createElement('div')
    box.className = 'image-preview'
    const image = document.createElement('img')
    image.alt = ''
    image.draggable = false
    image.decoding = 'async'
    const size = previewSize(this.src)
    if (size) Object.assign(image.style, { width: `${size.width}px`, aspectRatio: `${size.width} / ${size.height}` })
    else box.hidden = true
    image.onload = () => {
      box.hidden = false
      view.requestMeasure()
    }
    image.onerror = () => {
      box.hidden = true
      view.requestMeasure()
    }
    image.src = this.src
    box.append(image)
    return box
  }

  override ignoreEvent() {
    return false
  }
}

const IMAGE = /!\[[^\]\n]*\]\(<?(https?:\/\/[^\s)>]+)>?(?:[ \t][^\n)]*)?\)/g

export function imagesIn(state: EditorState): { src: string; at: number }[] {
  const tree = syntaxTree(state)
  const found = []
  for (const match of state.doc.toString().matchAll(IMAGE)) {
    const node = tree.resolveInner(match.index, 1)
    if (node.name === 'Image' || node.parent?.name === 'Image') found.push({ src: match[1]!, at: state.doc.lineAt(match.index).to })
  }
  return found
}

const previews = (state: EditorState): DecorationSet =>
  Decoration.set(
    imagesIn(state).map(({ src, at }) => Decoration.widget({ widget: new Preview(src), block: true, side: 1 }).range(at)),
  )

export const imagePreviews = StateField.define<DecorationSet>({
  create: previews,
  update(value, { docChanged, startState, state }) {
    return docChanged || syntaxTree(startState) !== syntaxTree(state) ? previews(state) : value
  },
  provide: (field) => EditorView.decorations.from(field),
})
