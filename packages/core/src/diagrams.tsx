'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'

type Mermaid = typeof import('mermaid').default
type Rendered = { id: string; svg: string; width: number; diagramType: string }

/** How small a wide diagram may get before it scrolls sideways instead. A pie is mostly drawing, so it can shrink more. */
const smallest = (type: string) => (type === 'pie' ? 0.62 : 0.72)

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect
const renderedCache = new Map<string, Rendered>()
let mermaidPromise: Promise<Mermaid> | undefined
let nextId = 1

const loadMermaid = () => (mermaidPromise ??= import('mermaid').then((mod) => mod.default))

function isDarkMode(): boolean {
  const { theme } = document.documentElement.dataset
  if (theme === 'dark') return true
  if (theme === 'light') return false
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function rgbToHex(value: string, fallback: string): string {
  const match = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(value)
  if (!match) return fallback
  return (
    '#' +
    [match[1], match[2], match[3]]
      .map((part) => Number(part).toString(16).padStart(2, '0'))
      .join('')
  )
}

function readThemeVars(dark: boolean): Record<string, string | boolean> {
  const probe = document.createElement('span')
  probe.style.display = 'none'
  document.documentElement.append(probe)
  const color = (cssVar: string, fallback: string) => {
    probe.style.color = `var(${cssVar})`
    return rgbToHex(getComputedStyle(probe).color, fallback)
  }
  const bg = color('--bg', dark ? '#121212' : '#ffffff')
  const card = color('--card', dark ? '#1b1b1b' : '#f6f6f6')
  const line = color('--line', dark ? '#2a2a2a' : '#e4e4e4')
  const far = color('--far', dark ? '#575757' : '#b9b9b9')
  const muted = color('--muted', dark ? '#8f8f8f' : '#737373')
  const text = color('--text', dark ? '#cfcfcf' : '#333333')
  const strong = color('--strong', dark ? '#f0f0f0' : '#1a1a1a')
  probe.remove()

  const fontFamily = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif'
  const alt = dark ? '#242424' : '#ececec'
  const deep = dark ? '#2f2f2f' : '#dfdfdf'
  const scale = dark
    ? ['#262626', '#333333', '#424242', '#525252', '#2d2d2d', '#3b3b3b', '#4a4a4a', '#5a5a5a', '#222222', '#303030', '#3f3f3f', '#4e4e4e']
    : ['#f2f2f2', '#e4e4e4', '#d4d4d4', '#c4c4c4', '#ebebeb', '#dcdcdc', '#cccccc', '#bdbdbd', '#f6f6f6', '#e8e8e8', '#d9d9d9', '#c9c9c9']
  const pie = dark
    ? ['#2a2a2a', '#3b3b3b', '#4d4d4d', '#5f5f5f', '#333333', '#444444', '#565656', '#666666', '#2e2e2e', '#404040', '#515151', '#626262']
    : ['#e8e8e8', '#d4d4d4', '#bfbfbf', '#ababab', '#f0f0f0', '#dcdcdc', '#c9c9c9', '#b5b5b5', '#e2e2e2', '#cecece', '#bababa', '#a6a6a6']
  const git = dark
    ? ['#dedede', '#c4c4c4', '#ababab', '#949494', '#d1d1d1', '#b8b8b8', '#9e9e9e', '#8a8a8a']
    : ['#262626', '#404040', '#595959', '#6e6e6e', '#333333', '#4d4d4d', '#636363', '#707070']

  const vars: Record<string, string | boolean> = {
    darkMode: dark,
    background: bg,
    fontFamily,
    fontSize: '14px',
    primaryColor: card,
    primaryTextColor: strong,
    primaryBorderColor: far,
    secondaryColor: alt,
    secondaryTextColor: text,
    secondaryBorderColor: far,
    tertiaryColor: deep,
    tertiaryTextColor: strong,
    tertiaryBorderColor: far,
    lineColor: muted,
    textColor: text,
    mainBkg: card,
    nodeBorder: far,
    clusterBkg: bg,
    clusterBorder: line,
    edgeLabelBackground: bg,
    titleColor: strong,
    noteBkgColor: alt,
    noteTextColor: text,
    noteBorderColor: far,
    actorBkg: card,
    actorBorder: far,
    actorTextColor: strong,
    actorLineColor: far,
    signalColor: muted,
    signalTextColor: text,
    labelBoxBkgColor: card,
    labelBoxBorderColor: far,
    labelTextColor: text,
    loopTextColor: text,
    activationBkgColor: alt,
    activationBorderColor: far,
    sequenceNumberColor: bg,
    sectionBkgColor: card,
    altSectionBkgColor: bg,
    sectionBkgColor2: alt,
    taskBkgColor: alt,
    taskBorderColor: far,
    taskTextColor: strong,
    taskTextLightColor: strong,
    taskTextDarkColor: strong,
    taskTextOutsideColor: text,
    activeTaskBkgColor: deep,
    activeTaskBorderColor: muted,
    doneTaskBkgColor: card,
    doneTaskBorderColor: line,
    critBkgColor: deep,
    critBorderColor: strong,
    gridColor: line,
    todayLineColor: strong,
    pieTitleTextColor: strong,
    pieSectionTextColor: strong,
    pieLegendTextColor: text,
    pieStrokeColor: bg,
    pieOuterStrokeColor: far,
    pieOpacity: '1',
    pieTitleTextSize: '16px',
    pieSectionTextSize: '16px',
    pieLegendTextSize: '16px',
    commitLabelColor: text,
    commitLabelBackground: card,
    tagLabelColor: strong,
    tagLabelBackground: alt,
    tagLabelBorder: far,
    attributeBackgroundColorOdd: bg,
    attributeBackgroundColorEven: card,
    labelBackground: bg,
  }
  scale.forEach((value, index) => {
    vars[`cScale${index}`] = value
    vars[`cScaleLabel${index}`] = strong
    vars[`pie${index + 1}`] = pie[index]!
  })
  git.forEach((value, index) => {
    vars[`git${index}`] = value
    vars[`gitInv${index}`] = bg
    vars[`gitBranchLabel${index}`] = bg
  })
  return vars
}

function mountSvg(pre: HTMLPreElement, rendered: Rendered): void {
  const existing = pre.parentElement?.classList.contains('diagram-box') ? pre.parentElement : null
  const box = existing ?? document.createElement('div')
  if (!existing) {
    box.className = 'diagram-box'
    pre.before(box)
    box.append(pre)
  }
  pre.classList.add('sr-only')

  let stage = box.querySelector<HTMLDivElement>(':scope > .diagram-svg')
  if (!stage) {
    stage = document.createElement('div')
    stage.className = 'diagram-svg'
    box.prepend(stage)
  }
  const uniqueId = `mmd-id-${nextId++}`
  stage.innerHTML = rendered.svg.replaceAll(rendered.id, uniqueId)

  const svg = stage.querySelector('svg')
  if (!svg) return
  if (!svg.hasAttribute('aria-labelledby') && !svg.hasAttribute('aria-label')) {
    const clean = rendered.diagramType.replace(/diagram$/i, '').replace(/([a-z])([A-Z])/g, '$1 $2').trim().toLowerCase()
    const label = clean ? `${clean[0]!.toUpperCase()}${clean.slice(1)} diagram` : 'Diagram'
    svg.setAttribute('aria-label', label)
  }
  svg.removeAttribute('height')
  svg.style.width = '100%'
  svg.style.height = 'auto'
  if (rendered.width > 0) {
    const natural = Math.ceil(rendered.width)
    svg.style.maxWidth = `${natural}px`
    svg.style.minWidth = `${Math.ceil(natural * smallest(rendered.diagramType))}px`
  }
}

/** Renders Mermaid code blocks inside `.prose` lazily, following light and dark themes. */
export function Diagrams({ html }: { html: string }) {
  const root = useRef<HTMLDivElement>(null)
  const [dark, setDark] = useState<boolean | null>(null)

  useEffect(() => {
    const sync = () => setDark(isDarkMode())
    sync()
    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    media.addEventListener('change', sync)
    return () => {
      observer.disconnect()
      media.removeEventListener('change', sync)
    }
  }, [])

  useIsoLayoutEffect(() => {
    const container = root.current
    if (!container) return
    const currentDark = dark ?? isDarkMode()
    const prefix = currentDark ? 'dark\0' : 'light\0'
    for (const pre of container.querySelectorAll<HTMLPreElement>('pre.diagram')) {
      const source = pre.querySelector('code')?.textContent?.trim()
      if (!source) continue
      const cached = renderedCache.get(prefix + source)
      if (cached) mountSvg(pre, cached)
    }
  }, [html, dark])

  useEffect(() => {
    const container = root.current
    if (!container || dark === null) return
    const blocks = [...container.querySelectorAll<HTMLPreElement>('pre.diagram')]
    if (!blocks.length) return

    let active = true
    const prefix = dark ? 'dark\0' : 'light\0'
    const pending = new Set<HTMLPreElement>()

    const draw = async (pre: HTMLPreElement) => {
      if (!active || pending.has(pre)) return
      const source = pre.querySelector('code')?.textContent?.trim()
      if (!source) return
      const key = prefix + source
      const cached = renderedCache.get(key)
      if (cached) {
        if (active && pre.isConnected) mountSvg(pre, cached)
        return
      }
      pending.add(pre)
      const id = `mmd-id-${nextId++}`
      try {
        const mermaid = await loadMermaid()
        if (!active || !pre.isConnected) return
        const result = await mermaid.render(id, source, {
          config: {
            securityLevel: 'strict',
            theme: 'base',
            flowchart: { nodeSpacing: 32, rankSpacing: 32, padding: 10, diagramPadding: 2 },
            themeVariables: readThemeVars(dark),
          },
        })
        if (!active || !pre.isConnected) return
        const rendered: Rendered = { id, svg: result.svg, width: result.width, diagramType: result.diagramType }
        if (renderedCache.size > 60) {
          const oldest = renderedCache.keys().next().value
          if (oldest) renderedCache.delete(oldest)
        }
        renderedCache.set(key, rendered)
        mountSvg(pre, rendered)
      } catch {
        document.getElementById(id)?.remove()
        document.getElementById(`d${id}`)?.remove()
      } finally {
        pending.delete(pre)
      }
    }

    const targets = new Map<Element, HTMLPreElement>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const pre = targets.get(entry.target)
          observer.unobserve(entry.target)
          if (pre) void draw(pre)
        }
      },
      { rootMargin: '300px 0px' },
    )

    for (const pre of blocks) {
      const source = pre.querySelector('code')?.textContent?.trim()
      if (!source) continue
      if (renderedCache.has(prefix + source)) continue
      const target = pre.parentElement?.classList.contains('diagram-box') ? pre.parentElement : pre
      targets.set(target, pre)
      observer.observe(target)
    }

    return () => {
      active = false
      observer.disconnect()
    }
  }, [html, dark])

  return <div className="prose" ref={root} dangerouslySetInnerHTML={{ __html: html }} />
}
