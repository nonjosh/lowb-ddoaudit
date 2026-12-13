import { useCallback, useEffect, useRef, useState } from 'react'

import { createErrorPlanResult, solveTrPlan } from '@/domains/trPlanner/solveTrPlan'
import type {
  TrPlannerWorkerRequest,
  TrPlannerWorkerResponse,
} from '@/domains/trPlanner/trPlannerWorker'
import type { ClassId, TrPlanResult, TrPlannerConfig } from '@/domains/trPlanner/types'

interface UseTrPlanSolverOptions {
  debounceMs?: number
  throttleMs?: number
}

interface UseTrPlanSolverReturn {
  result: TrPlanResult | null
  isOptimizing: boolean
  triggerImmediate: (preferredSequence?: ClassId[]) => void
}

/**
 * Runs the TR Planner optimizer off the main thread in a Web Worker with
 * debouncing (250ms default) and throttling (400ms default) so inputs remain
 * 60fps responsive while editing numbers, dragging priorities, or adding feats.
 */
export function useTrPlanSolver(
  config: TrPlannerConfig,
  options?: UseTrPlanSolverOptions,
): UseTrPlanSolverReturn {
  const debounceMs = options?.debounceMs ?? 250
  const throttleMs = options?.throttleMs ?? 400

  const [solvedState, setSolvedState] = useState<{
    config: TrPlannerConfig | null
    result: TrPlanResult | null
  }>({ config: null, result: null })

  const workerRef = useRef<Worker | null>(null)
  const busyRef = useRef(false)
  const requestIdRef = useRef(0)
  const pendingConfigRef = useRef<TrPlannerConfig>(config)
  const lastDispatchRef = useRef(0)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const immediateNextRef = useRef(true)
  const preferredSeqRef = useRef<ClassId[] | undefined>(undefined)

  const handleWorkerFailure = useCallback((worker: Worker, message: string) => {
    if (workerRef.current !== worker) return
    worker.terminate()
    workerRef.current = null
    busyRef.current = false
    setSolvedState({
      config: pendingConfigRef.current,
      result: createErrorPlanResult(message),
    })
  }, [])

  const createWorker = useCallback(() => {
    if (typeof Worker === 'undefined') return null
    try {
      const worker = new Worker(
        new URL('../domains/trPlanner/trPlannerWorker.ts', import.meta.url),
        { type: 'module' },
      )
      worker.onmessage = (event: MessageEvent<TrPlannerWorkerResponse>) => {
        if (workerRef.current !== worker) return
        const { requestId, result: nextResult } = event.data
        if (requestId !== requestIdRef.current) return
        busyRef.current = false
        setSolvedState({ config: pendingConfigRef.current, result: nextResult })
      }
      worker.onerror = (err) => {
        handleWorkerFailure(worker, `Solver worker error: ${err.message || 'Unknown error'}`)
      }
      worker.onmessageerror = () => {
        handleWorkerFailure(worker, 'Solver worker returned an unreadable message.')
      }
      return worker
    } catch {
      return null
    }
  }, [handleWorkerFailure])

  const dispatchSolve = useCallback(
    (targetConfig: TrPlannerConfig, preferredSequence?: ClassId[]) => {
      const nextId = ++requestIdRef.current
      pendingConfigRef.current = targetConfig
      lastDispatchRef.current = Date.now()

      if (syncTimerRef.current) {
        clearTimeout(syncTimerRef.current)
        syncTimerRef.current = null
      }

      // If an older solve is still crunching in the worker, terminate & recreate so stale work never blocks
      if (busyRef.current && workerRef.current) {
        workerRef.current.terminate()
        workerRef.current = null
        busyRef.current = false
      }

      if (!workerRef.current) {
        workerRef.current = createWorker()
      }

      const worker = workerRef.current
      if (!worker) {
        syncTimerRef.current = setTimeout(() => {
          syncTimerRef.current = null
          if (nextId !== requestIdRef.current) return
          try {
            const computed = solveTrPlan(targetConfig, preferredSequence)
            setSolvedState({ config: targetConfig, result: computed })
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Unexpected solver error.'
            setSolvedState({
              config: targetConfig,
              result: createErrorPlanResult(`Solver error: ${msg}`),
            })
          }
        }, 0)
        return
      }

      busyRef.current = true
      const payload: TrPlannerWorkerRequest = {
        requestId: nextId,
        config: targetConfig,
        preferredSequence,
      }
      try {
        worker.postMessage(payload)
      } catch {
        busyRef.current = false
        try {
          const result = solveTrPlan(targetConfig, preferredSequence)
          setSolvedState({ config: targetConfig, result })
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Unexpected solver error.'
          setSolvedState({
            config: targetConfig,
            result: createErrorPlanResult(`Solver error: ${msg}`),
          })
        }
      }
    },
    [createWorker],
  )

  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }

    const now = Date.now()
    const sinceLast = now - lastDispatchRef.current
    const isImmediate = immediateNextRef.current
    const delay = isImmediate ? 0 : Math.max(debounceMs, throttleMs - sinceLast)

    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null
      const preferredSequence = preferredSeqRef.current
      immediateNextRef.current = false
      preferredSeqRef.current = undefined
      dispatchSolve(config, preferredSequence)
    }, delay)

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
        debounceTimerRef.current = null
      }
    }
  }, [config, debounceMs, dispatchSolve, throttleMs])

  useEffect(() => {
    return () => {
      requestIdRef.current += 1
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
      }
      if (syncTimerRef.current) {
        clearTimeout(syncTimerRef.current)
      }
      if (workerRef.current) {
        workerRef.current.terminate()
        workerRef.current = null
      }
    }
  }, [])

  const triggerImmediate = useCallback((preferredSequence?: ClassId[]) => {
    immediateNextRef.current = true
    preferredSeqRef.current = preferredSequence
  }, [])

  return {
    result: solvedState.result,
    isOptimizing: solvedState.config !== config,
    triggerImmediate,
  }
}
