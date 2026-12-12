import {
  ABILITY_LABELS,
  CLASS_MAP,
  RACE_MAP,
  SKILL_MAP,
  STANDARD_FEAT_LEVELS,
  getAbilityScoreAtLevel,
  getActiveSkillTomeBonus,
  getBabFromClassCounts,
  getMaxHalfRanksAtLevel,
} from './ddoData'
import { getAllFeatsMap } from './featData'
import type {
  AbilityId,
  AssignedFeat,
  ClassId,
  DdoFeatDef,
  FeatAssignmentResult,
  FeatSlot,
  LevelAllocationRow,
  SkillFloor,
  SkillId,
  TrPlannerConfig,
} from './types'

const STANDARD_SET = new Set<number>(STANDARD_FEAT_LEVELS)

function infeasible(slots: FeatSlot[], failureReason: string): FeatAssignmentResult {
  return {
    feasible: false,
    assignments: [],
    slots,
    requiredSkillFloors: [],
    failureReason,
  }
}

export function getFeatSlotsForSequence(
  seq: ClassId[],
  config: TrPlannerConfig,
): { slots: FeatSlot[]; autoGranted: AssignedFeat[] } {
  const slots: FeatSlot[] = []
  const autoGranted: AssignedFeat[] = []
  const featMap = getAllFeatsMap(config.customFeats)
  const race = RACE_MAP[config.raceId]
  const classCounts: Partial<Record<ClassId, number>> = {}

  for (let lv = 1; lv <= 20; lv++) {
    const clsId = seq[lv - 1]
    const cls = CLASS_MAP[clsId]
    const classLv = (classCounts[clsId] ?? 0) + 1
    classCounts[clsId] = classLv

    let slotIndex = 0
    if (STANDARD_SET.has(lv)) {
      slots.push({ level: lv, slotIndex: slotIndex++, pool: 'any', sourceLabel: 'General' })
    }
    if (lv === 1 && race.extraLevel1Feat) {
      slots.push({ level: lv, slotIndex: slotIndex++, pool: 'any', sourceLabel: `${race.name} Bonus` })
    }
    if (cls.bonusFeatPool && cls.bonusFeatLevels.includes(classLv)) {
      slots.push({
        level: lv,
        slotIndex: slotIndex++,
        pool: cls.bonusFeatPool,
        sourceLabel: `${cls.shortName} Bonus`,
      })
    }
    if (cls.autoGrantedFeats) {
      for (const ag of cls.autoGrantedFeats) {
        if (ag.classLevel === classLv) {
          const def = featMap.get(ag.featId)
          autoGranted.push({
            featId: ag.featId,
            featName: def?.name ?? ag.featId,
            level: lv,
            slotIndex: -1,
            pool: 'any',
            sourceLabel: `${cls.shortName} ${classLv}`,
            isAutoGranted: true,
          })
        }
      }
    }
  }

  return { slots, autoGranted }
}

/**
 * Exact backtracking feat-to-slot assignment for a fixed 20-level class sequence `seq`.
 * Enforces: slot pool eligibility, BAB, ability scores (base + tome + level-ups),
 * class-level requirements, prerequisite feat ordering, maxLevel, and skill-rank cap feasibility.
 */
export function assignFeatsToSequence(
  seq: ClassId[],
  config: TrPlannerConfig,
): FeatAssignmentResult {
  const { slots, autoGranted } = getFeatSlotsForSequence(seq, config)
  if (config.requiredFeats.length === 0) {
    return {
      feasible: true,
      assignments: autoGranted,
      slots,
      requiredSkillFloors: [],
    }
  }

  const featMap = getAllFeatsMap(config.customFeats)

  // Track auto-granted feats and the level they unlock
  const autoLevelByFeat = new Map<string, number>()
  for (const ag of autoGranted) {
    const prev = autoLevelByFeat.get(ag.featId)
    if (prev === undefined || ag.level < prev) {
      autoLevelByFeat.set(ag.featId, ag.level)
    }
  }

  // Enforce Dragonmark, Warforged Body, Combat Style & repeatable/maxRepeats rules
  let dragonmarkCount = 0
  let bodyFeatCount = 0
  let combatStyleCount = 0
  const featCounts = new Map<string, number>()
  for (const entry of config.requiredFeats) {
    const def = featMap.get(entry.featId)
    if (!def) continue
    const count = (featCounts.get(def.id) ?? 0) + 1
    featCounts.set(def.id, count)
    if (!def.repeatable && count > 1) {
      return infeasible(slots, `${def.name} cannot be taken more than once.`)
    }
    if (def.repeatable && def.maxRepeats && count > def.maxRepeats) {
      return infeasible(slots, `${def.name} can be taken at most ${def.maxRepeats} times.`)
    }
    if (def.mutuallyExclusiveGroup === 'dragonmark') dragonmarkCount += 1
    if (def.mutuallyExclusiveGroup === 'warforged_body') bodyFeatCount += 1
    if (def.mutuallyExclusiveGroup === 'combat_style') combatStyleCount += 1
  }
  if (dragonmarkCount > 1) {
    return infeasible(slots, 'A character can only bear one Dragonmark feat.')
  }
  if (bodyFeatCount > 1) {
    return infeasible(slots, 'Only one Warforged Body feat (Adamantine or Mithral Body) is allowed.')
  }
  if (combatStyleCount > 1) {
    return infeasible(
      slots,
      'Combat styles (Two Handed, Two Weapon, and Single Weapon Fighting) are mutually exclusive.',
    )
  }

  // Filter out required feats already auto-granted (if auto-granted by maxLevel and not pinned)
  const toAssign: Array<{
    entryIdx: number
    featId: string
    def: DdoFeatDef
    maxLevel: number
    pinLevel?: number
    pinSlotIndex?: number
  }> = []
  for (let i = 0; i < config.requiredFeats.length; i++) {
    const entry = config.requiredFeats[i]
    const def = featMap.get(entry.featId)
    if (!def) {
      return {
        feasible: false,
        assignments: [],
        slots,
        requiredSkillFloors: [],
        failureReason: `Unknown feat: ${entry.featId}`,
      }
    }
    if (def.allowedRaces && !def.allowedRaces.includes(config.raceId)) {
      const allowedNames = def.allowedRaces.map((r) => RACE_MAP[r].name).join(', ')
      return {
        feasible: false,
        assignments: [],
        slots,
        requiredSkillFloors: [],
        failureReason: `${def.name} requires race: ${allowedNames}.`,
      }
    }
    if (def.excludedRaces && def.excludedRaces.includes(config.raceId)) {
      return {
        feasible: false,
        assignments: [],
        slots,
        requiredSkillFloors: [],
        failureReason: `${def.name} cannot be taken by ${RACE_MAP[config.raceId].name}.`,
      }
    }
    const autoLv = autoLevelByFeat.get(entry.featId)
    if (autoLv !== undefined && !entry.pinLevel && (!entry.maxLevel || autoLv <= entry.maxLevel)) {
      continue
    }
    toAssign.push({
      entryIdx: i,
      featId: entry.featId,
      def,
      maxLevel: entry.maxLevel ?? 20,
      pinLevel: entry.pinLevel,
      pinSlotIndex: entry.pinSlotIndex,
    })
  }

  if (toAssign.length > slots.length) {
    return {
      feasible: false,
      assignments: [],
      slots,
      requiredSkillFloors: [],
      failureReason: `Requires ${toAssign.length} selectable feats, but only ${slots.length} feat slots are available.`,
    }
  }

  // Precompute per-level BAB, class counts, seen classes, and skill tome map
  const babAt: number[] = new Array(21).fill(0)
  const classCountsAt: Array<Partial<Record<ClassId, number>>> = Array.from({ length: 21 }, () => ({}))
  const seenClassesAt: Array<Set<ClassId>> = Array.from({ length: 21 }, () => new Set<ClassId>())
  const runningCounts: Partial<Record<ClassId, number>> = {}
  const runningSeen = new Set<ClassId>()

  for (let lv = 1; lv <= 20; lv++) {
    const cls = seq[lv - 1]
    runningCounts[cls] = (runningCounts[cls] ?? 0) + 1
    runningSeen.add(cls)
    classCountsAt[lv] = { ...runningCounts }
    seenClassesAt[lv] = new Set(runningSeen)
    babAt[lv] = getBabFromClassCounts(runningCounts)
  }

  const skillTomeMap = new Map<SkillId, number>()
  for (const item of config.skillPriorities) {
    if (item.skillTome) skillTomeMap.set(item.skillId, item.skillTome)
  }

  // Compute valid slot indices for each feat (ignoring prereq ordering for now)
  const validSlotsForFeat: number[][] = toAssign.map((item) => {
    const def = item.def
    const valid: number[] = []
    for (let sIdx = 0; sIdx < slots.length; sIdx++) {
      const slot = slots[sIdx]
      const lv = slot.level
      if (item.pinLevel !== undefined && lv !== item.pinLevel) continue
      if (item.pinLevel !== undefined && item.pinSlotIndex !== undefined && slot.slotIndex !== item.pinSlotIndex) {
        continue
      }
      if (lv > item.maxLevel) continue
      if (def.minCharacterLevel && lv < def.minCharacterLevel) continue
      if (slot.pool !== 'any' && (!def.bonusPools || !def.bonusPools.includes(slot.pool))) {
        continue
      }
      if (def.minBab && babAt[lv] < def.minBab) continue

      // Ability checks
      let abilitiesOk = true
      if (def.minAbilities) {
        for (const [ab, req] of Object.entries(def.minAbilities)) {
          if (req !== undefined && getAbilityScoreAtLevel(config, ab as AbilityId, lv) < req) {
            abilitiesOk = false
            break
          }
        }
      }
      if (!abilitiesOk) continue

      // Class level checks (any-of)
      if (def.minClassLevels && def.minClassLevels.length > 0) {
        const classOk = def.minClassLevels.some(
          (req) => (classCountsAt[lv][req.classId] ?? 0) >= req.level,
        )
        if (!classOk) continue
      }

      // Skill cap checks
      let skillsOk = true
      if (def.minSkills) {
        for (const [sid, req] of Object.entries(def.minSkills)) {
          if (req === undefined) continue
          const capHalf = getMaxHalfRanksAtLevel(sid as SkillId, seenClassesAt[lv], lv)
          const tome = getActiveSkillTomeBonus(skillTomeMap.get(sid as SkillId) ?? 0, lv)
          if (Math.floor(capHalf / 2) + tome < req) {
            skillsOk = false
            break
          }
        }
      }
      if (!skillsOk) continue

      valid.push(sIdx)
    }
    // Sort by earliest level ascending first, then prefer class bonus slots over 'any' at the same level
    valid.sort((a, b) => {
      if (slots[a].level !== slots[b].level) return slots[a].level - slots[b].level
      const poolA = slots[a].pool === 'any' ? 1 : 0
      const poolB = slots[b].pool === 'any' ? 1 : 0
      if (poolA !== poolB) return poolA - poolB
      return a - b
    })
    return valid
  })

  for (let i = 0; i < toAssign.length; i++) {
    if (validSlotsForFeat[i].length === 0) {
      return {
        feasible: false,
        assignments: [],
        slots,
        requiredSkillFloors: [],
        failureReason: `No valid feat slot for ${toAssign[i].def.name} in this class sequence.`,
      }
    }
  }

  // Order feats by Most-Constrained-First (fewest valid slots first)
  const order = toAssign.map((_, idx) => idx).sort((a, b) => {
    const diff = validSlotsForFeat[a].length - validSlotsForFeat[b].length
    if (diff !== 0) return diff
    return (toAssign[b].def.prereqFeats?.length ?? 0) - (toAssign[a].def.prereqFeats?.length ?? 0)
  })

  const slotUsed = new Uint8Array(slots.length)
  const assignedSlotIdx = new Int32Array(toAssign.length).fill(-1)
  const featIdToIndices = new Map<string, number[]>()
  for (let i = 0; i < toAssign.length; i++) {
    const arr = featIdToIndices.get(toAssign[i].featId)
    if (arr) arr.push(i)
    else featIdToIndices.set(toAssign[i].featId, [i])
  }

  const slotOrderValue = (sIdx: number) => slots[sIdx].level * 10 + slots[sIdx].slotIndex

  const checkPrereqs = (featIdx: number, candidateSlotIdx: number): boolean => {
    const def = toAssign[featIdx].def
    const candOrd = slotOrderValue(candidateSlotIdx)
    const candLv = slots[candidateSlotIdx].level

    // Check this feat's prerequisites
    if (def.prereqFeats) {
      for (const prereqId of def.prereqFeats) {
        const autoLv = autoLevelByFeat.get(prereqId)
        if (autoLv !== undefined && autoLv <= candLv) continue
        const pIndices = featIdToIndices.get(prereqId)
        if (!pIndices || pIndices.length === 0) return false
        const satisfied = pIndices.some(
          (pIdx) => assignedSlotIdx[pIdx] === -1 || slotOrderValue(assignedSlotIdx[pIdx]) < candOrd,
        )
        if (!satisfied) return false
      }
    }

    // Check any already-assigned feat that depends on this feat
    for (let other = 0; other < toAssign.length; other++) {
      if (assignedSlotIdx[other] === -1) continue
      const oPrereqs = toAssign[other].def.prereqFeats
      if (!oPrereqs || !oPrereqs.includes(toAssign[featIdx].featId)) continue
      const autoLv = autoLevelByFeat.get(toAssign[featIdx].featId)
      const oOrd = slotOrderValue(assignedSlotIdx[other])
      const oLv = slots[assignedSlotIdx[other]].level
      if (autoLv !== undefined && autoLv <= oLv) continue
      const pIndices = featIdToIndices.get(toAssign[featIdx].featId) ?? [featIdx]
      const satisfiedByAnyCopy = pIndices.some((pIdx) => {
        if (pIdx === featIdx) return candOrd < oOrd
        return assignedSlotIdx[pIdx] === -1 || slotOrderValue(assignedSlotIdx[pIdx]) < oOrd
      })
      if (!satisfiedByAnyCopy) return false
    }

    return true
  }

  // Earliest-level branch-and-bound: minimize weighted sum of assigned feat levels
  // Higher-listed feats in user's requiredFeats list get higher weight to be learned earlier.
  const featWeights = toAssign.map((item) => (config.requiredFeats.length - item.entryIdx) * 4 + 1)
  const earliestLevelForFeat = validSlotsForFeat.map((list) => slots[list[0]].level)
  const suffixLowerBound = new Int32Array(order.length + 1)
  for (let p = order.length - 1; p >= 0; p--) {
    const fIdx = order[p]
    suffixLowerBound[p] = suffixLowerBound[p + 1] + featWeights[fIdx] * earliestLevelForFeat[fIdx]
  }

  let nodes = 0
  const MAX_NODES = 6000
  let bestCost = Number.POSITIVE_INFINITY
  let bestAssigned: Int32Array | null = null

  const backtrack = (pos: number, currentCost: number): void => {
    if (currentCost + suffixLowerBound[pos] >= bestCost) return
    if (pos === order.length) {
      bestCost = currentCost
      bestAssigned = assignedSlotIdx.slice()
      return
    }
    if (++nodes > MAX_NODES) return
    const featIdx = order[pos]
    const w = featWeights[featIdx]
    for (const sIdx of validSlotsForFeat[featIdx]) {
      if (slotUsed[sIdx]) continue
      const nextCost = currentCost + w * slots[sIdx].level
      if (nextCost + suffixLowerBound[pos + 1] >= bestCost) continue
      if (!checkPrereqs(featIdx, sIdx)) continue
      slotUsed[sIdx] = 1
      assignedSlotIdx[featIdx] = sIdx
      backtrack(pos + 1, nextCost)
      assignedSlotIdx[featIdx] = -1
      slotUsed[sIdx] = 0
      if (nodes > MAX_NODES) return
    }
  }

  backtrack(0, 0)

  if (!bestAssigned) {
    return {
      feasible: false,
      assignments: [],
      slots,
      requiredSkillFloors: [],
      failureReason: 'Could not satisfy all feat prerequisites and slot pools in this class sequence.',
    }
  }

  const finalAssigned: Int32Array = bestAssigned
  const assignments: AssignedFeat[] = [...autoGranted]
  const requiredSkillFloors: SkillFloor[] = []

  for (let i = 0; i < toAssign.length; i++) {
    const sIdx = finalAssigned[i]
    const slot = slots[sIdx]
    const def = toAssign[i].def
    assignments.push({
      featId: def.id,
      featName: def.name,
      level: slot.level,
      slotIndex: slot.slotIndex,
      pool: slot.pool,
      sourceLabel: slot.sourceLabel,
      reqIndex: toAssign[i].entryIdx,
    })

    if (def.minSkills) {
      for (const [sid, req] of Object.entries(def.minSkills)) {
        if (req === undefined) continue
        const tome = getActiveSkillTomeBonus(skillTomeMap.get(sid as SkillId) ?? 0, slot.level)
        const neededRanks = Math.max(0, req - tome)
        if (neededRanks > 0) {
          requiredSkillFloors.push({
            level: slot.level,
            skillId: sid as SkillId,
            minHalfRanks: neededRanks * 2,
          })
        }
      }
    }
  }

  assignments.sort((a, b) => a.level - b.level || a.slotIndex - b.slotIndex)

  return {
    feasible: true,
    assignments,
    slots,
    requiredSkillFloors,
    timingScore: bestCost,
  }
}

/**
 * Generates clear human-readable diagnostics explaining why a required feat list
 * cannot be satisfied by the current build split/stats.
 */
export function diagnoseFeatInfeasibility(config: TrPlannerConfig): string[] {
  const issues: string[] = []
  const featMap = getAllFeatsMap(config.customFeats)
  const activeSplit = config.classSplit.filter((e) => e.levels > 0)
  const splitMap = new Map<ClassId, number>(activeSplit.map((e) => [e.classId, e.levels]))

  // Max possible BAB at level 20
  const finalCounts: Partial<Record<ClassId, number>> = {}
  for (const e of activeSplit) finalCounts[e.classId] = e.levels
  const maxBab20 = getBabFromClassCounts(finalCounts)

  // Total available selectable slots
  const race = RACE_MAP[config.raceId]
  let totalSlots = STANDARD_FEAT_LEVELS.length + (race.extraLevel1Feat ? 1 : 0)
  const autoFeatIds = new Set<string>()
  for (const e of activeSplit) {
    const cls = CLASS_MAP[e.classId]
    totalSlots += cls.bonusFeatLevels.filter((lv) => lv <= e.levels).length
    if (cls.autoGrantedFeats) {
      for (const ag of cls.autoGrantedFeats) {
        if (ag.classLevel <= e.levels) autoFeatIds.add(ag.featId)
      }
    }
  }

  const selectableRequired = config.requiredFeats.filter((f) => !autoFeatIds.has(f.featId))
  if (selectableRequired.length > totalSlots) {
    issues.push(
      `Selected ${selectableRequired.length} feats, but this split only grants ${totalSlots} selectable heroic feat slots.`,
    )
  }

  const selectedIds = new Set([...config.requiredFeats.map((f) => f.featId), ...autoFeatIds])

  let dragonmarkCount = 0
  let bodyFeatCount = 0
  const featCounts = new Map<string, number>()
  for (const entry of config.requiredFeats) {
    const def = featMap.get(entry.featId)
    if (!def) continue
    const count = (featCounts.get(def.id) ?? 0) + 1
    featCounts.set(def.id, count)
    if (!def.repeatable && count > 1 && count === 2) {
      issues.push(`${def.name} cannot be taken more than once.`)
    }
    if (def.repeatable && def.maxRepeats && count === def.maxRepeats + 1) {
      issues.push(`${def.name} can be taken at most ${def.maxRepeats} times.`)
    }
    if (def.mutuallyExclusiveGroup === 'dragonmark') dragonmarkCount += 1
    if (def.mutuallyExclusiveGroup === 'warforged_body') bodyFeatCount += 1
    if (def.allowedRaces && !def.allowedRaces.includes(config.raceId)) {
      const allowedNames = def.allowedRaces.map((r) => RACE_MAP[r].name).join(', ')
      issues.push(`${def.name} requires race: ${allowedNames} (currently ${race.name}).`)
    }
    if (def.excludedRaces && def.excludedRaces.includes(config.raceId)) {
      issues.push(`${def.name} cannot be taken by ${race.name}.`)
    }
    if (def.minBab && maxBab20 < def.minBab) {
      issues.push(`${def.name} requires BAB +${def.minBab}, but this split's maximum BAB is +${maxBab20}.`)
    }
    if (def.minAbilities) {
      for (const [ab, req] of Object.entries(def.minAbilities)) {
        if (req === undefined) continue
        const maxAb = getAbilityScoreAtLevel(config, ab as AbilityId, entry.maxLevel ?? 20)
        if (maxAb < req) {
          issues.push(
            `${def.name} requires ${ABILITY_LABELS[ab as AbilityId]} ${req}, but your ${ABILITY_LABELS[ab as AbilityId]} only reaches ${maxAb} by Lv ${entry.maxLevel ?? 20}.`,
          )
        }
      }
    }
    if (def.minClassLevels && def.minClassLevels.length > 0) {
      const ok = def.minClassLevels.some((r) => (splitMap.get(r.classId) ?? 0) >= r.level)
      if (!ok) {
        const desc = def.minClassLevels.map((r) => `${CLASS_MAP[r.classId].name} ${r.level}`).join(' or ')
        issues.push(`${def.name} requires ${desc}.`)
      }
    }
    if (def.prereqFeats) {
      for (const p of def.prereqFeats) {
        if (!selectedIds.has(p)) {
          issues.push(`${def.name} is missing prerequisite feat: ${featMap.get(p)?.name ?? p}.`)
        }
      }
    }
    if (def.minSkills) {
      const activeIds = activeSplit.map((e) => e.classId)
      const seen = new Set<ClassId>(activeIds)
      const skillTomeMap = new Map<SkillId, number>()
      for (const item of config.skillPriorities) {
        if (item.skillTome) skillTomeMap.set(item.skillId, item.skillTome)
      }
      const effLv = entry.pinLevel ?? entry.maxLevel ?? 20
      for (const [sid, req] of Object.entries(def.minSkills)) {
        if (req === undefined) continue
        const maxRanks = Math.floor(getMaxHalfRanksAtLevel(sid as SkillId, seen, effLv) / 2)
        const tome = getActiveSkillTomeBonus(skillTomeMap.get(sid as SkillId) ?? 0, effLv)
        if (maxRanks + tome < req) {
          issues.push(`${def.name} requires ${req} ranks of ${SKILL_MAP[sid as SkillId].name}.`)
        }
      }
    }
  }

  if (dragonmarkCount > 1) {
    issues.push('A character can only bear one Dragonmark feat.')
  }
  if (bodyFeatCount > 1) {
    issues.push('Only one Warforged Body feat (Adamantine or Mithral Body) is allowed.')
  }

  if (issues.length === 0) {
    issues.push(
      'No 1–20 class order satisfies all feat slot pools, BAB timings, and prerequisite orderings simultaneously (try relaxing a pinned level, milestone, or feat "By Lv ≤" cap).',
    )
  }

  return issues
}

export interface FeatSlotDropEvaluation {
  allowed: boolean
  mode: 'self' | 'move' | 'swap' | 'invalid'
  reason: string
}

function checkFeatFitsSlot(
  def: DdoFeatDef,
  slot: FeatSlot,
  rows: LevelAllocationRow[],
  config: TrPlannerConfig,
  classCountsByLevel: Array<Partial<Record<ClassId, number>>>,
  seenClassesByLevel: Array<Set<ClassId>>,
  skillTomeMap: Map<SkillId, number>,
): string | null {
  const row = rows[slot.level - 1]
  if (!row) return `Invalid level ${slot.level}`

  if (slot.pool !== 'any' && (!def.bonusPools || !def.bonusPools.includes(slot.pool))) {
    return `Not eligible for ${slot.sourceLabel} pool`
  }
  if (def.minCharacterLevel && slot.level < def.minCharacterLevel) {
    return `Requires Character Lv ${def.minCharacterLevel}+`
  }
  if (def.minBab && row.bab < def.minBab) {
    return `Requires BAB +${def.minBab} (Lv ${slot.level} has +${row.bab})`
  }
  if (def.minAbilities) {
    for (const [ab, req] of Object.entries(def.minAbilities)) {
      if (req === undefined) continue
      const actual = getAbilityScoreAtLevel(config, ab as AbilityId, slot.level)
      if (actual < req) {
        return `Requires ${ABILITY_LABELS[ab as AbilityId]} ${req} (Lv ${slot.level} has ${actual})`
      }
    }
  }
  if (def.minClassLevels && def.minClassLevels.length > 0) {
    const counts = classCountsByLevel[slot.level - 1] ?? {}
    const ok = def.minClassLevels.some((r) => (counts[r.classId] ?? 0) >= r.level)
    if (!ok) {
      const desc = def.minClassLevels.map((r) => `${CLASS_MAP[r.classId].shortName} ${r.level}`).join(' or ')
      return `Requires ${desc}`
    }
  }
  if (def.minSkills) {
    const seen = seenClassesByLevel[slot.level - 1] ?? new Set<ClassId>()
    for (const [sid, req] of Object.entries(def.minSkills)) {
      if (req === undefined) continue
      const capHalf = getMaxHalfRanksAtLevel(sid as SkillId, seen, slot.level)
      const tome = getActiveSkillTomeBonus(skillTomeMap.get(sid as SkillId) ?? 0, slot.level)
      if (Math.floor(capHalf / 2) + tome < req) {
        return `Requires ${req} ranks of ${SKILL_MAP[sid as SkillId].name}`
      }
    }
  }
  return null
}

/**
 * Evaluates whether dragging `sourceFeat` from `sourceSlot` onto `targetSlot`
 * (optionally occupied by `targetFeat`) is valid in the current 1–20 leveling plan.
 * Checks slot pool, BAB, ability scores, class levels, skill caps, prerequisite ordering,
 * dependent feat ordering, and bidirectional swap compatibility.
 */
export function evaluateFeatSlotDrop(
  sourceFeat: AssignedFeat,
  sourceSlot: FeatSlot,
  targetSlot: FeatSlot,
  targetFeat: AssignedFeat | undefined,
  rows: LevelAllocationRow[],
  config: TrPlannerConfig,
  featMap: Map<string, DdoFeatDef>,
): FeatSlotDropEvaluation {
  if (sourceSlot.level === targetSlot.level && sourceSlot.slotIndex === targetSlot.slotIndex) {
    return { allowed: true, mode: 'self', reason: 'Current slot' }
  }

  const sourceDef = featMap.get(sourceFeat.featId)
  if (!sourceDef) {
    return { allowed: false, mode: 'invalid', reason: 'Unknown feat' }
  }

  // Precompute per-level class counts, seen classes, and skill tomes
  const classCountsByLevel: Array<Partial<Record<ClassId, number>>> = []
  const seenClassesByLevel: Array<Set<ClassId>> = []
  const runningCounts: Partial<Record<ClassId, number>> = {}
  const runningSeen = new Set<ClassId>()
  for (const r of rows) {
    runningCounts[r.classId] = (runningCounts[r.classId] ?? 0) + 1
    runningSeen.add(r.classId)
    classCountsByLevel.push({ ...runningCounts })
    seenClassesByLevel.push(new Set(runningSeen))
  }

  const skillTomeMap = new Map<SkillId, number>()
  for (const item of config.skillPriorities) {
    if (item.skillTome) skillTomeMap.set(item.skillId, item.skillTome)
  }

  // 1. Check sourceFeat fits in targetSlot
  const sourceFitErr = checkFeatFitsSlot(
    sourceDef,
    targetSlot,
    rows,
    config,
    classCountsByLevel,
    seenClassesByLevel,
    skillTomeMap,
  )
  if (sourceFitErr) {
    return { allowed: false, mode: 'invalid', reason: sourceFitErr }
  }

  // 2. If swapping, check targetFeat fits in sourceSlot
  const targetDef = targetFeat ? featMap.get(targetFeat.featId) : undefined
  if (targetFeat) {
    if (!targetDef) {
      return { allowed: false, mode: 'invalid', reason: 'Cannot swap with unknown feat' }
    }
    const targetFitErr = checkFeatFitsSlot(
      targetDef,
      sourceSlot,
      rows,
      config,
      classCountsByLevel,
      seenClassesByLevel,
      skillTomeMap,
    )
    if (targetFitErr) {
      return {
        allowed: false,
        mode: 'invalid',
        reason: `Cannot swap: ${targetFeat.featName} — ${targetFitErr}`,
      }
    }
  }

  // 3. Simulate resulting positions of all feats and verify prerequisite ordering
  const orderVal = (lv: number, sIdx: number) => lv * 10 + sIdx
  const autoLevelByFeat = new Map<string, number>()
  const simulatedFeats: Array<{ featId: string; featName: string; level: number; slotIndex: number }> = []

  for (const r of rows) {
    for (const f of r.feats) {
      if (f.isAutoGranted) {
        const prev = autoLevelByFeat.get(f.featId)
        if (prev === undefined || f.level < prev) autoLevelByFeat.set(f.featId, f.level)
        continue
      }
      if (f.level === sourceSlot.level && f.slotIndex === sourceSlot.slotIndex) {
        simulatedFeats.push({
          featId: f.featId,
          featName: f.featName,
          level: targetSlot.level,
          slotIndex: targetSlot.slotIndex,
        })
      } else if (targetFeat && f.level === targetSlot.level && f.slotIndex === targetSlot.slotIndex) {
        simulatedFeats.push({
          featId: f.featId,
          featName: f.featName,
          level: sourceSlot.level,
          slotIndex: sourceSlot.slotIndex,
        })
      } else {
        simulatedFeats.push({
          featId: f.featId,
          featName: f.featName,
          level: f.level,
          slotIndex: f.slotIndex,
        })
      }
    }
  }

  const earliestOrderByFeat = new Map<string, number>()
  for (const sf of simulatedFeats) {
    const ord = orderVal(sf.level, sf.slotIndex)
    const prev = earliestOrderByFeat.get(sf.featId)
    if (prev === undefined || ord < prev) earliestOrderByFeat.set(sf.featId, ord)
  }

  for (const sf of simulatedFeats) {
    const def = featMap.get(sf.featId)
    if (!def?.prereqFeats) continue
    const sfOrd = orderVal(sf.level, sf.slotIndex)
    for (const prereqId of def.prereqFeats) {
      const autoLv = autoLevelByFeat.get(prereqId)
      if (autoLv !== undefined && autoLv <= sf.level) continue
      const prereqOrd = earliestOrderByFeat.get(prereqId)
      if (prereqOrd === undefined || prereqOrd >= sfOrd) {
        const prereqName = featMap.get(prereqId)?.name ?? prereqId
        return {
          allowed: false,
          mode: 'invalid',
          reason: `${sf.featName} must be taken after ${prereqName}`,
        }
      }
    }
  }

  if (targetFeat) {
    return {
      allowed: true,
      mode: 'swap',
      reason: `Swap with ${targetFeat.featName} (Lv ${targetSlot.level})`,
    }
  }
  return {
    allowed: true,
    mode: 'move',
    reason: `Move to Lv ${targetSlot.level} (${targetSlot.sourceLabel})`,
  }
}

/**
 * Precomputes drop evaluations for every available feat slot in the 1–20 plan
 * once on drag start so rendering stays O(1) per slot during drag-over.
 */
export function evaluateAllFeatSlotDrops(
  sourceFeat: AssignedFeat,
  sourceSlot: FeatSlot,
  rows: LevelAllocationRow[],
  config: TrPlannerConfig,
  featMap: Map<string, DdoFeatDef>,
): Map<string, FeatSlotDropEvaluation> {
  const map = new Map<string, FeatSlotDropEvaluation>()
  for (const row of rows) {
    const selectable = row.feats.filter((f) => !f.isAutoGranted)
    for (const slot of row.availableFeatSlots) {
      const assigned = selectable.find((f) => f.slotIndex === slot.slotIndex)
      const key = `${slot.level}:${slot.slotIndex}`
      map.set(
        key,
        evaluateFeatSlotDrop(sourceFeat, sourceSlot, slot, assigned, rows, config, featMap),
      )
    }
  }
  return map
}
