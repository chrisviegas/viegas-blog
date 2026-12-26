export const THEMES = ['system', 'dark', 'light'] as const

/** `system` follows the reader's device. */
export type Theme = (typeof THEMES)[number]

/** The page color of each theme, also used for the browser's own bars. */
export const PAGE_COLORS = { light: '#ffffff', dark: '#121212' }

export const isTheme = (value: unknown): value is Theme => THEMES.some((theme) => theme === value)

/** The colors of the browser's bars for a theme, one for each setting of the device. */
export const barColors = (theme: Theme) =>
  (['light', 'dark'] as const).map((device) => ({
    media: `(prefers-color-scheme: ${device})`,
    color: PAGE_COLORS[theme === 'system' ? device : theme],
  }))

/**
 * Goes first in the page. It runs before anything is painted, so a picked theme never shows the other one first.
 * The bar colors are made here and not by Next, because React adds its own again when it finds them changed.
 */
export const RESTORE_THEME = `(() => {
  const bars = ${JSON.stringify({ system: barColors('system'), dark: barColors('dark'), light: barColors('light') })}
  let theme = 'system'
  try { theme = localStorage.getItem('theme') } catch {}
  if (!Object.hasOwn(bars, theme)) theme = 'system'
  if (theme !== 'system') document.documentElement.dataset.theme = theme
  for (const { media, color } of bars[theme]) document.head.append(Object.assign(document.createElement('meta'), { name: 'theme-color', media, content: color }))
})()`
