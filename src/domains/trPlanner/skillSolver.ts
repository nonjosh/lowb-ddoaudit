import {
  CLASS_MAP,
  RACE_MAP,
  SKILL_MAP,
  getAbilityModifier,
  getAbilityScoreAtLevel,
  getBabFromClassCounts,
  getMaxEffectiveRankForSplit,
  getMaxHalfRanksAtLevel,
  getSkillPointsAtLevel,
  isClassSkill,
  isTrapCapableClass,
  validateConfig,
} from './ddoData'
import { getFeatSlotsForSequence } from './featSolver'
import type {
  ClassId,
  FeatAssignmentResult,
  LevelAllocationRow,
  LevelSkillSpend,
  MilestoneTradeoffRow,
  RequiredFeatEntry,
  SkillAllocationResult,
  SkillFloor,
  SkillId,
  SkillSummaryRow,
  TrPlanResult,
  TrPlannerConfig,
} from './types'

export type FeatEvaluatorFn = (
  seq: ClassId[],
  config: TrPlannerConfig,
) => FeatAssignmentResult

const EXACT_ENUMERATION_LIMIT = 80_000
const TOP_CANDIDATE_EVAL_LIMIT = 260
const LOCAL_SEARCH_TIME_BUDGET_MS = 240

function compareScoreTuples(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length)
  for (let i = 0; i < len; i++) {
    if (a[i] !== b[i]) return a[i] - b[i]
  }
  return a.length - b.length
}

function getMilestoneLevel(seq: ClassId[], classId: ClassId, classLevel: number): number {
  let count = 0
  for (let i = 0; i < seq.length; i++) {
    if (seq[i] === classId) {
      count += 1
      if (count === classLevel) return i + 1
    }
  }
  return 99
}

/**
 * Exact integer skill point allocator for a fixed 20-level class sequence `seq`.
 * Uses same-gain BFS augmenting paths + 1-step class-to-cross-class downgrade swaps
 * so higher-priority skills never needlessly block lower-priority skills at cap boundaries.
 */
export function allocateSkillsForSequence(
  seq: ClassId[],
  config: TrPlannerConfig,
  skillFloors: SkillFloor[] = [],
  featAssignment?: FeatAssignmentResult,
): SkillAllocationResult {
  const skills = config.skillPriorities.map((p) => p.skillId)
  // Include any skill referenced by skillFloors that isn't already in skillPriorities
  const floorOnlySkills: SkillId[] = []
  for (const fl of skillFloors) {
    if (!skills.includes(fl.skillId) && !floorOnlySkills.includes(fl.skillId)) {
      floorOnlySkills.push(fl.skillId)
    }
  }
  const allSkills: SkillId[] = [...skills, ...floorOnlySkills]
  const numSkills = allSkills.length
  const skillIndexMap = new Map<SkillId, number>(allSkills.map((id, idx) => [id, idx]))

  const activeClassIds = Array.from(new Set(seq))
  const targetHalf: number[] = allSkills.map((skillId, idx) => {
    if (idx >= skills.length) return 0
    const item = config.skillPriorities[idx]
    const maxEff = getMaxEffectiveRankForSplit(skillId, activeClassIds)
    const desired = item.targetRank === 'max' ? maxEff : Math.min(item.targetRank, maxEff)
    return Math.max(0, desired) * 2
  })

  // Precompute per-level budgets, gains, caps, and floors
  const pts: number[] = new Array(20)
  const rem: number[] = new Array(20)
  const gain: number[][] = Array.from({ length: 20 }, () => new Array(numSkills).fill(0))
  const capHalf: number[][] = Array.from({ length: 20 }, () => new Array(numSkills).fill(0))
  const floorHalf: number[][] = Array.from({ length: 20 }, () => new Array(numSkills).fill(0))

  const takenSoFar = new Set<ClassId>()
  for (let lv = 0; lv < 20; lv++) {
    const clsId = seq[lv]
    takenSoFar.add(clsId)
    const p = getSkillPointsAtLevel(config, clsId, lv + 1)
    pts[lv] = p
    rem[lv] = p

    let hasTrap = false
    for (const c of takenSoFar) {
      if (isTrapCapableClass(c)) {
        hasTrap = true
        break
      }
    }

    for (let s = 0; s < numSkills; s++) {
      const skillId = allSkills[s]
      capHalf[lv][s] = getMaxHalfRanksAtLevel(skillId, takenSoFar, lv + 1)
      if (SKILL_MAP[skillId].trapClassOnly && !hasTrap) {
        gain[lv][s] = 0
      } else if (isClassSkill(clsId, skillId)) {
        gain[lv][s] = 2
      } else {
        gain[lv][s] = 1
      }
    }
  }

  for (const fl of skillFloors) {
    const sIdx = skillIndexMap.get(fl.skillId)
    if (sIdx === undefined) continue
    const startLv = Math.max(0, Math.min(19, fl.level - 1))
    for (let lv = startLv; lv < 20; lv++) {
      if (fl.minHalfRanks > floorHalf[lv][sIdx]) {
        floorHalf[lv][sIdx] = fl.minHalfRanks
      }
    }
    if (fl.minHalfRanks > targetHalf[sIdx]) {
      targetHalf[sIdx] = fl.minHalfRanks
    }
  }

  // Allocation state
  const x: number[][] = Array.from({ length: 20 }, () => new Array(numSkills).fill(0))
  const cumHalf: number[][] = Array.from({ length: 20 }, () => new Array(numSkills).fill(0))

  const applyDelta = (lv: number, s: number, deltaPts: number) => {
    const dg = gain[lv][s] * deltaPts
    x[lv][s] += deltaPts
    rem[lv] -= deltaPts
    for (let t = lv; t < 20; t++) {
      cumHalf[t][s] += dg
    }
  }

  const canAddAt = (s: number, lv: number): boolean => {
    const g = gain[lv][s]
    if (g === 0) return false
    for (let t = lv; t < 20; t++) {
      if (cumHalf[t][s] + g > capHalf[t][s]) return false
    }
    return true
  }

  const canRemoveAt = (s: number, lv: number): boolean => {
    if (x[lv][s] <= 0) return false
    const g = gain[lv][s]
    for (let t = lv; t < 20; t++) {
      if (cumHalf[t][s] - g < floorHalf[t][s]) return false
    }
    return true
  }

  const canMoveSameGain = (s: number, fromLv: number, toLv: number): boolean => {
    if (fromLv === toLv) return false
    if (x[fromLv][s] <= 0) return false
    const g = gain[fromLv][s]
    if (g === 0 || gain[toLv][s] !== g) return false
    if (toLv < fromLv) {
      for (let t = toLv; t < fromLv; t++) {
        if (cumHalf[t][s] + g > capHalf[t][s]) return false
      }
      return true
    }
    // toLv > fromLv
    for (let t = fromLv; t < toLv; t++) {
      if (cumHalf[t][s] - g < floorHalf[t][s]) return false
    }
    return true
  }

  /**
   * Attempts to free 1 skill point at `targetLv` by finding a shortest same-gain
   * augmenting path of skill-point shifts to some level with `rem[v] > 0`.
   */
  const freePointAt = (targetLv: number, maxSkillIdx: number, forbiddenLv = -1): boolean => {
    if (rem[targetLv] > 0) return true
    const visited = new Uint8Array(20)
    const parentLv = new Int8Array(20).fill(-1)
    const parentSkill = new Int8Array(20).fill(-1)
    const queue: number[] = [targetLv]
    visited[targetLv] = 1
    if (forbiddenLv >= 0 && forbiddenLv !== targetLv) {
      visited[forbiddenLv] = 1
    }

    let foundLv = -1
    let head = 0
    while (head < queue.length) {
      const u = queue[head++]
      for (let s = 0; s <= maxSkillIdx; s++) {
        if (x[u][s] <= 0) continue
        for (let v = 0; v < 20; v++) {
          if (visited[v]) continue
          if (!canMoveSameGain(s, u, v)) continue
          visited[v] = 1
          parentLv[v] = u
          parentSkill[v] = s
          if (rem[v] > 0) {
            foundLv = v
            break
          }
          queue.push(v)
        }
        if (foundLv !== -1) break
      }
      if (foundLv !== -1) break
    }

    if (foundLv === -1) return false

    // Apply moves along the path from targetLv -> ... -> foundLv
    let cur = foundLv
    while (cur !== targetLv) {
      const prev = parentLv[cur]
      const s = parentSkill[cur]
      applyDelta(prev, s, -1)
      applyDelta(cur, s, 1)
      cur = prev
    }
    return true
  }

  /**
   * Computes a preference score for spending a cross-class point at `lv` for skill `s`:
   * strongly prefer levels whose class is NOT a class skill for any remaining lower-priority skill.
   */
  const crossClassLevelOrder = (s: number, maxLv = 19): number[] => {
    const levels: number[] = []
    for (let lv = 0; lv <= maxLv; lv++) {
      if (gain[lv][s] === 1) levels.push(lv)
    }
    const futureClassNeed = new Int32Array(20)
    for (let lv = 0; lv < 20; lv++) {
      let need = 0
      for (let q = s + 1; q < numSkills; q++) {
        if (gain[lv][q] === 2 && targetHalf[q] > 0) need += 1
      }
      futureClassNeed[lv] = need
    }
    levels.sort((a, b) => {
      if (futureClassNeed[a] !== futureClassNeed[b]) return futureClassNeed[a] - futureClassNeed[b]
      return a - b
    })
    return levels
  }

  const addSinglePoint = (
    s: number,
    desiredGain: 1 | 2,
    maxSkillIdx: number,
    maxLv = 19,
    forbiddenLv = -1,
  ): number => {
    const order: number[] =
      desiredGain === 2
        ? Array.from({ length: maxLv + 1 }, (_, i) => maxLv - i).filter((lv) => gain[lv][s] === 2)
        : crossClassLevelOrder(s, maxLv)

    // Pass 1: direct free point
    for (const lv of order) {
      if (lv === forbiddenLv) continue
      if (rem[lv] > 0 && canAddAt(s, lv)) {
        applyDelta(lv, s, 1)
        return lv
      }
    }
    // Pass 2: same-gain augmenting path
    for (const lv of order) {
      if (lv === forbiddenLv) continue
      if (canAddAt(s, lv) && freePointAt(lv, maxSkillIdx, forbiddenLv)) {
        applyDelta(lv, s, 1)
        return lv
      }
    }
    return -1
  }

  /**
   * Chained same-gain BFS + 1-step class-to-cross-class downgrade swap:
   * Collects all levels `u` reachable from `targetLv` via same-gain shifts of already-placed skills.
   * If any `u` has an earlier skill `q < s` with an in-class point (`gain === 2`) that can be replaced
   * by 2 cross-class points of `q` elsewhere, we downgrade `q` at `u` and replay the BFS path to free `targetLv`.
   */
  const addSinglePointViaDowngrade = (
    s: number,
    desiredGain: 1 | 2,
    maxSkillIdx: number,
    maxLv = 19,
  ): number => {
    const candidateLevels: number[] = []
    for (let lv = maxLv; lv >= 0; lv--) {
      if (gain[lv][s] === desiredGain && canAddAt(s, lv)) {
        candidateLevels.push(lv)
      }
    }

    for (const targetLv of candidateLevels) {
      // Run same-gain BFS from targetLv to find all reachable levels
      const visited = new Uint8Array(20)
      const parentLv = new Int8Array(20).fill(-1)
      const parentSkill = new Int8Array(20).fill(-1)
      const queue: number[] = [targetLv]
      visited[targetLv] = 1
      let head = 0
      while (head < queue.length) {
        const u = queue[head++]
        for (let k = 0; k <= maxSkillIdx; k++) {
          if (x[u][k] <= 0) continue
          for (let v = 0; v < 20; v++) {
            if (visited[v]) continue
            if (!canMoveSameGain(k, u, v)) continue
            visited[v] = 1
            parentLv[v] = u
            parentSkill[v] = k
            queue.push(v)
          }
        }
      }

      // Try downgrading an earlier skill q at any reachable level u (only if total remaining pts >= 1)
      let totalRem = 0
      for (let t = 0; t < 20; t++) totalRem += rem[t]
      if (totalRem < 1) continue

      for (const u of queue) {
        for (let q = 0; q < s; q++) {
          if (x[u][q] <= 0 || gain[u][q] !== 2) continue
          if (!canRemoveAt(q, u)) continue

          const savedX = x.map((row) => row.slice())
          const savedRem = rem.slice()
          const savedCum = cumHalf.map((row) => row.slice())

          applyDelta(u, q, -1)
          const c1 = addSinglePoint(q, 1, maxSkillIdx, 19, u)
          const c2 = c1 !== -1 ? addSinglePoint(q, 1, maxSkillIdx, 19, u) : -1

          if (c1 !== -1 && c2 !== -1 && rem[u] > 0) {
            // Replay BFS path from u back to targetLv to free targetLv
            let pathOk = true
            let cur = u
            while (cur !== targetLv) {
              const prev = parentLv[cur]
              const sk = parentSkill[cur]
              if (!canMoveSameGain(sk, prev, cur)) {
                pathOk = false
                break
              }
              applyDelta(prev, sk, -1)
              applyDelta(cur, sk, 1)
              cur = prev
            }
            if (pathOk && rem[targetLv] > 0 && canAddAt(s, targetLv)) {
              applyDelta(targetLv, s, 1)
              return targetLv
            }
          }

          // Rollback
          for (let t = 0; t < 20; t++) {
            for (let k = 0; k < numSkills; k++) {
              x[t][k] = savedX[t][k]
              cumHalf[t][k] = savedCum[t][k]
            }
            rem[t] = savedRem[t]
          }
        }
      }
    }
    return -1
  }

  // Step 0: Satisfy any intermediate skill floors (from feat prerequisites) first
  const sortedFloors = [...skillFloors].sort((a, b) => a.level - b.level)
  for (const fl of sortedFloors) {
    const s = skillIndexMap.get(fl.skillId)
    if (s === undefined) continue
    const maxLv = Math.max(0, Math.min(19, fl.level - 1))
    while (cumHalf[maxLv][s] < fl.minHalfRanks) {
      const lv2 = addSinglePoint(s, 2, numSkills - 1, maxLv)
      if (lv2 !== -1) continue
      const lv1 = addSinglePoint(s, 1, numSkills - 1, maxLv)
      if (lv1 !== -1) continue
      break
    }
  }

  let floorsMet = true
  for (const fl of sortedFloors) {
    const s = skillIndexMap.get(fl.skillId)
    if (s === undefined) continue
    const maxLv = Math.max(0, Math.min(19, fl.level - 1))
    if (cumHalf[maxLv][s] < fl.minHalfRanks) {
      floorsMet = false
      break
    }
  }

  // Step 1: Allocate skills in strict priority order
  // Allow moving already-placed Step 0 points on any skill (0..numSkills-1) while respecting floorHalf
  const movableUpper = sortedFloors.length > 0 ? numSkills - 1 : -1
  for (let s = 0; s < skills.length; s++) {
    const goal = targetHalf[s]
    if (goal <= 0) continue
    const maxMovable = Math.max(s, movableUpper)

    // Pass 1: In-class (1 pt = 2 half-ranks)
    while (cumHalf[19][s] + 2 <= goal) {
      const lv = addSinglePoint(s, 2, maxMovable)
      if (lv === -1) break
    }

    // Pass 2: Cross-class (2 pts = 2 half-ranks, or 1 pt if currently odd half-rank)
    while (cumHalf[19][s] < goal) {
      const needed = goal - cumHalf[19][s]
      if (needed === 1) {
        const lv = addSinglePoint(s, 1, maxMovable)
        if (lv === -1) break
        continue
      }

      // Need at least 2 half-ranks (+1 full rank)
      // Try in-class via downgrade first
      const lvIn = addSinglePointViaDowngrade(s, 2, maxMovable)
      if (lvIn !== -1) continue

      // Try 2 cross-class points (with rollback if only 1 fits)
      const savedX = x.map((row) => row.slice())
      const savedRem = rem.slice()
      const savedCum = cumHalf.map((row) => row.slice())

      let p1 = addSinglePoint(s, 1, maxMovable)
      if (p1 === -1) p1 = addSinglePointViaDowngrade(s, 1, maxMovable)
      let p2 = -1
      if (p1 !== -1) {
        p2 = addSinglePoint(s, 1, maxMovable)
        if (p2 === -1) p2 = addSinglePointViaDowngrade(s, 1, maxMovable)
      }

      if (p1 !== -1 && p2 !== -1) {
        continue
      }

      // Rollback partial half-rank
      for (let t = 0; t < 20; t++) {
        for (let k = 0; k < numSkills; k++) {
          x[t][k] = savedX[t][k]
          cumHalf[t][k] = savedCum[t][k]
        }
        rem[t] = savedRem[t]
      }
      break
    }
  }

  // Build output rows and summaries
  const rows: LevelAllocationRow[] = []
  const classCounts: Partial<Record<ClassId, number>> = {}
  const seenClasses = new Set<ClassId>()
  let totalPointsGranted = 0
  let totalSparePoints = 0

  for (let lv = 0; lv < 20; lv++) {
    const clsId = seq[lv]
    const nextClassLv = (classCounts[clsId] ?? 0) + 1
    classCounts[clsId] = nextClassLv
    seenClasses.add(clsId)

    const effectiveInt = getAbilityScoreAtLevel(config, 'int', lv + 1)
    const intMod = getAbilityModifier(effectiveInt)
    const bab = getBabFromClassCounts(classCounts)
    totalPointsGranted += pts[lv]
    totalSparePoints += rem[lv]

    const skillSpends = {} as Record<SkillId, LevelSkillSpend>
    for (let s = 0; s < numSkills; s++) {
      const skillId = allSkills[s]
      skillSpends[skillId] = {
        pointsSpent: x[lv][s],
        ranksGainedHalf: x[lv][s] * gain[lv][s],
        cumulativeHalf: cumHalf[lv][s],
        capHalf: capHalf[lv][s],
        isClassSkillNow: gain[lv][s] === 2,
        isEverClassSkill: capHalf[lv][s] === 2 * (lv + 4),
      }
    }

    const levelFeats = featAssignment
      ? featAssignment.assignments.filter((f) => f.level === lv + 1)
      : []
    const levelSlots = featAssignment
      ? featAssignment.slots.filter((sl) => sl.level === lv + 1)
      : []

    rows.push({
      level: lv + 1,
      classId: clsId,
      classLevel: nextClassLv,
      bab,
      effectiveInt,
      intMod,
      skillPointsGranted: pts[lv],
      skillSpends,
      sparePoints: rem[lv],
      feats: levelFeats,
      availableFeatSlots: levelSlots,
    })
  }

  const summaries: SkillSummaryRow[] = skills.map((skillId, s) => {
    const maxPossibleRank = getMaxEffectiveRankForSplit(skillId, activeClassIds)
    const item = config.skillPriorities[s]
    const targetRank = item.targetRank === 'max' ? maxPossibleRank : Math.min(item.targetRank, maxPossibleRank)
    let spent = 0
    for (let lv = 0; lv < 20; lv++) spent += x[lv][s]
    const achievedHalf = cumHalf[19][s]
    return {
      skillId,
      targetRank,
      maxPossibleRank,
      achievedHalf,
      achievedEffective: Math.floor(achievedHalf / 2),
      pointsSpent: spent,
      isEverClassSkill: capHalf[19][s] === 46,
    }
  })

  const totalEffectiveRanks = summaries.reduce((sum, r) => sum + r.achievedEffective, 0)
  const scoreTuple = summaries.map((r) => r.achievedEffective)

  return {
    rows,
    summaries,
    totalPointsGranted,
    totalEffectiveRanks,
    totalSparePoints,
    scoreTuple,
    floorsMet,
  }
}

/**
 * Fast O(20) heuristic score for ranking candidate class sequences before running
 * the exact augmenting-path allocator on the top candidates.
 */
function fastHeuristicScore(seq: ClassId[], config: TrPlannerConfig): number {
  let totalPts = 0
  const classPtsByClass = new Map<ClassId, number>()
  const lastClassLevel = new Map<ClassId, number>()

  for (let lv = 0; lv < 20; lv++) {
    const cls = seq[lv]
    const p = getSkillPointsAtLevel(config, cls, lv + 1)
    totalPts += p
    classPtsByClass.set(cls, (classPtsByClass.get(cls) ?? 0) + p)
    lastClassLevel.set(cls, lv + 1)
  }

  // Reward total points strongly, then in-class points for high-priority skills,
  // and penalize late-level suffix bottlenecks for primary class skills.
  let score = totalPts * 1000
  const numSkills = config.skillPriorities.length

  for (let i = 0; i < numSkills; i++) {
    const item = config.skillPriorities[i]
    const weight = Math.max(1, numSkills - i)
    let inClassPts = 0
    let maxCapFromLastClass = 0
    for (const [cls, ptsForCls] of classPtsByClass) {
      if (isClassSkill(cls, item.skillId)) {
        inClassPts += ptsForCls
        const lastLv = lastClassLevel.get(cls) ?? 0
        if (lastLv + 3 > maxCapFromLastClass) {
          maxCapFromLastClass = lastLv + 3
        }
      }
    }
    if (inClassPts > 0) {
      const target = item.targetRank === 'max' ? 23 : item.targetRank
      const effectiveInClass = Math.min(target, inClassPts, maxCapFromLastClass)
      score += effectiveInClass * weight * 15
    }
  }

  // Suffix catch-up check on levels 16..20: count how many maxed class skills each class owns
  for (const [cls] of classPtsByClass) {
    let maxedSkillsForCls = 0
    for (const item of config.skillPriorities) {
      if (isClassSkill(cls, item.skillId)) {
        const target = item.targetRank === 'max' ? 23 : item.targetRank
        if (target >= 20) maxedSkillsForCls += 1
      }
    }
    if (maxedSkillsForCls >= 2) {
      let latePts = 0
      for (let lv = 15; lv < 20; lv++) {
        if (seq[lv] === cls) latePts += getSkillPointsAtLevel(config, cls, lv + 1)
      }
      const lateNeed = maxedSkillsForCls * 5
      if (latePts < lateNeed) {
        score -= (lateNeed - latePts) * 45
      }
      if (seq[19] === cls) score += maxedSkillsForCls * 25
    }
  }

  // Spacing bonus: reward spreading minority classes apart so caps don't bottleneck
  const positionsByClass = new Map<ClassId, number[]>()
  for (let lv = 0; lv < 20; lv++) {
    const arr = positionsByClass.get(seq[lv])
    if (arr) arr.push(lv)
    else positionsByClass.set(seq[lv], [lv])
  }
  for (const [, pos] of positionsByClass) {
    if (pos.length >= 2 && pos.length <= 8) {
      let minGap = 20
      for (let i = 1; i < pos.length; i++) {
        const g = pos[i] - pos[i - 1]
        if (g < minGap) minGap = g
      }
      score += minGap * 8
    }
  }

  return score
}

function getBandSignature(seq: ClassId[], activeClassIds: ClassId[]): string {
  const idxMap = new Map<ClassId, number>(activeClassIds.map((c, i) => [c, i]))
  const n = activeClassIds.length
  const b1 = new Int8Array(n) // L2..L7
  const b2 = new Int8Array(n) // L8..L15
  const b3 = new Int8Array(n) // L16..L17
  const b4 = new Int8Array(n) // L18..L19
  for (let lv = 1; lv <= 6; lv++) b1[idxMap.get(seq[lv])!] += 1
  for (let lv = 7; lv <= 14; lv++) b2[idxMap.get(seq[lv])!] += 1
  for (let lv = 15; lv <= 16; lv++) b3[idxMap.get(seq[lv])!] += 1
  for (let lv = 17; lv <= 18; lv++) b4[idxMap.get(seq[lv])!] += 1
  return `${seq[0]}|${b1.join(',')}|${b2.join(',')}|${b3.join(',')}|${b4.join(',')}|${seq[19]}`
}

function multinomialCount(counts: number[]): number {
  let total = counts.reduce((a, b) => a + b, 0)
  let result = 1
  for (const c of counts) {
    for (let i = 1; i <= c; i++) {
      result = (result * total) / i
      total -= 1
      if (result > 1e12) return 1e12
    }
  }
  return Math.round(result)
}

function buildEffectivePins(config: TrPlannerConfig): Partial<Record<number, ClassId>> {
  const pins: Partial<Record<number, ClassId>> = { ...config.pinnedLevels }
  const race = RACE_MAP[config.raceId]
  if (race.forcedLevel1ClassId) {
    pins[1] = race.forcedLevel1ClassId
  }
  return pins
}

/**
 * Generates feasible class sequences via pruned DFS when the search space is manageable.
 */
function enumerateFeasibleSequences(
  config: TrPlannerConfig,
  pins: Partial<Record<number, ClassId>>,
  maxNodes: number,
): { sequences: ClassId[][]; truncated: boolean } {
  const activeSplit = config.classSplit.filter((e) => e.levels > 0)
  const classIds = activeSplit.map((e) => e.classId)
  const remaining = activeSplit.map((e) => e.levels)

  // Subtract pinned levels from remaining counts? No, check pins during DFS
  const milestone = config.milestone
  const milestoneIdx = milestone ? classIds.indexOf(milestone.classId) : -1
  const milestoneTarget = milestone ? milestone.classLevel : 0
  const milestoneMaxLv = milestone?.maxCharacterLevel

  const sequences: ClassId[][] = []
  const current: ClassId[] = new Array(20)
  const taken = new Int32Array(classIds.length)
  let truncated = false

  const dfs = (lv: number) => {
    if (truncated) return
    if (lv === 20) {
      sequences.push(current.slice())
      if (sequences.length >= maxNodes) {
        truncated = true
      }
      return
    }

    const charLv = lv + 1
    const pinned = pins[charLv]

    // Milestone pruning: can we still reach milestoneTarget by milestoneMaxLv?
    if (milestoneIdx !== -1 && milestoneMaxLv !== undefined && taken[milestoneIdx] < milestoneTarget) {
      if (charLv > milestoneMaxLv) return
      const needed = milestoneTarget - taken[milestoneIdx]
      const slotsLeftUntilMax = milestoneMaxLv - lv
      if (needed > slotsLeftUntilMax) return
    }

    for (let i = 0; i < classIds.length; i++) {
      if (remaining[i] <= 0) continue
      const clsId = classIds[i]
      if (pinned && pinned !== clsId) continue

      current[lv] = clsId
      remaining[i] -= 1
      taken[i] += 1
      dfs(lv + 1)
      taken[i] -= 1
      remaining[i] += 1
      if (truncated) return
    }
  }

  dfs(0)
  return { sequences, truncated }
}

/**
 * Builds diverse seed sequences for Beam + 2-Opt Swap search on huge 3-way splits.
 */
function buildSeedSequences(
  config: TrPlannerConfig,
  pins: Partial<Record<number, ClassId>>,
): ClassId[][] {
  const activeSplit = config.classSplit.filter((e) => e.levels > 0)
  const seeds: ClassId[][] = []

  const buildWithOrder = (order: ClassId[]): ClassId[] | null => {
    const rem = new Map<ClassId, number>(activeSplit.map((e) => [e.classId, e.levels]))
    const seq: Array<ClassId | null> = new Array(20).fill(null)

    for (let lv = 1; lv <= 20; lv++) {
      const p = pins[lv]
      if (p) {
        const left = rem.get(p) ?? 0
        if (left <= 0) return null
        seq[lv - 1] = p
        rem.set(p, left - 1)
      }
    }

    // Fill remaining slots in given class order
    let orderIdx = 0
    for (let lv = 0; lv < 20; lv++) {
      if (seq[lv] !== null) continue
      while (orderIdx < order.length && (rem.get(order[orderIdx]) ?? 0) <= 0) {
        orderIdx += 1
      }
      if (orderIdx >= order.length) return null
      const cls = order[orderIdx]
      seq[lv] = cls
      rem.set(cls, (rem.get(cls) ?? 0) - 1)
    }

    return seq as ClassId[]
  }

  // Order 1: highest baseSkillPoints first
  const bySkillPtsDesc = [...activeSplit]
    .sort((a, b) => CLASS_MAP[b.classId].baseSkillPoints - CLASS_MAP[a.classId].baseSkillPoints)
    .map((e) => e.classId)
  const s1 = buildWithOrder(bySkillPtsDesc)
  if (s1) seeds.push(s1)

  // Order 2: highest BAB first
  const byBabDesc = [...activeSplit]
    .sort((a, b) => CLASS_MAP[b.classId].babRate - CLASS_MAP[a.classId].babRate)
    .map((e) => e.classId)
  const s2 = buildWithOrder(byBabDesc)
  if (s2) seeds.push(s2)

  // Order 3: reverse (put primary class late for catch-up)
  const s3 = buildWithOrder([...bySkillPtsDesc].reverse())
  if (s3) seeds.push(s3)

  // Order 4: interleaved (primary at L1 and L18-20, secondary spaced across mid/late)
  const primary = bySkillPtsDesc[0]
  if (primary) {
    const interleaved = buildWithOrder(bySkillPtsDesc)
    if (interleaved) {
      // Spread non-primary classes evenly across levels 2..19
      const rem = new Map<ClassId, number>(activeSplit.map((e) => [e.classId, e.levels]))
      const seq: Array<ClassId | null> = new Array(20).fill(null)
      for (let lv = 1; lv <= 20; lv++) {
        if (pins[lv]) {
          seq[lv - 1] = pins[lv]!
          rem.set(pins[lv]!, (rem.get(pins[lv]!) ?? 0) - 1)
        }
      }
      if (seq[0] === null && (rem.get(primary) ?? 0) > 0) {
        seq[0] = primary
        rem.set(primary, (rem.get(primary) ?? 0) - 1)
      }
      if (seq[19] === null && (rem.get(primary) ?? 0) > 0) {
        seq[19] = primary
        rem.set(primary, (rem.get(primary) ?? 0) - 1)
      }
      const others: ClassId[] = []
      for (const cls of bySkillPtsDesc.slice(1)) {
        const cnt = rem.get(cls) ?? 0
        for (let k = 0; k < cnt; k++) others.push(cls)
      }
      const openSlots: number[] = []
      for (let lv = 0; lv < 20; lv++) {
        if (seq[lv] === null) openSlots.push(lv)
      }
      if (others.length > 0 && openSlots.length >= others.length) {
        const step = openSlots.length / (others.length + 1)
        for (let k = 0; k < others.length; k++) {
          const idx = Math.min(openSlots.length - 1, Math.round((k + 1) * step))
          const lv = openSlots[idx]
          if (seq[lv] === null) {
            seq[lv] = others[k]
            rem.set(others[k], (rem.get(others[k]) ?? 0) - 1)
          }
        }
      }
      for (let lv = 0; lv < 20; lv++) {
        if (seq[lv] !== null) continue
        for (const cls of bySkillPtsDesc) {
          if ((rem.get(cls) ?? 0) > 0) {
            seq[lv] = cls
            rem.set(cls, (rem.get(cls) ?? 0) - 1)
            break
          }
        }
      }
      if (seq.every((c) => c !== null)) {
        seeds.push(seq as ClassId[])
      }
    }
  }

  // Generate all class-order permutations (at most 3! = 6 for up to 3 classes) so
  // combined milestone + class-level feat constraints always have a feasible seed.
  const activeIds = activeSplit.map((e) => e.classId)
  const seenSeedKeys = new Set<string>(seeds.map((s) => s.join(',')))
  const addPermSeeds = (prefix: ClassId[], rest: ClassId[]) => {
    if (rest.length === 0) {
      const cand = buildWithOrder(prefix)
      if (cand) {
        const key = cand.join(',')
        if (!seenSeedKeys.has(key)) {
          seenSeedKeys.add(key)
          seeds.push(cand)
        }
      }
      return
    }
    for (let i = 0; i < rest.length; i++) {
      addPermSeeds([...prefix, rest[i]], [...rest.slice(0, i), ...rest.slice(i + 1)])
    }
  }
  addPermSeeds([], activeIds)

  return seeds
}

interface EvaluatedCandidate {
  seq: ClassId[]
  alloc: SkillAllocationResult
  featAssignment?: FeatAssignmentResult
  milestoneLv: number
}

function isBetterCandidate(
  a: EvaluatedCandidate,
  b: EvaluatedCandidate | null,
  hasMilestone: boolean,
): boolean {
  if (!b) return true
  const cmp = compareScoreTuples(a.alloc.scoreTuple, b.alloc.scoreTuple)
  if (cmp !== 0) return cmp > 0
  if (a.alloc.totalEffectiveRanks !== b.alloc.totalEffectiveRanks) {
    return a.alloc.totalEffectiveRanks > b.alloc.totalEffectiveRanks
  }
  if (hasMilestone && a.milestoneLv !== b.milestoneLv) {
    return a.milestoneLv < b.milestoneLv
  }
  if (a.alloc.totalSparePoints !== b.alloc.totalSparePoints) {
    return a.alloc.totalSparePoints < b.alloc.totalSparePoints
  }
  const timingA = a.featAssignment?.timingScore
  const timingB = b.featAssignment?.timingScore
  if (timingA !== undefined && timingB !== undefined && timingA !== timingB) {
    return timingA < timingB
  }
  return false
}

/**
 * Optimizes the 1-20 class leveling sequence and exact skill point allocation
 * (and optional feat assignment when `featEvaluator` is provided).
 */
export function optimizeTrPlan(
  config: TrPlannerConfig,
  featEvaluator?: FeatEvaluatorFn,
  options?: { includeTradeoffs?: boolean; preferredSequence?: ClassId[] },
): TrPlanResult {
  const startTime = performance.now()
  const validation = validateConfig(config)

  if (validation.errors.length > 0) {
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
      elapsedMs: Math.round(performance.now() - startTime),
      diagnostics: validation.errors,
    }
  }

  const pins = buildEffectivePins(config)
  const activeSplit = config.classSplit.filter((e) => e.levels > 0)
  const rawPerms = multinomialCount(activeSplit.map((e) => e.levels))
  const hasFeats = Boolean(featEvaluator && config.requiredFeats.length > 0)
  const hasMilestone = Boolean(config.milestone)

  const evaluateSeq = (seq: ClassId[]): EvaluatedCandidate | null => {
    const milestoneLv = config.milestone
      ? getMilestoneLevel(seq, config.milestone.classId, config.milestone.classLevel)
      : 99
    if (config.milestone?.maxCharacterLevel !== undefined && milestoneLv > config.milestone.maxCharacterLevel) {
      return null
    }
    let featResult: FeatAssignmentResult | undefined
    let skillFloors: SkillFloor[] = []
    if (hasFeats && featEvaluator) {
      featResult = featEvaluator(seq, config)
      if (!featResult.feasible) return null
      skillFloors = featResult.requiredSkillFloors
    }
    const alloc = allocateSkillsForSequence(seq, config, skillFloors, featResult)
    if (alloc.floorsMet === false) return null
    return { seq, alloc, featAssignment: featResult, milestoneLv }
  }

  let best: EvaluatedCandidate | null = null
  let evaluatedCandidates = 0
  let solverMode: 'exact' | 'beam+swap' = 'exact'

  // If preferredSequence (e.g. from a user's manual class swap) satisfies split, pins, milestone & feats,
  // honor it directly so the other 18 levels stay completely steady.
  let honorPreferred = false
  if (options?.preferredSequence && options.preferredSequence.length === 20) {
    const pref = options.preferredSequence
    const prefCounts = new Map<ClassId, number>()
    for (const c of pref) prefCounts.set(c, (prefCounts.get(c) ?? 0) + 1)
    const splitMatches =
      activeSplit.every((e) => (prefCounts.get(e.classId) ?? 0) === e.levels) &&
      prefCounts.size === activeSplit.length
    const pinsMatch = Object.entries(pins).every(
      ([lv, cls]) => !cls || pref[Number(lv) - 1] === cls,
    )
    const milestoneOk =
      config.milestone?.maxCharacterLevel === undefined ||
      getMilestoneLevel(pref, config.milestone.classId, config.milestone.classLevel) <=
        config.milestone.maxCharacterLevel
    if (splitMatches && pinsMatch && milestoneOk) {
      evaluatedCandidates += 1
      const prefCand = evaluateSeq(pref)
      if (prefCand) {
        best = prefCand
        honorPreferred = true
      }
    }
  }

  if (!honorPreferred && rawPerms <= EXACT_ENUMERATION_LIMIT) {
    const { sequences, truncated } = enumerateFeasibleSequences(config, pins, EXACT_ENUMERATION_LIMIT)
    if (!truncated) {
      // Band-stratified candidate selection: keep top representatives from EVERY INT/suffix band signature
      const activeClassIds = activeSplit.map((e) => e.classId)
      const byBand = new Map<string, Array<{ seq: ClassId[]; h: number; mLv: number }>>()

      for (const seq of sequences) {
        const sig = getBandSignature(seq, activeClassIds)
        const entry = {
          seq,
          h: fastHeuristicScore(seq, config),
          mLv: config.milestone
            ? getMilestoneLevel(seq, config.milestone.classId, config.milestone.classLevel)
            : 99,
        }
        const list = byBand.get(sig)
        if (!list) {
          byBand.set(sig, [entry])
        } else {
          list.push(entry)
        }
      }

      const stratified: Array<{ seq: ClassId[]; h: number; mLv: number }> = []
      const perBandLimit = hasFeats ? 3 : 2
      for (const list of byBand.values()) {
        list.sort((a, b) => {
          if (b.h !== a.h) return b.h - a.h
          return a.mLv - b.mLv
        })
        for (let i = 0; i < Math.min(perBandLimit, list.length); i++) {
          stratified.push(list[i])
        }
      }

      stratified.sort((a, b) => {
        if (b.h !== a.h) return b.h - a.h
        return a.mLv - b.mLv
      })

      const evalLimit = hasFeats ? Math.min(stratified.length, 400) : Math.min(stratified.length, 120)
      let featFeasibleCount = 0
      for (let i = 0; i < stratified.length && evaluatedCandidates < evalLimit; i++) {
        if (hasFeats && featFeasibleCount >= TOP_CANDIDATE_EVAL_LIMIT) break
        evaluatedCandidates += 1
        const cand = evaluateSeq(stratified[i].seq)
        if (!cand) continue
        featFeasibleCount += 1
        if (isBetterCandidate(cand, best, hasMilestone)) {
          best = cand
        }
      }
    } else {
      solverMode = 'beam+swap'
    }
  } else {
    solverMode = 'beam+swap'
  }

  // Multi-start 2-opt swap polish (runs for huge splits AND polishes exact candidates)
  if (!honorPreferred) {
  const seeds = buildSeedSequences(config, pins)
  if (best) {
    seeds.unshift(best.seq)
  }

  const deadline = startTime + (solverMode === 'beam+swap' ? LOCAL_SEARCH_TIME_BUDGET_MS : 120)
  for (const seed of seeds) {
    if (performance.now() >= deadline) break
    if (config.milestone?.maxCharacterLevel !== undefined) {
      const mLv = getMilestoneLevel(seed, config.milestone.classId, config.milestone.classLevel)
      if (mLv > config.milestone.maxCharacterLevel) continue
    }
    evaluatedCandidates += 1
    let current = evaluateSeq(seed)
    if (!current) continue
    if (isBetterCandidate(current, best, hasMilestone)) {
      best = current
    }

    let improved = true
    while (improved && performance.now() < deadline) {
      improved = false
      const baseSeq = current.seq
      for (let i = 0; i < 20 && performance.now() < deadline; i++) {
        if (pins[i + 1]) continue
        for (let j = i + 1; j < 20 && performance.now() < deadline; j++) {
          if (pins[j + 1]) continue
          if (baseSeq[i] === baseSeq[j]) continue
          const swapped = baseSeq.slice()
          swapped[i] = baseSeq[j]
          swapped[j] = baseSeq[i]
          if (config.milestone?.maxCharacterLevel !== undefined) {
            const mLv = getMilestoneLevel(swapped, config.milestone.classId, config.milestone.classLevel)
            if (mLv > config.milestone.maxCharacterLevel) continue
          }
          evaluatedCandidates += 1
          const cand = evaluateSeq(swapped)
          if (cand && isBetterCandidate(cand, current, hasMilestone)) {
            current = cand
            if (isBetterCandidate(current, best, hasMilestone)) {
              best = current
            }
            improved = true
            break
          }
        }
        if (improved) break
      }
    }
  }
  }

  if (!best) {
    return {
      feasible: false,
      sequence: [],
      rows: [],
      summaries: [],
      totalPointsGranted: 0,
      totalEffectiveRanks: 0,
      totalSparePoints: 0,
      finalBab: 0,
      solverMode,
      evaluatedCandidates,
      elapsedMs: Math.round(performance.now() - startTime),
      diagnostics: [
        hasFeats
          ? 'No valid 1–20 class order satisfies all pinned levels, milestones, and required feat prerequisites.'
          : 'No valid 1–20 class order satisfies all pinned levels and milestone constraints.',
      ],
    }
  }

  const finalCounts: Partial<Record<ClassId, number>> = {}
  for (const c of best.seq) {
    finalCounts[c] = (finalCounts[c] ?? 0) + 1
  }

  const result: TrPlanResult = {
    feasible: true,
    sequence: best.seq,
    rows: best.alloc.rows,
    summaries: best.alloc.summaries,
    totalPointsGranted: best.alloc.totalPointsGranted,
    totalEffectiveRanks: best.alloc.totalEffectiveRanks,
    totalSparePoints: best.alloc.totalSparePoints,
    finalBab: getBabFromClassCounts(finalCounts),
    milestoneReachedLevel: config.milestone ? best.milestoneLv : undefined,
    featAssignment: best.featAssignment,
    solverMode,
    evaluatedCandidates,
    elapsedMs: Math.round(performance.now() - startTime),
    diagnostics: validation.warnings,
  }

  if (options?.includeTradeoffs && config.milestone) {
    result.milestoneTradeoffs = computeMilestoneTradeoffs(
      config,
      featEvaluator,
      config.milestone.maxCharacterLevel === undefined ? result : undefined,
    )
  }

  return result
}

/**
 * Computes the Pareto trade-off table for reaching `config.milestone` at
 * `classLevel`, `classLevel + 1`, ..., up to the unconstrained optimal milestone level.
 */
export function computeMilestoneTradeoffs(
  config: TrPlannerConfig,
  featEvaluator?: FeatEvaluatorFn,
  unconstrainedResult?: TrPlanResult,
): MilestoneTradeoffRow[] {
  if (!config.milestone) return []
  const { classId, classLevel } = config.milestone
  const baseResult =
    unconstrainedResult ??
    optimizeTrPlan({ ...config, milestone: { classId, classLevel } }, featEvaluator, {
      includeTradeoffs: false,
    })

  const maxTargetLv = Math.min(20, baseResult.milestoneReachedLevel ?? 20)
  const rows: MilestoneTradeoffRow[] = []

  for (let targetLv = classLevel; targetLv <= maxTargetLv; targetLv++) {
    const subConfig: TrPlannerConfig = {
      ...config,
      milestone: { classId, classLevel, maxCharacterLevel: targetLv },
    }
    const res =
      targetLv === baseResult.milestoneReachedLevel
        ? baseResult
        : optimizeTrPlan(subConfig, featEvaluator, { includeTradeoffs: false })

    rows.push({
      milestoneLevel: targetLv,
      feasible: res.feasible,
      sequence: res.sequence,
      summaries: res.summaries,
      totalEffectiveRanks: res.totalEffectiveRanks,
      totalSparePoints: res.totalSparePoints,
      result: res.feasible ? res : undefined,
    })
  }

  return rows
}

export interface ClassSwapEvaluation {
  allowed: boolean
  mode: 'self' | 'same_class' | 'swap' | 'invalid'
  reason: string
  swappedSeq?: ClassId[]
  adjustedRequiredFeats?: RequiredFeatEntry[]
}

/**
 * When a user swaps two class levels, any feat pinned to a class bonus slot (e.g. Wiz Bonus,
 * Arti Bonus, Ftr Bonus) should travel with that class milestone level rather than staying
 * orphaned on the old character level.
 */
function remapBonusSlotFeatPinsForSwap(
  currentResult: TrPlanResult,
  candidateSeq: ClassId[],
  config: TrPlannerConfig,
): RequiredFeatEntry[] {
  if (!config.requiredFeats.some((f) => f.pinLevel !== undefined)) {
    return config.requiredFeats
  }

  const assignments = currentResult.featAssignment?.assignments ?? []
  const { slots: candidateSlots } = getFeatSlotsForSequence(candidateSeq, config)

  // Map "(classId):(classLevel)" -> new character level (1..20) in candidateSeq
  const newLevelByClassMilestone = new Map<string, number>()
  const counts: Partial<Record<ClassId, number>> = {}
  for (let i = 0; i < candidateSeq.length; i++) {
    const clsId = candidateSeq[i]
    const nextLv = (counts[clsId] ?? 0) + 1
    counts[clsId] = nextLv
    newLevelByClassMilestone.set(`${clsId}:${nextLv}`, i + 1)
  }

  return config.requiredFeats.map((entry, idx) => {
    if (entry.pinLevel === undefined) return entry

    const curAssigned =
      assignments.find((a) => a.reqIndex === idx && a.featId === entry.featId) ??
      assignments.find(
        (a) =>
          !a.isAutoGranted &&
          a.featId === entry.featId &&
          a.level === entry.pinLevel &&
          (entry.pinSlotIndex === undefined || a.slotIndex === entry.pinSlotIndex),
      )

    if (!curAssigned || curAssigned.pool === 'any') {
      return entry
    }

    const curRow = currentResult.rows[curAssigned.level - 1]
    if (!curRow) return entry

    const newLv = newLevelByClassMilestone.get(`${curRow.classId}:${curRow.classLevel}`)
    if (newLv === undefined || newLv === entry.pinLevel) return entry

    const matchingSlot = candidateSlots.find(
      (s) => s.level === newLv && s.pool === curAssigned.pool,
    )
    if (!matchingSlot) return entry

    // When a class milestone actually moves to a different level, update pinLevel and
    // pinSlotIndex to follow that class bonus slot (clearing maxLevel if it would conflict).
    return {
      ...entry,
      pinLevel: newLv,
      pinSlotIndex: matchingSlot.slotIndex,
      maxLevel: entry.maxLevel !== undefined && entry.maxLevel < newLv ? undefined : entry.maxLevel,
    }
  })
}

/**
 * Evaluates swapping `fromLevel` with every `toLevel` (1..20) in `currentResult.sequence`.
 * A swap is allowed (green) only if it preserves Iconic Lv 1, non-pinned `toLevel`, milestone cap,
 * all feat selections/limitations (remapping class-bonus-slot feat pins to follow their class milestone),
 * and every skill's final effective rank (as well as total effective ranks).
 */
export function evaluateClassLevelSwaps(
  fromLevel: number,
  currentResult: TrPlanResult,
  config: TrPlannerConfig,
  featEvaluator?: FeatEvaluatorFn,
): Map<number, ClassSwapEvaluation> {
  const map = new Map<number, ClassSwapEvaluation>()
  const seq = currentResult.sequence
  if (!currentResult.feasible || seq.length !== 20 || fromLevel < 1 || fromLevel > 20) {
    return map
  }

  const fromCls = seq[fromLevel - 1]
  const forcedL1 = RACE_MAP[config.raceId].forcedLevel1ClassId
  const hasFeats = Boolean(featEvaluator && config.requiredFeats.length > 0)

  for (let toLevel = 1; toLevel <= 20; toLevel++) {
    if (toLevel === fromLevel) {
      map.set(toLevel, { allowed: true, mode: 'self', reason: 'Current level' })
      continue
    }

    const toCls = seq[toLevel - 1]
    if (toCls === fromCls) {
      map.set(toLevel, { allowed: true, mode: 'same_class', reason: 'Same class (no change)' })
      continue
    }

    if (forcedL1 && (fromLevel === 1 || toLevel === 1)) {
      map.set(toLevel, {
        allowed: false,
        mode: 'invalid',
        reason: `Level 1 is forced to ${CLASS_MAP[forcedL1].name} by Iconic race`,
      })
      continue
    }

    if (config.pinnedLevels[toLevel]) {
      map.set(toLevel, {
        allowed: false,
        mode: 'invalid',
        reason: `Lv ${toLevel} is pinned (unpin first to swap)`,
      })
      continue
    }

    const candidateSeq = seq.slice()
    candidateSeq[fromLevel - 1] = toCls
    candidateSeq[toLevel - 1] = fromCls

    if (config.milestone?.maxCharacterLevel !== undefined) {
      const mLv = getMilestoneLevel(candidateSeq, config.milestone.classId, config.milestone.classLevel)
      if (mLv > config.milestone.maxCharacterLevel) {
        map.set(toLevel, {
          allowed: false,
          mode: 'invalid',
          reason: `Delays ${CLASS_MAP[config.milestone.classId].shortName} ${config.milestone.classLevel} past Lv ${config.milestone.maxCharacterLevel}`,
        })
        continue
      }
    }

    const remappedFeats = hasFeats
      ? remapBonusSlotFeatPinsForSwap(currentResult, candidateSeq, config)
      : config.requiredFeats
    const evalConfig: TrPlannerConfig =
      remappedFeats === config.requiredFeats ? config : { ...config, requiredFeats: remappedFeats }

    let featRes: FeatAssignmentResult | undefined
    if (hasFeats && featEvaluator) {
      featRes = featEvaluator(candidateSeq, evalConfig)
      if (!featRes.feasible) {
        map.set(toLevel, {
          allowed: false,
          mode: 'invalid',
          reason: featRes.failureReason || 'Breaks feat prerequisites or slot pools',
        })
        continue
      }
    }

    const alloc = allocateSkillsForSequence(
      candidateSeq,
      evalConfig,
      featRes?.requiredSkillFloors ?? [],
      featRes,
    )

    if (alloc.floorsMet === false) {
      map.set(toLevel, {
        allowed: false,
        mode: 'invalid',
        reason: 'Insufficient skill points to meet feat skill prerequisites',
      })
      continue
    }

    let droppedReason: string | null = null
    for (let i = 0; i < currentResult.summaries.length; i++) {
      const cur = currentResult.summaries[i]
      const next = alloc.summaries[i]
      if (!next || next.achievedEffective < cur.achievedEffective) {
        droppedReason = `Loses ranks: ${SKILL_MAP[cur.skillId].name} ${cur.achievedEffective} → ${next?.achievedEffective ?? 0}`
        break
      }
    }
    if (!droppedReason && alloc.totalEffectiveRanks < currentResult.totalEffectiveRanks) {
      droppedReason = `Drops total effective ranks (${currentResult.totalEffectiveRanks} → ${alloc.totalEffectiveRanks})`
    }

    if (droppedReason) {
      map.set(toLevel, {
        allowed: false,
        mode: 'invalid',
        reason: droppedReason,
      })
      continue
    }

    const clearedMaxLevel = (remappedFeats ?? []).some(
      (f, i) => f.maxLevel === undefined && config.requiredFeats[i]?.maxLevel !== undefined,
    )
    map.set(toLevel, {
      allowed: true,
      mode: 'swap',
      swappedSeq: candidateSeq,
      adjustedRequiredFeats: remappedFeats,
      reason: `Swap Lv ${fromLevel} (${CLASS_MAP[fromCls].shortName}) ↔ Lv ${toLevel} (${CLASS_MAP[toCls].shortName}) — keeps all skills & feats${clearedMaxLevel ? ' (pinned feat max level cleared)' : ''}`,
    })
  }

  return map
}
