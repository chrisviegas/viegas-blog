import { createCssVariablesTheme, createHighlighterCore, type HighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import { bundledLanguages, type BundledLanguage } from 'shiki/langs'
import { languagesIn, type Paint } from './markdown.ts'

const THEME = 'blog'

let shared: Promise<HighlighterCore> | undefined

/** One highlighter for the whole app. The colors are CSS variables, so they follow the theme of the page. */
const highlighter = () =>
  (shared ??= createHighlighterCore({
    themes: [createCssVariablesTheme({ name: THEME, variablePrefix: '--code-' })],
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  }))

const isKnown = (language: string): language is BundledLanguage => Object.hasOwn(bundledLanguages, language)

/** Loads the languages a text uses and returns what colors its code. Undefined when there is nothing to color. */
export async function loadPaint(text: string): Promise<Paint | undefined> {
  const languages = languagesIn(text).filter(isKnown)
  if (!languages.length) return undefined
  const ready = await highlighter()
  const loaded = new Set(ready.getLoadedLanguages())
  await Promise.all(languages.filter((l) => !loaded.has(l)).map((language) => ready.loadLanguage(bundledLanguages[language])))
  return (code, language) => {
    if (!languages.includes(language as BundledLanguage)) return null
    const html = ready.codeToHtml(code, { lang: language, theme: THEME, tokenizeTimeLimit: 2000 })
    return html.replace(/^<pre[^>]*><code>/, '').replace(/<\/code><\/pre>$/, '')
  }
}
