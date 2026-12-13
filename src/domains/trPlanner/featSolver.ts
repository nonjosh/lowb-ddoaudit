import {
  ABILITY_LABELS,
  CLASS_MAP,
  RACE_MAP,
  SKILL_MAP,
  STANDARD_FEAT_LEVELS,
  buildLockedPrefixFromProgress,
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

function checkPrefixFeatFitsSlot(
  def: DdoFeatDef,
  slot: FeatSlot,
  babAt: number[],
  classCountsAt: Array<Partial<Record<ClassId, number>>>,
  seenClassesAt: Array<Set<ClassId>>,
  config: TrPlannerConfig,
  skillTomeMap: Map<SkillId, number>,
): string | null {
  const lv = slot.level
  if (slot.pool !== 'any' && (!def.bonusPools || !def.bonusPools.includes(slot.pool))) {
    return `Not eligible for ${slot.sourceLabel} pool`
  }
  if (def.minCharacterLevel && lv < def.minCharacterLevel) {
    return `Requires Character Lv ${def.minCharacterLevel}+`
  }
  if (def.minBab && babAt[lv] < def.minBab) {
    return `Requires BAB +${def.minBab} (Lv ${lv} has +${babAt[lv]})`
  }
  if (def.minAbilities) {
    for (const [ab, req] of Object.entries(def.minAbilities)) {
      if (req === undefined) continue
      const actual = getAbilityScoreAtLevel(config, ab as AbilityId, lv)
      if (actual < req) {
        return `Requires ${ABILITY_LABELS[ab as AbilityId]} ${req} (Lv ${lv} has ${actual})`
      }
    }
  }
  if (def.minClassLevels && def.minClassLevels.length > 0) {
    const classOk = def.minClassLevels.some(
      (req) => (classCountsAt[lv][req.classId] ?? 0) >= req.level,
    )
    if (!classOk) {
      const desc = def.minClassLevels.map((r) => `${CLASS_MAP[r.classId].shortName} ${r.level}`).join(' or ')
      return `Requires ${desc}`
    }
  }
  if (def.minSkills) {
    const baseline = config.currentProgress?.currentSkillHalfRanks
    const trackedSkillIds = new Set(config.skillPriorities.map((p) => p.skillId))
    for (const [sid, req] of Object.entries(def.minSkills)) {
      if (req === undefined) continue
      const capHalf = getMaxHalfRanksAtLevel(sid as SkillId, seenClassesAt[lv], lv)
      const tome = getActiveSkillTomeBonus(skillTomeMap.get(sid as SkillId) ?? 0, lv)
      if (Math.floor(capHalf / 2) + tome < req) {
        return `Requires ${req} ranks of ${SKILL_MAP[sid as SkillId].name}`
      }
      if (baseline && trackedSkillIds.has(sid as SkillId)) {
        const actualHalf = baseline[sid as SkillId] ?? 0
        if (Math.floor(actualHalf / 2) + tome < req) {
          return `Requires ${req} ranks of ${SKILL_MAP[sid as SkillId].name} (current baseline has ${actualHalf / 2})`
        }
      }
    }
  }
  return null
}

/**
 * Exact backtracking feat-to-slot assignment for a fixed 20-level class sequence `seq`.
 * Enforces: slot pool eligibility, BAB, ability scores (base + tome + level-ups),
 * class-level requirements, prerequisite feat ordering, and skill-rank cap feasibility.
 */
export function assignFeatsToSequence(
  seq: ClassId[],
  config: TrPlannerConfig,
): FeatAssignmentResult {
  const { slots, autoGranted } = getFeatSlotsForSequence(seq, config)
  const featMap = getAllFeatsMap(config.customFeats)
  const completedLv = config.currentProgress?.currentLevel ?? 0
  const takenFeatIds = completedLv > 0 ? (config.currentProgress?.takenFeatIds ?? []) : []
  const takenFeatPins = completedLv > 0 ? (config.currentProgress?.takenFeatPins ?? []) : []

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

  const autoGrantLevelByFeat = new Map<string, number>()
  for (const ag of autoGranted) {
    const prev = autoGrantLevelByFeat.get(ag.featId)
    if (prev === undefined || ag.level < prev) {
      autoGrantLevelByFeat.set(ag.featId, ag.level)
    }
  }

  const takenAssignments: AssignedFeat[] = []
  let prefixFeatsValid = true
  let prefixFailureReason: string | undefined

  if (completedLv > 0 && takenFeatIds.length > 0) {
    const prefixSlots = slots.filter((s) => s.level <= completedLv)
    const usedPrefixSlot = new Uint8Array(prefixSlots.length)
    const placedSlotByIdx = new Int32Array(takenFeatIds.length).fill(-1)

    // 1. Strictly place pinned taken feats first
    for (let i = 0; i < takenFeatIds.length; i++) {
      const pin = takenFeatPins[i]
      if (!pin) continue
      const fid = takenFeatIds[i]
      const def = featMap.get(fid)
      const matchIdx = prefixSlots.findIndex(
        (sl) => sl.level === pin.level && sl.slotIndex === pin.slotIndex,
      )
      if (matchIdx === -1 || usedPrefixSlot[matchIdx]) {
        return infeasible(
          slots,
          `${def?.name ?? fid} pinned at Lv ${pin.level} cannot be placed (slot unavailable).`,
        )
      }
      if (def) {
        const err = checkPrefixFeatFitsSlot(
          def,
          prefixSlots[matchIdx],
          babAt,
          classCountsAt,
          seenClassesAt,
          config,
          skillTomeMap,
        )
        if (err) {
          return infeasible(
            slots,
            `${def.name} at Lv ${pin.level} (${prefixSlots[matchIdx].sourceLabel}): ${err}`,
          )
        }
      }
      usedPrefixSlot[matchIdx] = 1
      placedSlotByIdx[i] = matchIdx
    }

    // 2. Attempt exact legal backtracking for unpinned taken feats
    const unpinnedIndices: number[] = []
    for (let i = 0; i < takenFeatIds.length; i++) {
      if (placedSlotByIdx[i] === -1) unpinnedIndices.push(i)
    }

    const prefixOrderVal = (sIdx: number) =>
      prefixSlots[sIdx].level * 10 + prefixSlots[sIdx].slotIndex

    // Validate prerequisite ordering among already-pinned taken feats
    const pinnedTakenByFeatId = new Map<string, number[]>()
    for (let i = 0; i < takenFeatIds.length; i++) {
      const fid = takenFeatIds[i]
      const arr = pinnedTakenByFeatId.get(fid)
      if (arr) arr.push(i)
      else pinnedTakenByFeatId.set(fid, [i])
    }

    const validPrefixSlotsPerUnpinned: number[][] = unpinnedIndices.map((tIdx) => {
      const def = featMap.get(takenFeatIds[tIdx])
      const valid: number[] = []
      for (let sIdx = 0; sIdx < prefixSlots.length; sIdx++) {
        if (usedPrefixSlot[sIdx]) continue
        const sl = prefixSlots[sIdx]
        if (def) {
          const err = checkPrefixFeatFitsSlot(
            def,
            sl,
            babAt,
            classCountsAt,
            seenClassesAt,
            config,
            skillTomeMap,
          )
          if (err) continue
        } else if (sl.pool !== 'any') {
          continue
        }
        valid.push(sIdx)
      }
      // Prefer class bonus slots first, then earliest level
      valid.sort((a, b) => {
        const poolA = prefixSlots[a].pool === 'any' ? 1 : 0
        const poolB = prefixSlots[b].pool === 'any' ? 1 : 0
        if (poolA !== poolB) return poolA - poolB
        if (prefixSlots[a].level !== prefixSlots[b].level) {
          return prefixSlots[a].level - prefixSlots[b].level
        }
        return a - b
      })
      return valid
    })

    const canAllUnpinnedFit = validPrefixSlotsPerUnpinned.every((v) => v.length > 0)
    let legalPrefixSolved = false
    const btPlaced = placedSlotByIdx.slice()
    const btUsed = usedPrefixSlot.slice()

    const checkPrefixPrereqOrder = (tIdx: number, candSlotIdx: number): boolean => {
      const def = featMap.get(takenFeatIds[tIdx])
      const candOrd = prefixOrderVal(candSlotIdx)
      const candLv = prefixSlots[candSlotIdx].level
      if (def?.prereqFeats) {
        for (const prereqId of def.prereqFeats) {
          const autoLv = autoGrantLevelByFeat.get(prereqId)
          if (autoLv !== undefined && autoLv <= candLv) continue
          const pIndices = pinnedTakenByFeatId.get(prereqId)
          if (!pIndices || pIndices.length === 0) return false
          const ok = pIndices.some(
            (pIdx) => btPlaced[pIdx] === -1 || prefixOrderVal(btPlaced[pIdx]) < candOrd,
          )
          if (!ok) return false
        }
      }
      // Also check any already-placed taken feat that depends on this feat
      const myFid = takenFeatIds[tIdx]
      for (let otherIdx = 0; otherIdx < takenFeatIds.length; otherIdx++) {
        if (otherIdx === tIdx || btPlaced[otherIdx] === -1) continue
        const otherDef = featMap.get(takenFeatIds[otherIdx])
        if (!otherDef?.prereqFeats?.includes(myFid)) continue
        const otherLv = prefixSlots[btPlaced[otherIdx]].level
        const autoLv = autoGrantLevelByFeat.get(myFid)
        if (autoLv !== undefined && autoLv <= otherLv) continue
        const otherOrd = prefixOrderVal(btPlaced[otherIdx])
        const myGroup = pinnedTakenByFeatId.get(myFid) ?? []
        const hasEarlier = myGroup.some(
          (gIdx) =>
            gIdx !== tIdx && btPlaced[gIdx] !== -1 && prefixOrderVal(btPlaced[gIdx]) < otherOrd,
        )
        if (!hasEarlier && candOrd >= otherOrd) return false
      }
      return true
    }

    // Check pinned taken feats against each other
    for (let i = 0; i < takenFeatIds.length; i++) {
      if (placedSlotByIdx[i] === -1) continue
      if (!checkPrefixPrereqOrder(i, placedSlotByIdx[i])) {
        const def = featMap.get(takenFeatIds[i])
        return infeasible(
          slots,
          `${def?.name ?? takenFeatIds[i]} violates prerequisite ordering in Lv 1–${completedLv}.`,
        )
      }
    }

    if (canAllUnpinnedFit) {
      const btOrder = unpinnedIndices
        .map((tIdx, uPos) => ({ tIdx, uPos }))
        .sort((a, b) => validPrefixSlotsPerUnpinned[a.uPos].length - validPrefixSlotsPerUnpinned[b.uPos].length)

      let btNodes = 0
      const btSolve = (pos: number): boolean => {
        if (btNodes++ > 4000) return false
        if (pos === btOrder.length) return true
        const { tIdx, uPos } = btOrder[pos]
        for (const sIdx of validPrefixSlotsPerUnpinned[uPos]) {
          if (btUsed[sIdx]) continue
          if (!checkPrefixPrereqOrder(tIdx, sIdx)) continue
          btUsed[sIdx] = 1
          btPlaced[tIdx] = sIdx
          if (btSolve(pos + 1)) return true
          btPlaced[tIdx] = -1
          btUsed[sIdx] = 0
        }
        return false
      }

      if (btSolve(0)) {
        legalPrefixSolved = true
        for (let i = 0; i < takenFeatIds.length; i++) {
          placedSlotByIdx[i] = btPlaced[i]
        }
      }
    }

    if (!legalPrefixSolved) {
      prefixFeatsValid = false
      prefixFailureReason = `Some already-taken feats cannot satisfy all prerequisites in this Lv 1–${completedLv} class order.`
      // Best-effort fallback for unpinned taken feats so the user is not locked out before reordering
      for (const i of unpinnedIndices) {
        const def = featMap.get(takenFeatIds[i])
        if (!def?.bonusPools || def.bonusPools.length === 0) continue
        const matchIdx = prefixSlots.findIndex(
          (sl, sIdx) =>
            !usedPrefixSlot[sIdx] &&
            sl.pool !== 'any' &&
            def.bonusPools!.includes(sl.pool),
        )
        if (matchIdx !== -1) {
          usedPrefixSlot[matchIdx] = 1
          placedSlotByIdx[i] = matchIdx
        }
      }
      for (const i of unpinnedIndices) {
        if (placedSlotByIdx[i] !== -1) continue
        const def = featMap.get(takenFeatIds[i])
        const matchIdx = prefixSlots.findIndex(
          (sl, sIdx) =>
            !usedPrefixSlot[sIdx] &&
            (sl.pool === 'any' || (def?.bonusPools?.includes(sl.pool) ?? false)),
        )
        if (matchIdx !== -1) {
          usedPrefixSlot[matchIdx] = 1
          placedSlotByIdx[i] = matchIdx
        }
      }
    }

    for (let i = 0; i < takenFeatIds.length; i++) {
      const fid = takenFeatIds[i]
      const def = featMap.get(fid)
      const sIdx = placedSlotByIdx[i]
      if (sIdx !== -1) {
        const sl = prefixSlots[sIdx]
        takenAssignments.push({
          featId: fid,
          featName: def?.name ?? fid,
          level: sl.level,
          slotIndex: sl.slotIndex,
          pool: sl.pool,
          sourceLabel: sl.sourceLabel,
          isAutoGranted: false,
          isAlreadyTaken: true,
          takenIndex: i,
        })
      } else {
        takenAssignments.push({
          featId: fid,
          featName: def?.name ?? fid,
          level: completedLv,
          slotIndex: -100 - i,
          pool: 'any',
          sourceLabel: `Lv 1–${completedLv}`,
          isAutoGranted: false,
          isAlreadyTaken: true,
          takenIndex: i,
        })
      }
    }
  }

  if (config.requiredFeats.length === 0) {
    return {
      feasible: true,
      assignments: [...autoGranted, ...takenAssignments],
      slots,
      requiredSkillFloors: [],
      prefixFeatsValid,
      ...(prefixFailureReason ? { prefixFailureReason } : {}),
    }
  }

  // Track auto-granted and already-taken feats and the level they unlock
  const autoLevelByFeat = new Map<string, number>(autoGrantLevelByFeat)
  const takenRemaining = new Map<string, number>()
  for (let i = 0; i < takenFeatIds.length; i++) {
    const fid = takenFeatIds[i]
    takenRemaining.set(fid, (takenRemaining.get(fid) ?? 0) + 1)
    const placedLv = takenAssignments[i]?.level ?? completedLv
    const prev = autoLevelByFeat.get(fid)
    if (prev === undefined || placedLv < prev) {
      autoLevelByFeat.set(fid, placedLv)
    }
  }

  // Enforce Dragonmark, Warforged Body, Combat Style & repeatable/maxRepeats rules
  let dragonmarkCount = 0
  let bodyFeatCount = 0
  let combatStyleCount = 0
  const featCounts = new Map<string, number>()
  const countFeatDef = (featId: string): string | null => {
    const def = featMap.get(featId)
    if (!def) return null
    const count = (featCounts.get(def.id) ?? 0) + 1
    featCounts.set(def.id, count)
    if (!def.repeatable && count > 1) {
      return `${def.name} cannot be taken more than once.`
    }
    if (def.repeatable && def.maxRepeats && count > def.maxRepeats) {
      return `${def.name} can be taken at most ${def.maxRepeats} times.`
    }
    if (def.mutuallyExclusiveGroup === 'dragonmark') dragonmarkCount += 1
    if (def.mutuallyExclusiveGroup === 'warforged_body') bodyFeatCount += 1
    if (def.mutuallyExclusiveGroup === 'combat_style') combatStyleCount += 1
    return null
  }
  for (const entry of config.requiredFeats) {
    const err = countFeatDef(entry.featId)
    if (err) return infeasible(slots, err)
  }
  // Also count extra taken feats not already in requiredFeats
  const extraTakenCheck = new Map<string, number>()
  for (const entry of config.requiredFeats) {
    extraTakenCheck.set(entry.featId, (extraTakenCheck.get(entry.featId) ?? 0) + 1)
  }
  for (const fid of takenFeatIds) {
    const inReq = extraTakenCheck.get(fid) ?? 0
    if (inReq > 0) {
      extraTakenCheck.set(fid, inReq - 1)
      continue
    }
    const err = countFeatDef(fid)
    if (err) return infeasible(slots, err)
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

  // Filter out required feats already taken in Mid-TR or auto-granted (if not pinned)
  const toAssign: Array<{
    entryIdx: number
    featId: string
    def: DdoFeatDef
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
    const remTaken = takenRemaining.get(entry.featId) ?? 0
    if (remTaken > 0) {
      takenRemaining.set(entry.featId, remTaken - 1)
      const match = takenAssignments.find((ta) => ta.featId === entry.featId && ta.reqIndex === undefined)
      if (match) match.reqIndex = i
      continue
    }
    const autoLv = autoGrantLevelByFeat.get(entry.featId)
    if (autoLv !== undefined && !entry.pinLevel) {
      continue
    }
    toAssign.push({
      entryIdx: i,
      featId: entry.featId,
      def,
      pinLevel: entry.pinLevel,
      pinSlotIndex: entry.pinSlotIndex,
    })
  }

  const assignableSlots = completedLv > 0 ? slots.filter((s) => s.level > completedLv) : slots
  if (toAssign.length > assignableSlots.length) {
    return {
      feasible: false,
      assignments: [],
      slots,
      requiredSkillFloors: [],
      failureReason:
        completedLv > 0
          ? `Requires ${toAssign.length} remaining feats in Lv ${completedLv + 1}–20, but only ${assignableSlots.length} feat slots remain (mark feats you already took in Resume Mid-TR).`
          : `Requires ${toAssign.length} selectable feats, but only ${slots.length} feat slots are available.`,
    }
  }

  // Compute valid slot indices for each feat (ignoring prereq ordering for now)
  const validSlotsForFeat: number[][] = toAssign.map((item) => {
    const def = item.def
    const valid: number[] = []
    for (let sIdx = 0; sIdx < slots.length; sIdx++) {
      const slot = slots[sIdx]
      const lv = slot.level
      if (completedLv > 0 && lv <= completedLv) continue
      if (item.pinLevel !== undefined && lv !== item.pinLevel) continue
      if (item.pinLevel !== undefined && item.pinSlotIndex !== undefined && slot.slotIndex !== item.pinSlotIndex) {
        continue
      }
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
  const assignments: AssignedFeat[] = [...autoGranted, ...takenAssignments]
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
    prefixFeatsValid,
    ...(prefixFailureReason ? { prefixFailureReason } : {}),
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

  const completedLv = config.currentProgress?.currentLevel ?? 0
  const takenFeatIds = completedLv > 0 ? (config.currentProgress?.takenFeatIds ?? []) : []
  const diagTakenRemaining = new Map<string, number>()
  for (const fid of takenFeatIds) {
    diagTakenRemaining.set(fid, (diagTakenRemaining.get(fid) ?? 0) + 1)
  }

  const selectableRequired = config.requiredFeats.filter((f) => {
    const rem = diagTakenRemaining.get(f.featId) ?? 0
    if (rem > 0) {
      diagTakenRemaining.set(f.featId, rem - 1)
      return false
    }
    return !autoFeatIds.has(f.featId)
  })
  if (completedLv > 0) {
    const prefix = buildLockedPrefixFromProgress(config)
    const { slots: prefixSlots } = getFeatSlotsForSequence(
      [...prefix, ...Array.from({ length: 20 - prefix.length }, () => activeSplit[0]?.classId ?? 'fighter')],
      config,
    )
    const usedSlotsCount = prefixSlots.filter((s) => s.level <= completedLv).length
    const remainingSlots = Math.max(0, totalSlots - usedSlotsCount)
    if (selectableRequired.length > remainingSlots) {
      issues.push(
        `Requires ${selectableRequired.length} remaining feats in Lv ${completedLv + 1}–20, but only ${remainingSlots} selectable feat slots remain (mark already-taken feats in Resume Mid-TR).`,
      )
    }
  } else if (selectableRequired.length > totalSlots) {
    issues.push(
      `Selected ${selectableRequired.length} feats, but this split only grants ${totalSlots} selectable heroic feat slots.`,
    )
  }

  const selectedIds = new Set([
    ...config.requiredFeats.map((f) => f.featId),
    ...autoFeatIds,
    ...takenFeatIds,
  ])

  let dragonmarkCount = 0
  let bodyFeatCount = 0
  let combatStyleCount = 0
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
    if (def.mutuallyExclusiveGroup === 'combat_style') combatStyleCount += 1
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
        const maxAb = getAbilityScoreAtLevel(config, ab as AbilityId, 20)
        if (maxAb < req) {
          issues.push(
            `${def.name} requires ${ABILITY_LABELS[ab as AbilityId]} ${req}, but your ${ABILITY_LABELS[ab as AbilityId]} only reaches ${maxAb} by Lv 20.`,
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
      const effLv = entry.pinLevel ?? 20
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
  if (combatStyleCount > 1) {
    issues.push('Combat styles (Two Handed, Two Weapon, and Single Weapon Fighting) are mutually exclusive.')
  }

  if (issues.length === 0) {
    issues.push(
      'No 1–20 class order satisfies all feat slot pools, BAB timings, and prerequisite orderings simultaneously (try relaxing a pinned level or feat pin).',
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
    const completedLv = config.currentProgress?.currentLevel ?? 0
    const baseline =
      completedLv > 0 && slot.level <= completedLv
        ? config.currentProgress?.currentSkillHalfRanks
        : undefined
    const trackedSkillIds = baseline
      ? new Set(config.skillPriorities.map((p) => p.skillId))
      : null
    for (const [sid, req] of Object.entries(def.minSkills)) {
      if (req === undefined) continue
      const capHalf = getMaxHalfRanksAtLevel(sid as SkillId, seen, slot.level)
      const tome = getActiveSkillTomeBonus(skillTomeMap.get(sid as SkillId) ?? 0, slot.level)
      if (Math.floor(capHalf / 2) + tome < req) {
        return `Requires ${req} ranks of ${SKILL_MAP[sid as SkillId].name}`
      }
      if (baseline && trackedSkillIds?.has(sid as SkillId)) {
        const actualHalf = baseline[sid as SkillId] ?? 0
        if (Math.floor(actualHalf / 2) + tome < req) {
          return `Requires ${req} ranks of ${SKILL_MAP[sid as SkillId].name} (current baseline has ${actualHalf / 2})`
        }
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

  const completedLv = config.currentProgress?.currentLevel ?? 0
  if (completedLv > 0) {
    const sourceIsCompleted = sourceSlot.level <= completedLv
    const targetIsCompleted = targetSlot.level <= completedLv
    if (sourceIsCompleted !== targetIsCompleted) {
      return {
        allowed: false,
        mode: 'invalid',
        reason: `Cannot move feats across the Lv ${completedLv} Mid-TR boundary (edit Resume Mid-TR to change taken feats)`,
      }
    }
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
      if (f.isAutoGranted || f.slotIndex < 0) {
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
    const selectable = row.feats.filter((f) => !f.isAutoGranted && f.slotIndex >= 0)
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
