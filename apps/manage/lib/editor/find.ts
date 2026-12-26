import {
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  openSearchPanel,
  search,
  SearchQuery,
  setSearchQuery,
} from '@codemirror/search'
import type { EditorState } from '@codemirror/state'
import { EditorView, keymap, runScopeHandlers, type KeyBinding, type Panel } from '@codemirror/view'

export type Match = { from: number; to: number }

/** The first match from a place on, starting over from the top when there is none. */
export function matchFrom(state: EditorState, query: SearchQuery, from: number): Match | null {
  if (!query.valid) return null
  const after = query.getCursor(state, from).next()
  const match = after.done ? query.getCursor(state).next() : after
  return match.done ? null : { from: match.value.from, to: match.value.to }
}

function button(text: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button')
  element.type = 'button'
  element.textContent = text
  element.onclick = onClick
  return element
}

/** One quiet line at the bottom: the words to find, Previous, Next and Close. */
function createPanel(view: EditorView): Panel {
  const dom = document.createElement('div')
  dom.className = 'find'
  const field = Object.assign(document.createElement('input'), {
    type: 'text',
    placeholder: 'Find',
    autocomplete: 'off',
    spellcheck: false,
    enterKeyHint: 'search',
    value: getSearchQuery(view.state).search,
  })
  field.setAttribute('aria-label', 'Find')
  field.setAttribute('main-field', 'true')
  field.autocapitalize = 'none'
  const previous = button('Previous', () => findPrevious(view))
  const next = button('Next', () => findNext(view))
  const start = view.state.selection.main.from

  const showMatches = () => {
    const has = matchFrom(view.state, getSearchQuery(view.state), 0) !== null
    previous.disabled = next.disabled = !has
  }

  field.oninput = () => {
    const query = new SearchQuery({ search: field.value, literal: true })
    const match = matchFrom(view.state, query, Math.min(start, view.state.doc.length))
    view.dispatch({
      effects: setSearchQuery.of(query),
      ...(match && { selection: { anchor: match.from, head: match.to }, scrollIntoView: true, userEvent: 'select.search' }),
    })
  }
  dom.onkeydown = (event) => {
    if (runScopeHandlers(view, event, 'search-panel')) event.preventDefault()
    else if (event.key === 'Enter' && event.target === field) {
      event.preventDefault()
      if (event.shiftKey) findPrevious(view)
      else findNext(view)
    }
  }
  dom.append(field, previous, next, button('Close', () => closeSearchPanel(view)))
  showMatches()

  return {
    dom,
    mount: () => field.select(),
    update(update) {
      const query = getSearchQuery(update.state)
      const isNew = !query.eq(getSearchQuery(update.startState))
      if (isNew && query.search !== field.value) field.value = query.search
      if (isNew || update.docChanged) showMatches()
    },
  }
}

const scope = 'editor search-panel'

const keys: KeyBinding[] = [
  { key: 'Mod-f', run: openSearchPanel, scope, preventDefault: true },
  { key: 'F3', run: findNext, shift: findPrevious, scope, preventDefault: true },
  { key: 'Mod-g', run: findNext, shift: findPrevious, scope, preventDefault: true },
  { key: 'Escape', run: closeSearchPanel, scope },
]

export const find = [search({ createPanel, literal: true }), keymap.of(keys)]
