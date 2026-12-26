'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'

const NOT_AN_IMAGE = "There's no image in that. Copy or drag the image itself, not its link."

const isField = (target: EventTarget | null) => target instanceof Element && target.closest('input, textarea') !== null

type Props = {
  image: string | null
  uploading: boolean
  onFile: (file: File) => void
  onRemove: () => void
  onError: (message: string) => void
}

/** Takes the image of a project. A click opens the file picker, and pasting or dropping works on the whole page. */
export function ImageBox({ image, uploading, onFile, onRemove, onError }: Props) {
  const [dragging, setDragging] = useState(false)
  const picker = useRef<HTMLInputElement>(null)

  const take = useEffectEvent((event: Event, data: DataTransfer | null) => {
    const files = [...(data?.files ?? [])]
    const file = files.find(({ type }) => type.startsWith('image/')) ?? files[0]
    if (!file && isField(event.target)) return
    event.preventDefault()
    if (file) onFile(file)
    else onError(NOT_AN_IMAGE)
  })

  useEffect(() => {
    const listeners = new AbortController()
    const { signal } = listeners
    addEventListener('paste', (event) => take(event, event.clipboardData), { signal })
    addEventListener('dragover', (event) => {
      const hasFile = event.dataTransfer?.types.includes('Files') ?? false
      if (hasFile || !isField(event.target)) event.preventDefault()
      setDragging(hasFile)
    }, { signal })
    addEventListener('dragleave', (event) => {
      if (event.relatedTarget === null) setDragging(false)
    }, { signal })
    addEventListener('drop', (event) => {
      setDragging(false)
      take(event, event.dataTransfer)
    }, { signal })
    return () => listeners.abort()
  }, [])

  const isEmpty = !image || uploading || dragging
  return (
    <div className="field">
      <span className="label">Image (optional)</span>
      <button
        type="button"
        className="image-box"
        data-dragging={dragging}
        disabled={uploading}
        aria-label={image ? 'Change the image' : 'Add an image'}
        onClick={() => picker.current?.click()}
      >
        {image && <img src={image} alt="" />}
        {isEmpty && (
          <span className="image-box-text">
            {uploading ? 'Adding…' : dragging ? 'Drop it' : (
              <>
                <span>Drop an image here</span>
                <span>or paste it, or click to choose</span>
              </>
            )}
          </span>
        )}
      </button>
      {image && !uploading && (
        <div className="field-actions">
          <button type="button" onClick={() => picker.current?.click()}>Change</button>
          <button type="button" onClick={onRemove}>Remove</button>
        </div>
      )}
      <input
        ref={picker}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const [file] = event.target.files ?? []
          if (file) onFile(file)
          event.target.value = ''
        }}
      />
    </div>
  )
}
