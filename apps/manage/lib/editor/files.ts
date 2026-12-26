import type { EditorState, TransactionSpec } from '@codemirror/state'

const LARGEST = 1024 * 1024

/** Raised when a file cannot go in the post. The message is meant for the writer. */
export class FileError extends Error {}

export const isImage = (file: File) => file.type.startsWith('image/')
export const isTextFile = (file: File) => /\.(md|markdown|txt)$/i.test(file.name)

/** The text of a `.md` or `.txt` file. */
export async function readText(file: File): Promise<string> {
  if (!isTextFile(file)) throw new FileError('Only images and .md or .txt files can be added.')
  if (file.size > LARGEST) throw new FileError('This file is over 1 MB.')
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
    if (!text.includes('\0')) return text.replace(/\r\n?/g, '\n').trim()
  } catch {}
  throw new FileError("This file isn't text.")
}

/** Puts the text of a file in the post, apart from the words around it. In an empty post it becomes the post. */
export function insertText(state: EditorState, at: number, text: string): TransactionSpec {
  if (!state.doc.toString().trim()) {
    return { changes: { from: 0, to: state.doc.length, insert: text }, selection: { anchor: text.length } }
  }
  const line = state.doc.lineAt(Math.min(at, state.doc.length))
  const isBlank = !line.text.trim()
  const above = isBlank && line.number > 1 ? state.doc.line(line.number - 1).text : line.text
  const below = line.number < state.doc.lines ? state.doc.line(line.number + 1).text : ''
  const before = above.trim() ? (isBlank ? '\n' : '\n\n') : ''
  const insert = `${before}${text}${below.trim() ? '\n' : ''}`
  const from = isBlank ? line.from : line.to
  return { changes: { from, to: line.to, insert }, selection: { anchor: from + before.length + text.length } }
}
