import { useCallback, useEffect, useState } from 'react'
import { api } from './api'

export type Load<T> =
  | { state: 'loading' }
  | { state: 'ready'; data: T }
  | { state: 'error'; message: string; status: number }

// โหลดข้อมูลจาก API พร้อมสถานะ loading / ready / error และฟังก์ชัน reload
export function useApi<T>(path: string | null) {
  const [result, setResult] = useState<Load<T>>({ state: 'loading' })
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick(t => t + 1), [])

  useEffect(() => {
    if (!path) return
    let alive = true
    setResult(prev => (prev.state === 'ready' ? prev : { state: 'loading' }))
    api<T>(path)
      .then(data => alive && setResult({ state: 'ready', data }))
      .catch(err => alive && setResult({ state: 'error', message: err.message, status: err.status ?? 0 }))
    return () => { alive = false }
  }, [path, tick])

  return { ...result, reload, result }
}
