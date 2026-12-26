type Cell = { from: number; to: number; text: string }

const DIVIDER = /^[\s>]*\|?(?:\s*:?-+:?\s*\|)+(?:\s*:?-+:?\s*)?$/

export const isDivider = (text: string) => DIVIDER.test(text) && text.includes('|')

/** The cells of one line of a table, with their places in the line. A `\|` does not end a cell. */
export function cellsOf(text: string): Cell[] {
  const start = /^[\s>]*\|?/.exec(text)![0].length
  const cells: Cell[] = []
  const add = (from: number, to: number) => {
    const raw = text.slice(from, to)
    const words = raw.trim()
    const left = words ? from + raw.indexOf(words) : from + Math.min(1, raw.length)
    cells.push({ from: left, to: left + words.length, text: words })
  }
  let from = start
  for (let at = start; at < text.length; at++) {
    if (text[at] === '\\') at++
    else if (text[at] === '|') {
      add(from, at)
      from = at + 1
    }
  }
  if (text.slice(from).trim() || !cells.length) add(from, text.length)
  return cells
}
