import { useState } from 'react'
import { ApiError } from '../api'
import type { Errors } from '../validation'

export type Status = 'idle' | 'submitting' | 'success'

/** Shared submit flow: loading flag, server field errors, and a general message (429/5xx/network). */
export function useSubmit(known: string[]) {
  const [status, setStatus] = useState<Status>('idle')
  const [errors, setErrors] = useState<Errors>({})
  const [general, setGeneral] = useState('')

  async function run<T>(call: () => Promise<T>, onError?: (e: ApiError) => boolean): Promise<T | undefined> {
    setStatus('submitting')
    setGeneral('')
    try {
      const r = await call()
      setStatus('success')
      return r
    } catch (e) {
      setStatus('idle')
      const err = e instanceof ApiError ? e : new ApiError(0, 'Network error')
      if (onError?.(err)) return
      if (err.status === 429) setGeneral('Too many requests. Please try again later.')
      else if (err.status === 400 && Object.keys(err.fields).length) {
        setErrors(err.fields)
        // Nothing the user can see next to a field: show a message instead.
        if (!known.some((k) => err.fields[k])) setGeneral(Object.values(err.fields)[0] ?? err.message)
      } else if (err.status === 400 || err.status === 415) setGeneral(err.message)
      else setGeneral('Something went wrong. Your details are still here, please try again.')
    }
  }
  return { status, setStatus, errors, setErrors, general, setGeneral, run }
}
