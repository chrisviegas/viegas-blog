'use client'

import { useActionState } from 'react'
import { enter } from './actions'
import './enter.css'

export function EnterForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(enter, { error: null, attempt: 0 })
  return (
    <form action={action} className="enter-form">
      <input type="hidden" name="next" value={next} />
      <label className="label" htmlFor="code">Code</label>
      <input
        id="code"
        name="code"
        type="password"
        className="enter-input"
        autoComplete="current-password"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        autoFocus
        required
      />
      <button type="submit" className="pill enter-submit" disabled={pending}>Enter</button>
      <div className="note">
        {state.error && <p key={state.attempt} role="alert" className="enter-error">{state.error}</p>}
      </div>
    </form>
  )
}
