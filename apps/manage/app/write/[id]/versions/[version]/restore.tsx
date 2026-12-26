'use client'

import { useFormStatus } from 'react-dom'

export function RestoreButton() {
  const { pending } = useFormStatus()
  return (
    <button type="submit" className="pill" disabled={pending}>
      Restore
    </button>
  )
}
