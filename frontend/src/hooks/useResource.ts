import { useCallback, useEffect, useState } from 'react'

interface Result<T> {
  load: (signal: AbortSignal) => Promise<T>
  revision: number
  data?: T
  error?: unknown
  updatedAt?: Date
}

export function useResource<T>(load: (signal: AbortSignal) => Promise<T>, pollMs?: number) {
  const [result, setResult] = useState<Result<T>>()
  const [revision, setRevision] = useState(0)
  const refresh = useCallback(() => setRevision(value => value + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    load(controller.signal).then(
      data => {
        if (active) setResult({ load, revision, data, updatedAt: new Date() })
      },
      error => {
        if (active) setResult({ load, revision, error })
      },
    )
    return () => {
      active = false
      controller.abort()
    }
  }, [load, revision])

  useEffect(() => {
    if (!pollMs) return
    const timer = window.setInterval(() => {
      if (!document.hidden) refresh()
    }, pollMs)
    return () => window.clearInterval(timer)
  }, [pollMs, refresh])

  const current = result?.load === load ? result : undefined
  const loading = current?.revision !== revision
  return {
    data: current?.data,
    updatedAt: current?.updatedAt,
    error: loading ? undefined : current?.error,
    loading,
    refresh,
  }
}
