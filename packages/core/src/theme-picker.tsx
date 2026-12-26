'use client'

import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import { barColors, isTheme, THEMES, type Theme } from './theme.ts'

const KEY = 'theme'

const names: Record<Theme, string> = { system: 'System', dark: 'Dark', light: 'Light' }

function shown(): Theme {
  const { theme } = document.documentElement.dataset
  return isTheme(theme) ? theme : 'system'
}

function show(theme: Theme): void {
  const { dataset } = document.documentElement
  if (theme === 'system') delete dataset.theme
  else dataset.theme = theme
  for (const { media, color } of barColors(theme)) {
    document.querySelector(`meta[name="theme-color"][media="${media}"]`)?.setAttribute('content', color)
  }
}

/** Private windows may refuse to store it. Then the choice lasts until the page is closed. */
function keep(theme: Theme): void {
  try {
    if (theme === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, theme)
  } catch {
    return
  }
}

/** One word that opens into the three themes. The choice stays in this browser. */
export function ThemePicker() {
  const [open, setOpen] = useState<Theme | null>(null)
  const group = useRef<HTMLDivElement>(null)
  const wasOpen = useRef(false)

  useEffect(() => {
    if (open) group.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus()
    else if (wasOpen.current) group.current?.querySelector('button')?.focus()
    wasOpen.current = false
  }, [open])

  const close = () => {
    wasOpen.current = true
    setOpen(null)
  }
  const pick = (theme: Theme) => {
    show(theme)
    keep(theme)
    close()
  }
  const leave = (event: FocusEvent) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(null)
  }
  const escape = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && open) close()
  }
  return (
    <div className="theme" role="group" aria-label="Theme" ref={group} data-open={open !== null} onBlur={leave} onKeyDown={escape}>
      {open === null ? (
        <button type="button" aria-expanded={false} onClick={() => setOpen(shown())}>Theme</button>
      ) : (
        THEMES.map((theme) => (
          <button key={theme} type="button" aria-pressed={theme === open} onClick={() => pick(theme)}>{names[theme]}</button>
        ))
      )}
    </div>
  )
}
