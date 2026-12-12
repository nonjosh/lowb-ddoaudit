import { assignFeatsToSequence, diagnoseFeatInfeasibility } from './featSolver'
import { optimizeTrPlan } from './skillSolver'
import type { ClassId, TrPlanResult, TrPlannerConfig } from './types'

/**
 * Single entry point shared by the Web Worker and the synchronous fallback.
 */
export function solveTrPlan(
  config: TrPlannerConfig,
  preferredSequence?: ClassId[],
): TrPlanResult {
  let result = optimizeTrPlan(config, assignFeatsToSequence, {
    includeTradeoffs: Boolean(config.milestone),
    preferredSequence,
  })
  if (!result.feasible && config.requiredFeats.length > 0 && result.diagnostics.length === 0) {
    result = { ...result, diagnostics: diagnoseFeatInfeasibility(config) }
  } else if (!result.feasible && config.requiredFeats.length > 0) {
    const featDiag = diagnoseFeatInfeasibility(config)
    // Prefer specific feat diagnostics over the generic solver fallback message
    const hasGenericOnly =
      result.diagnostics.length === 1 &&
      result.diagnostics[0].startsWith('No valid 1–20 class order')
    if (hasGenericOnly) {
      result = { ...result, diagnostics: featDiag }
    }
  }
  return result
}

export function createErrorPlanResult(message: string): TrPlanResult {
  return {
    feasible: false,
    sequence: [],
    rows: [],
    summaries: [],
    totalPointsGranted: 0,
    totalEffectiveRanks: 0,
    totalSparePoints: 0,
    finalBab: 0,
    solverMode: 'exact',
    evaluatedCandidates: 0,
    elapsedMs: 0,
    diagnostics: [message],
  }
}
