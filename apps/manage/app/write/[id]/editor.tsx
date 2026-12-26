'use client'

import { openSearchPanel } from '@codemirror/search'
import type { EditorView } from '@codemirror/view'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import type { Paint } from '@viegas/core/markdown'
import { Article } from '@viegas/core/ui'
import { FileError } from '../../../lib/editor/files'
import { ImageError, uploadImage } from '../../../lib/image'
import { createEditor, insertFiles, insertImages } from '../../../lib/markdown-editor'
import { DraftBar, useDraft, type DraftProps } from './use-draft'

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform)
const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files')

/** The text as readers see it. The code gets its colors when they are ready. Links open outside, except to this page. */
function Preview({ text, date, blog }: { text: string; date: Date | null; blog: string }) {
  const [paint, setPaint] = useState<{ with: Paint }>()

  useEffect(() => {
    let isOpen = true
    void import('@viegas/core/code')
      .then(({ loadPaint }) => loadPaint(text))
      .then((loaded) => isOpen && loaded && setPaint({ with: loaded }))
      .catch(() => {})
    return () => {
      isOpen = false
    }
  }, [text])

  const follow = (event: MouseEvent) => {
    const link = event.target instanceof Element && event.target.closest('a')
    if (!link) return
    event.preventDefault()
    const address = link.getAttribute('href') ?? '/'
    if (address.startsWith('#')) document.getElementById(decodeURIComponent(address.slice(1)))?.scrollIntoView()
    else open(new URL(address, blog), '_blank', 'noopener')
  }

  const article = useMemo(() => <Article text={text} date={date ?? new Date()} paint={paint?.with} />, [text, date, paint])
  return (
    <div className="preview" onClick={follow}>
      <main className="column">{article}</main>
    </div>
  )
}

/** The writing screen of a post: its Markdown, and a preview. */
export function Editor(props: DraftProps) {
  const { id, blog } = props
  const parent = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView>(null)
  const scroll = useRef<number>(null)
  const [previewing, setPreviewing] = useState(false)

  const addImages = async (files: File[], at: number) => {
    let problem = ''
    await insertImages(view.current!, at, files, (file) => uploadImage(id, file), (error) => {
      if (error) problem = error instanceof ImageError ? error.message : "The image wasn't added."
    })
    if (problem) draft.say(problem)
  }

  const addFiles = (files: File[], at: number) => {
    const work = insertFiles(view.current!, at, files, addImages)
    draft.busy(work.catch((error) => draft.say(error instanceof FileError ? error.message : "The file wasn't added.")))
  }

  const draft = useDraft(props, (text) => {
    const editor = createEditor({ parent: parent.current!, text, onChange: draft.change, onSave: draft.flush, onFiles: addFiles })
    editor.focus()
    view.current = editor
    return () => editor.destroy()
  })

  const toggle = () => {
    if (!previewing) scroll.current = scrollY
    setPreviewing(!previewing)
  }

  useLayoutEffect(() => {
    if (scroll.current === null) return
    if (!previewing) view.current?.focus()
    scrollTo(0, previewing ? 0 : scroll.current)
  }, [previewing])

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const isMod = isMac() ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
      if (event.defaultPrevented || !isMod || event.altKey || event.shiftKey) return
      const key = event.key.toLowerCase()
      if (key === 'p') toggle()
      else if (key === 'f' && !previewing && view.current) openSearchPanel(view.current)
      else return
      event.preventDefault()
    }
    const allow = (event: DragEvent) => hasFiles(event) && event.preventDefault()
    const drop = (event: DragEvent) => {
      if (event.defaultPrevented || !hasFiles(event)) return
      event.preventDefault()
      if (!previewing && view.current) addFiles([...event.dataTransfer!.files], view.current.state.selection.main.head)
    }
    addEventListener('keydown', press)
    addEventListener('dragover', allow)
    addEventListener('drop', drop)
    return () => {
      removeEventListener('keydown', press)
      removeEventListener('dragover', allow)
      removeEventListener('drop', drop)
    }
  }, [previewing])

  const { text, live } = draft
  return (
    <>
      <DraftBar draft={draft} onClose={() => view.current?.focus()}>
        <button type="button" onClick={toggle}>{previewing ? 'Write' : 'Preview'}</button>
      </DraftBar>
      <main className="writing" ref={parent} hidden={previewing} />
      {previewing && <Preview text={text} date={live.date} blog={blog} />}
    </>
  )
}
