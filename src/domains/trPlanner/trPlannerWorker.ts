import { createErrorPlanResult, solveTrPlan } from './solveTrPlan'
import type { ClassId, TrPlanResult, TrPlannerConfig } from './types'

export interface TrPlannerWorkerRequest {
  requestId: number
  config: TrPlannerConfig
  preferredSequence?: ClassId[]
}

export interface TrPlannerWorkerResponse {
  requestId: number
  result: TrPlanResult
}

self.onmessage = (event: MessageEvent<TrPlannerWorkerRequest>) => {
  const { requestId, config, preferredSequence } = event.data
  try {
    const result = solveTrPlan(config, preferredSequence)
    const response: TrPlannerWorkerResponse = { requestId, result }
    self.postMessage(response)
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unexpected solver error.'
    const response: TrPlannerWorkerResponse = {
      requestId,
      result: createErrorPlanResult(`Solver error: ${msg}`),
    }
    self.postMessage(response)
  }
}
