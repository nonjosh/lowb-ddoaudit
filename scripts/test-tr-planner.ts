import assert from 'node:assert/strict'

import {
  decodeTrPlanConfig,
  encodeTrPlanConfig,
  sanitizeTrPlannerConfig,
} from '../src/domains/trPlanner/configCodec'
import { isRangeFullyCollapsed, mergeLevelRanges, subtractLevelRange } from '../src/domains/trPlanner/planExport'
import {
  DDO_RACES,
  DEFAULT_ABILITY_TOMES,
  DEFAULT_STARTING_ABILITIES,
  DEFAULT_TR_PLANNER_CONFIG,
  RACE_MAP,
  SKILL_MAP,
  getAbilityScoreAtLevel,
  getActiveSkillTomeBonus,
  getActiveTomeBonusForLevelUp,
  getBabFromClassCounts,
  getMaxHalfRanksAtLevel,
  getSkillPointsAtLevel,
  isClassSkill,
  isTrapCapableClass,
  makeUniformLevelUps,
  validateConfig,
} from '../src/domains/trPlanner/ddoData'
import { DDO_LEGENDARY_FEATS } from '../src/domains/trPlanner/epicFeatData'
import {
  DDO_ALL_FEATS,
  DDO_HEROIC_FEATS,
  getAllFeatsMap,
  getDependentFeatIndicesOnRemove,
  getPrerequisiteChain,
} from '../src/domains/trPlanner/featData'
import {
  assignFeatsToSequence,
  diagnoseFeatInfeasibility,
  evaluateAllFeatSlotDrops,
  evaluateFeatSlotDrop,
  isEpicPlanningActive,
} from '../src/domains/trPlanner/featSolver'
import { evaluateClassLevelSwaps, optimizeTrPlan } from '../src/domains/trPlanner/skillSolver'
import type { ClassId, SkillId, TrPlanResult, TrPlannerConfig } from '../src/domains/trPlanner/types'

const CFG_DWARF_1TUMBLE: TrPlannerConfig = DEFAULT_TR_PLANNER_CONFIG

const CFG_DWARF_10TUMBLE: TrPlannerConfig = {
  ...DEFAULT_TR_PLANNER_CONFIG,
  skillPriorities: [
    { skillId: 'intimidate', targetRank: 'max' },
    { skillId: 'search', targetRank: 'max' },
    { skillId: 'disable_device', targetRank: 'max' },
    { skillId: 'jump', targetRank: 'max' },
    { skillId: 'umd', targetRank: 'max' },
    { skillId: 'tumble', targetRank: 10 },
    { skillId: 'open_lock', targetRank: 'max' },
  ],
}

const CFG_HUMAN_WIZ_ROG: TrPlannerConfig = {
  raceId: 'human',
  startingAbilities: { str: 8, dex: 12, con: 16, int: 18, wis: 8, cha: 8 },
  abilityTomes: { ...DEFAULT_ABILITY_TOMES, int: 8 },
  levelUpAbilities: makeUniformLevelUps('int'),
  classSplit: [
    { classId: 'wizard', levels: 18 },
    { classId: 'rogue', levels: 2 },
  ],
  skillPriorities: [
    { skillId: 'tumble', targetRank: 1 },
    { skillId: 'spellcraft', targetRank: 'max' },
    { skillId: 'concentration', targetRank: 'max' },
    { skillId: 'search', targetRank: 'max' },
    { skillId: 'disable_device', targetRank: 'max' },
    { skillId: 'umd', targetRank: 'max' },
    { skillId: 'spot', targetRank: 'max' },
    { skillId: 'open_lock', targetRank: 'max' },
    { skillId: 'jump', targetRank: 'max' },
  ],
  pinnedLevels: {},
  requiredFeats: [],
  customFeats: [],
}

const CFG_DWARF_THF_FEATS: TrPlannerConfig = {
  ...CFG_DWARF_10TUMBLE,
  startingAbilities: { str: 16, dex: 10, con: 16, int: 12, wis: 8, cha: 12 },
  levelUpAbilities: makeUniformLevelUps('str'),
  requiredFeats: [
    { featId: 'power_attack' },
    { featId: 'thf' },
    { featId: 'ithf' },
    { featId: 'gthf' },
    { featId: 'ic_slashing' },
    { featId: 'quicken' },
    { featId: 'maximize' },
    { featId: 'insightful_reflexes' },
  ],
}

const CFG_DWARF_SHIELD_DM: TrPlannerConfig = {
  ...CFG_DWARF_10TUMBLE,
  startingAbilities: { str: 14, dex: 10, con: 18, int: 12, wis: 8, cha: 12 },
  requiredFeats: [
    { featId: 'dm_warding' },
    { featId: 'shield_mastery' },
    { featId: 'ism' },
    { featId: 'shield_deflection' },
    { featId: 'gsm' },
    { featId: 'quicken' },
    { featId: 'maximize' },
    { featId: 'insightful_reflexes' },
  ],
}

function assertPlanInvariants(config: TrPlannerConfig, result: TrPlanResult, label: string) {
  assert.equal(result.feasible, true, `[${label}] expected feasible plan`)
  assert.equal(result.sequence.length, 20, `[${label}] sequence length must be 20`)
  assert.equal(result.rows.length, 20, `[${label}] rows length must be 20`)

  // Verify class counts match split
  const counts = new Map<ClassId, number>()
  for (const c of result.sequence) counts.set(c, (counts.get(c) ?? 0) + 1)
  for (const entry of config.classSplit) {
    assert.equal(counts.get(entry.classId) ?? 0, entry.levels, `[${label}] class count mismatch for ${entry.classId}`)
  }

  // Verify per-level skill points, integer spends, caps, and trap-class lock
  const seen = new Set<ClassId>()
  const runningHalf = new Map<SkillId, number>()
  for (let lv = 0; lv < 20; lv++) {
    const row = result.rows[lv]
    const cls = row.classId
    seen.add(cls)
    const expectedPts = getSkillPointsAtLevel(config, cls, lv + 1)
    assert.equal(row.skillPointsGranted, expectedPts, `[${label}] Lv ${lv + 1} pts mismatch`)

    let spentSum = 0
    let hasTrap = false
    for (const c of seen) {
      if (isTrapCapableClass(c)) hasTrap = true
    }

    for (const item of config.skillPriorities) {
      const sid = item.skillId
      const sp = row.skillSpends[sid]
      assert.ok(sp, `[${label}] missing spend for ${sid} at Lv ${lv + 1}`)
      assert.ok(Number.isInteger(sp.pointsSpent) && sp.pointsSpent >= 0, `[${label}] non-integer spend`)
      spentSum += sp.pointsSpent

      if (SKILL_MAP[sid].trapClassOnly && !hasTrap) {
        assert.equal(sp.pointsSpent, 0, `[${label}] trap skill ${sid} spent before trap class at Lv ${lv + 1}`)
      }
      const gain = SKILL_MAP[sid].trapClassOnly && !hasTrap ? 0 : isClassSkill(cls, sid) ? 2 : 1
      const nextHalf = (runningHalf.get(sid) ?? 0) + sp.pointsSpent * gain
      runningHalf.set(sid, nextHalf)
      assert.equal(sp.cumulativeHalf, nextHalf, `[${label}] cumulativeHalf mismatch for ${sid} at Lv ${lv + 1}`)

      const cap = getMaxHalfRanksAtLevel(sid, seen, lv + 1)
      assert.ok(nextHalf <= cap, `[${label}] ${sid} exceeded cap at Lv ${lv + 1}: ${nextHalf} > ${cap}`)
    }

    assert.equal(spentSum + row.sparePoints, expectedPts, `[${label}] Lv ${lv + 1} spent + spare !== granted`)
  }
}

function getAchieved(result: TrPlanResult, skillId: SkillId): number {
  const row = result.summaries.find((s) => s.skillId === skillId)
  return row ? row.achievedEffective : 0
}

function runPhase1Tests() {
  // 1. Dwarf 15 Arti / 4 Pal / 1 Wiz (1 Tumble)
  const p1 = CFG_DWARF_1TUMBLE
  const r1 = optimizeTrPlan(p1)
  assertPlanInvariants(p1, r1, 'Dwarf 15/4/1 (1 Tumble)')
  assert.equal(r1.totalPointsGranted, 144, 'Dwarf 15/4/1 total skill points must be 144')
  assert.equal(getAchieved(r1, 'tumble'), 1, 'Dwarf 15/4/1 tumble')
  assert.equal(getAchieved(r1, 'intimidate'), 23, 'Dwarf 15/4/1 intimidate')
  assert.equal(getAchieved(r1, 'search'), 23, 'Dwarf 15/4/1 search')
  assert.equal(getAchieved(r1, 'disable_device'), 23, 'Dwarf 15/4/1 disable_device')
  assert.equal(getAchieved(r1, 'jump'), 11, 'Dwarf 15/4/1 jump')
  assert.equal(getAchieved(r1, 'umd'), 23, 'Dwarf 15/4/1 umd')
  assert.equal(getAchieved(r1, 'open_lock'), 23, 'Dwarf 15/4/1 open_lock (proven max = 23)')
  console.log(`PASS Dwarf 15/4/1 (1 Tumble): 23/23/23/11/23/23/1 + ${r1.totalSparePoints} spare (${r1.elapsedMs}ms)`)

  // 2. Dwarf 15 Arti / 4 Pal / 1 Wiz (10 Tumble)
  const p2 = CFG_DWARF_10TUMBLE
  const r2 = optimizeTrPlan(p2)
  assertPlanInvariants(p2, r2, 'Dwarf 15/4/1 (10 Tumble)')
  assert.equal(r2.totalPointsGranted, 144)
  assert.equal(getAchieved(r2, 'intimidate'), 23)
  assert.equal(getAchieved(r2, 'search'), 23)
  assert.equal(getAchieved(r2, 'disable_device'), 23)
  assert.equal(getAchieved(r2, 'jump'), 11)
  assert.equal(getAchieved(r2, 'umd'), 23)
  assert.equal(getAchieved(r2, 'tumble'), 10)
  assert.equal(getAchieved(r2, 'open_lock'), 8, 'Dwarf 15/4/1 (10 Tumble) open_lock (proven max = 8)')
  console.log(`PASS Dwarf 15/4/1 (10 Tumble): 23/23/23/11/23/10/8 (${r2.elapsedMs}ms)`)

  // 3. Human 18 Wiz / 2 Rog (bonus skill pts + INT level-ups at 4/8/12/16)
  const p3 = CFG_HUMAN_WIZ_ROG
  const r3 = optimizeTrPlan(p3)
  assertPlanInvariants(p3, r3, 'Human 18 Wiz / 2 Rog')
  assert.equal(r3.sequence[0], 'rogue', 'Rogue must be taken at Level 1 for x4 skill points')
  console.log(`PASS Human 18 Wiz / 2 Rog: ${r3.totalPointsGranted} pts, ${r3.totalEffectiveRanks} eff ranks (${r3.elapsedMs}ms)`)

  // 5. Multiclass BAB floor-first verification
  assert.equal(getBabFromClassCounts({ rogue: 1, bard: 1, sorcerer: 1 }), 0, 'floor(0.75)+floor(0.75)+floor(0.5) = 0')
  assert.equal(getBabFromClassCounts({ artificer: 15, paladin: 4, wizard: 1 }), 15, 'floor(11.25)+4+floor(0.5) = 15')

  // 6. Iconic forced L1 (Bladeforged = Paladin 1)
  const iconicCfg: TrPlannerConfig = {
    raceId: 'bladeforged',
    startingAbilities: { ...DEFAULT_STARTING_ABILITIES, int: 12 },
    abilityTomes: { ...DEFAULT_ABILITY_TOMES, int: 8 },
    levelUpAbilities: makeUniformLevelUps('str'),
    classSplit: [
      { classId: 'paladin', levels: 18 },
      { classId: 'rogue', levels: 2 },
    ],
    skillPriorities: [
      { skillId: 'intimidate', targetRank: 'max' },
      { skillId: 'umd', targetRank: 'max' },
    ],
    pinnedLevels: {},
    requiredFeats: [],
    customFeats: [],
  }
  const rIconic = optimizeTrPlan(iconicCfg)
  assertPlanInvariants(iconicCfg, rIconic, 'Bladeforged Iconic')
  assert.equal(rIconic.sequence[0], 'paladin', 'Bladeforged must start Paladin at Lv 1')
  console.log(`PASS Bladeforged Iconic: Lv 1 = ${rIconic.sequence[0]} (${rIconic.elapsedMs}ms)`)

  console.log('ALL PHASE 1 TESTS PASSED!')
}

function runPhase2Tests() {
  // 1. Joint Skill + BAB-gated Feat optimization (Dwarf 15 Arti / 4 Pal / 1 Wiz — THF + Feats)
  const rThf = optimizeTrPlan(CFG_DWARF_THF_FEATS, assignFeatsToSequence)
  assertPlanInvariants(CFG_DWARF_THF_FEATS, rThf, 'Phase 2 THF + Feats')
  assert.ok(rThf.featAssignment?.feasible, 'THF feat assignment must be feasible')
  const assignedMap = new Map(rThf.featAssignment!.assignments.map((f) => [f.featId, f]))
  assert.ok(assignedMap.has('gthf'), 'GTHF must be assigned')
  const gthfRow = rThf.rows[assignedMap.get('gthf')!.level - 1]
  assert.ok(gthfRow.bab >= 11, `GTHF requires BAB >= 11, got ${gthfRow.bab} at Lv ${gthfRow.level}`)
  const icRow = rThf.rows[assignedMap.get('ic_slashing')!.level - 1]
  assert.ok(icRow.bab >= 8, `IC: Slashing requires BAB >= 8, got ${icRow.bab} at Lv ${icRow.level}`)
  assert.ok(
    assignedMap.get('thf')!.level <= assignedMap.get('ithf')!.level &&
      assignedMap.get('ithf')!.level <= assignedMap.get('gthf')!.level,
    'THF -> ITHF -> GTHF ordering must hold',
  )
  console.log(
    `PASS Phase 2 THF+Feats: GTHF@Lv${gthfRow.level}(BAB+${gthfRow.bab}), IC@Lv${icRow.level}(BAB+${icRow.bab}), effRanks=${rThf.totalEffectiveRanks} (${rThf.elapsedMs}ms)`,
  )

  // 2. SWF / ISWF / GSWF Balance skill-floor coupling
  const swfConfig: TrPlannerConfig = {
    ...CFG_DWARF_THF_FEATS,
    skillPriorities: [
      { skillId: 'intimidate', targetRank: 'max' },
      { skillId: 'search', targetRank: 'max' },
      { skillId: 'disable_device', targetRank: 'max' },
      { skillId: 'balance', targetRank: 'max' },
    ],
    requiredFeats: [
      { featId: 'swf' },
      { featId: 'iswf' },
      { featId: 'gswf' },
      { featId: 'ic_slashing' },
    ],
  }
  const rSwf = optimizeTrPlan(swfConfig, assignFeatsToSequence)
  assertPlanInvariants(swfConfig, rSwf, 'Phase 2 SWF Balance Coupling')
  const swfMap = new Map(rSwf.featAssignment!.assignments.map((f) => [f.featId, f]))
  const gswfLv = swfMap.get('gswf')!.level
  const balAtGswf = Math.floor(rSwf.rows[gswfLv - 1].skillSpends.balance.cumulativeHalf / 2)
  assert.ok(balAtGswf >= 7, `GSWF at Lv ${gswfLv} requires Balance >= 7, got ${balAtGswf}`)
  console.log(`PASS Phase 2 SWF Balance Coupling: GSWF@Lv${gswfLv} with Balance=${balAtGswf} (${rSwf.elapsedMs}ms)`)

  // 3. Infeasible feat diagnostics (20 Wizard cannot reach BAB 11 for GTHF)
  const badConfig: TrPlannerConfig = {
    ...CFG_DWARF_THF_FEATS,
    includeEpicLevels: false,
    startingAbilities: { str: 10, dex: 10, con: 14, int: 18, wis: 8, cha: 8 },
    abilityTomes: { str: 0, dex: 0, con: 0, int: 8, wis: 0, cha: 0 },
    classSplit: [{ classId: 'wizard', levels: 20 }],
    requiredFeats: [{ featId: 'thf' }, { featId: 'ithf' }, { featId: 'gthf' }],
  }
  const rBad = optimizeTrPlan(badConfig, assignFeatsToSequence)
  assert.equal(rBad.feasible, false, '20 Wizard must be infeasible for GTHF')
  const diag = diagnoseFeatInfeasibility(badConfig)
  assert.ok(diag.some((d) => d.includes('BAB +11')), 'Diagnostics must report BAB +11 shortfall')
  assert.ok(diag.some((d) => d.includes('STR 17')), 'Diagnostics must report STR 17 shortfall')
  console.log(`PASS Phase 2 Infeasible Diagnostics: ${diag.length} issues reported`)

  // 4. Dwarf Shield + Dragonmark (dm_warding, shield_deflection BAB 8, gsm BAB 13)
  const rDm = optimizeTrPlan(CFG_DWARF_SHIELD_DM, assignFeatsToSequence)
  assertPlanInvariants(CFG_DWARF_SHIELD_DM, rDm, 'Phase 2 Shield + Dragonmark')
  assert.ok(rDm.featAssignment?.feasible, 'Shield + Dragonmark must be feasible')
  const dmMap = new Map(rDm.featAssignment!.assignments.map((f) => [f.featId, f]))
  assert.ok(dmMap.has('dm_warding'), 'Least Dragonmark of Warding must be assigned')
  assert.ok(dmMap.has('shield_deflection'), 'Shield Deflection must be assigned')
  assert.ok(dmMap.has('gsm'), 'Greater Shield Mastery must be assigned')
  const gsmRow = rDm.rows[dmMap.get('gsm')!.level - 1]
  assert.ok(gsmRow.bab >= 13, `GSM requires BAB >= 13, got ${gsmRow.bab} at Lv ${gsmRow.level}`)
  const sdRow = rDm.rows[dmMap.get('shield_deflection')!.level - 1]
  assert.ok(sdRow.bab >= 8, `Shield Deflection requires BAB >= 8, got ${sdRow.bab} at Lv ${sdRow.level}`)
  console.log(
    `PASS Phase 2 Shield+Dragonmark: DM@Lv${dmMap.get('dm_warding')!.level}, SD@Lv${sdRow.level}(BAB+${sdRow.bab}), GSM@Lv${gsmRow.level}(BAB+${gsmRow.bab}) (${rDm.elapsedMs}ms)`,
  )

  // 5. Dragonmark race mismatch & mutual exclusion diagnostics
  const wrongRaceDm: TrPlannerConfig = {
    ...CFG_DWARF_SHIELD_DM,
    raceId: 'human',
    requiredFeats: [{ featId: 'dm_warding' }, { featId: 'dm_making' }],
  }
  const rWrongRace = optimizeTrPlan(wrongRaceDm, assignFeatsToSequence)
  assert.equal(rWrongRace.feasible, false, 'Dwarf Dragonmark on Human + 2 Dragonmarks must be infeasible')
  const dmDiag = diagnoseFeatInfeasibility(wrongRaceDm)
  assert.ok(dmDiag.some((d) => d.includes('Dwarf')), 'Must report Dwarf race requirement')
  assert.ok(dmDiag.some((d) => d.includes('one Dragonmark')), 'Must report 1 Dragonmark limit')
  console.log(`PASS Phase 2 Dragonmark Race & Exclusion Diagnostics: ${dmDiag.length} issues`)

  // 6. Feat pinLevel enforcement
  const pinnedFeatCfg: TrPlannerConfig = {
    ...CFG_DWARF_SHIELD_DM,
    requiredFeats: [
      { featId: 'dm_warding', pinLevel: 3 },
      { featId: 'shield_mastery', pinLevel: 1 },
      { featId: 'quicken' },
    ],
  }
  const rPinned = optimizeTrPlan(pinnedFeatCfg, assignFeatsToSequence)
  assertPlanInvariants(pinnedFeatCfg, rPinned, 'Phase 2 Feat pinLevel')
  const pinMap = new Map(rPinned.featAssignment!.assignments.map((f) => [f.featId, f]))
  assert.equal(pinMap.get('shield_mastery')!.level, 1, 'Shield Mastery pinned to Lv 1')
  assert.equal(pinMap.get('dm_warding')!.level, 3, 'Dragonmark of Warding pinned to Lv 3')
  console.log('PASS Phase 2 Feat pinLevel enforcement')

  // 7. Every built-in feat has a non-empty effect, and excludedRaces / warforged_body anti-requisites are enforced
  for (const f of DDO_HEROIC_FEATS) {
    assert.ok(f.effect && f.effect.trim().length > 0, `Feat ${f.id} is missing an effect description`)
  }
  const wfConstructCfg: TrPlannerConfig = {
    ...CFG_DWARF_SHIELD_DM,
    raceId: 'warforged',
    requiredFeats: [{ featId: 'construct_essence' }],
  }
  assert.equal(
    optimizeTrPlan(wfConstructCfg, assignFeatsToSequence).feasible,
    false,
    'Construct Essence must be rejected on Warforged',
  )
  assert.ok(
    diagnoseFeatInfeasibility(wfConstructCfg).some((d) => d.includes('cannot be taken by Warforged')),
    'Diagnostics must report Construct Essence Warforged exclusion',
  )

  const wfBothBodiesCfg: TrPlannerConfig = {
    ...CFG_DWARF_SHIELD_DM,
    raceId: 'warforged',
    requiredFeats: [{ featId: 'adamantine_body' }, { featId: 'mithral_body' }],
  }
  assert.equal(
    optimizeTrPlan(wfBothBodiesCfg, assignFeatsToSequence).feasible,
    false,
    'Adamantine + Mithral Body together must be rejected',
  )
  assert.ok(
    diagnoseFeatInfeasibility(wfBothBodiesCfg).some((d) => d.includes('Warforged Body')),
    'Diagnostics must report Warforged Body mutual exclusion',
  )

  const dwarfAdamantineCfg: TrPlannerConfig = {
    ...CFG_DWARF_SHIELD_DM,
    raceId: 'dwarf',
    requiredFeats: [{ featId: 'adamantine_body' }],
  }
  assert.equal(
    optimizeTrPlan(dwarfAdamantineCfg, assignFeatsToSequence).feasible,
    false,
    'Adamantine Body must be rejected on Dwarf',
  )
  console.log('PASS Phase 2 Feat effects & anti-requisite rules')

  // 8. pinSlotIndex & evaluateFeatSlotDrop (green/red availability + bidirectional swap + prereq order)
  const featMap = getAllFeatsMap()
  const thfRows = rThf.rows
  const thfFeat = rThf.featAssignment!.assignments.find((f) => f.featId === 'thf')!
  const ithfFeat = rThf.featAssignment!.assignments.find((f) => f.featId === 'ithf')!
  const icFeat = rThf.featAssignment!.assignments.find((f) => f.featId === 'ic_slashing')!
  const thfSlot = thfRows[thfFeat.level - 1].availableFeatSlots.find((s) => s.slotIndex === thfFeat.slotIndex)!
  const ithfSlot = thfRows[ithfFeat.level - 1].availableFeatSlots.find((s) => s.slotIndex === ithfFeat.slotIndex)!
  const icSlot = thfRows[icFeat.level - 1].availableFeatSlots.find((s) => s.slotIndex === icFeat.slotIndex)!

  // Cannot swap THF with ITHF (breaks prereq order + BAB)
  const badPrereqSwap = evaluateFeatSlotDrop(thfFeat, thfSlot, ithfSlot, ithfFeat, thfRows, CFG_DWARF_THF_FEATS, featMap)
  assert.equal(badPrereqSwap.allowed, false, 'Swapping THF and ITHF must be invalid (red)')

  // Cannot move Improved Critical (BAB +8) to Lv 1 (BAB +0)
  const lv1Slot = thfRows[0].availableFeatSlots[0]
  const lv1Feat = thfRows[0].feats.find((f) => !f.isAutoGranted && f.slotIndex === lv1Slot.slotIndex)
  const badBabDrop = evaluateFeatSlotDrop(icFeat, icSlot, lv1Slot, lv1Feat, thfRows, CFG_DWARF_THF_FEATS, featMap)
  assert.equal(badBabDrop.allowed, false, 'Moving IC: Slashing to Lv 1 must be invalid (red)')

  // Moving a feat to an eligible empty slot is allowed (green)
  const openSlotRow = thfRows.find((r) =>
    r.level >= 15 && r.availableFeatSlots.some((s) => s.pool === 'any' && !r.feats.some((f) => !f.isAutoGranted && f.slotIndex === s.slotIndex)),
  )
  if (openSlotRow) {
    const openSlot = openSlotRow.availableFeatSlots.find(
      (s) => s.pool === 'any' && !openSlotRow.feats.some((f) => !f.isAutoGranted && f.slotIndex === s.slotIndex),
    )!
    const goodMove = evaluateFeatSlotDrop(icFeat, icSlot, openSlot, undefined, thfRows, CFG_DWARF_THF_FEATS, featMap)
    assert.equal(goodMove.allowed, true, 'Moving IC: Slashing to open General slot at Lv >= 15 must be allowed (green)')
    assert.equal(goodMove.mode, 'move')
  }

  // pinSlotIndex enforcement on a Human Lv 1 (2 slots: General=0, Human Bonus=1)
  const humanSlotPinCfg: TrPlannerConfig = {
    ...CFG_HUMAN_WIZ_ROG,
    requiredFeats: [{ featId: 'quicken', pinLevel: 1, pinSlotIndex: 1 }],
  }
  const rSlotPin = optimizeTrPlan(humanSlotPinCfg, assignFeatsToSequence)
  assert.equal(rSlotPin.feasible, true, 'Human Lv 1 slotIndex=1 pin must be feasible')
  const quickenAssigned = rSlotPin.featAssignment!.assignments.find((f) => f.featId === 'quicken')!
  assert.equal(quickenAssigned.level, 1)
  assert.equal(quickenAssigned.slotIndex, 1, 'Quicken must be placed specifically in slotIndex 1')
  console.log('PASS Phase 2 Slot-level pinning & drag-and-drop availability rules')

  // 9. getPrerequisiteChain transitive ordering
  assert.deepEqual(
    getPrerequisiteChain('gsm', featMap),
    ['shield_mastery', 'ism'],
    'GSM prereq chain must be [shield_mastery, ism]',
  )
  assert.deepEqual(
    getPrerequisiteChain('gthf', featMap),
    ['thf', 'ithf'],
    'GTHF prereq chain must be [thf, ithf]',
  )

  // 10. evaluateClassLevelSwaps & preferredSequence preservation (including skill-loss swap_warn)
  const p1Res = optimizeTrPlan(CFG_DWARF_1TUMBLE, assignFeatsToSequence)
  const swapMap = evaluateClassLevelSwaps(2, p1Res, CFG_DWARF_1TUMBLE, assignFeatsToSequence)
  const validSwap = Array.from(swapMap.entries()).find(([, ev]) => ev.mode === 'swap')
  assert.ok(validSwap, 'Dwarf 15/4/1 must have at least one valid skill-preserving class swap from Lv 2')
  const [targetLv, swapEv] = validSwap!
  const pinnedAfterSwap = optimizeTrPlan(
    {
      ...CFG_DWARF_1TUMBLE,
      pinnedLevels: {
        2: swapEv.swappedSeq![1],
        [targetLv]: swapEv.swappedSeq![targetLv - 1],
      },
    },
    assignFeatsToSequence,
    { preferredSequence: swapEv.swappedSeq },
  )
  assert.equal(pinnedAfterSwap.feasible, true, 'Swapped class sequence must remain feasible')
  assert.equal(
    pinnedAfterSwap.totalEffectiveRanks,
    p1Res.totalEffectiveRanks,
    'Swapped class sequence must preserve total effective ranks',
  )
  assert.deepEqual(
    pinnedAfterSwap.sequence,
    swapEv.swappedSeq,
    'preferredSequence must keep the exact swapped sequence when optimal',
  )

  // Skill-reducing swap (e.g. moving Lv 1 Artificer away from Lv 1) must be allowed with mode 'swap_warn'
  const lv1SwapMap = evaluateClassLevelSwaps(1, p1Res, CFG_DWARF_1TUMBLE, assignFeatsToSequence)
  const warnSwap = Array.from(lv1SwapMap.entries()).find(([, ev]) => ev.mode === 'swap_warn')
  assert.ok(warnSwap, 'Swapping Lv 1 Artificer with a lower-skill-point class must produce swap_warn')
  const [warnTargetLv, warnEv] = warnSwap!
  assert.equal(warnEv.allowed, true, 'swap_warn must still be allowed to drop')
  assert.ok((warnEv.effectiveRankDelta ?? 0) < 0, 'swap_warn must report negative effectiveRankDelta')
  assert.ok(warnEv.reason.length > 0, 'swap_warn must include a warning reason')
  const afterWarnSwap = optimizeTrPlan(
    {
      ...CFG_DWARF_1TUMBLE,
      pinnedLevels: {
        1: warnEv.swappedSeq![0],
        [warnTargetLv]: warnEv.swappedSeq![warnTargetLv - 1],
      },
    },
    assignFeatsToSequence,
    { preferredSequence: warnEv.swappedSeq },
  )
  assert.equal(afterWarnSwap.feasible, true, 'Skill-loss swapped sequence must remain feasible')
  assert.deepEqual(afterWarnSwap.sequence, warnEv.swappedSeq, 'preferredSequence must honor skill-loss swap')

  // Swapping onto an already-pinned non-Iconic target level must be allowed and update the pin,
  // and re-optimizing without preferredSequence must still keep the dropped class pinned at toLevel
  const pinnedTargetCfg: TrPlannerConfig = {
    ...CFG_DWARF_1TUMBLE,
    pinnedLevels: {
      1: warnEv.swappedSeq![0],
      [warnTargetLv]: warnEv.swappedSeq![warnTargetLv - 1],
    },
  }
  const reoptNoPref = optimizeTrPlan(pinnedTargetCfg, assignFeatsToSequence)
  assert.equal(reoptNoPref.feasible, true, 'Re-optimizing with pinned swapped levels must succeed')
  assert.equal(
    reoptNoPref.sequence[warnTargetLv - 1],
    warnEv.swappedSeq![warnTargetLv - 1],
    'Dropped class must remain pinned at toLevel even after full re-optimization',
  )
  const swapOntoPinnedMap = evaluateClassLevelSwaps(1, afterWarnSwap, pinnedTargetCfg, assignFeatsToSequence)
  const swapOntoPinnedEv = swapOntoPinnedMap.get(warnTargetLv)
  assert.ok(swapOntoPinnedEv?.allowed, 'Swapping onto an already-pinned non-Iconic level must be allowed')
  assert.ok(
    swapOntoPinnedEv?.reason.includes(`updates Lv ${warnTargetLv} pin`),
    'Swapping onto a pinned target must disclose pin update in reason',
  )

  // Iconic Lv 1 swap must be rejected
  const iconicCfg: TrPlannerConfig = {
    raceId: 'bladeforged',
    startingAbilities: { ...DEFAULT_STARTING_ABILITIES, int: 12 },
    abilityTomes: { ...DEFAULT_ABILITY_TOMES, int: 8 },
    levelUpAbilities: makeUniformLevelUps('str'),
    classSplit: [
      { classId: 'paladin', levels: 18 },
      { classId: 'rogue', levels: 2 },
    ],
    skillPriorities: [
      { skillId: 'intimidate', targetRank: 'max' },
      { skillId: 'umd', targetRank: 'max' },
    ],
    pinnedLevels: {},
    requiredFeats: [],
    customFeats: [],
  }
  const iconicRes = optimizeTrPlan(iconicCfg, assignFeatsToSequence)
  const rogueLv = iconicRes.sequence.findIndex((c) => c === 'rogue') + 1
  const iconicSwapMap = evaluateClassLevelSwaps(rogueLv, iconicRes, iconicCfg, assignFeatsToSequence)
  assert.equal(
    iconicSwapMap.get(1)?.allowed,
    false,
    'Swapping Rogue into Bladeforged forced Lv 1 must be rejected',
  )
  console.log('PASS Phase 2 Prereq chain & constraint-preserving class swaps')

  // 11. Regression tests:
  // 11a. Large split (>80k perms) with feat constraints must succeed
  const largeSplitCfg: TrPlannerConfig = {
    raceId: 'dwarf',
    startingAbilities: { ...DEFAULT_STARTING_ABILITIES, int: 12 },
    abilityTomes: { ...DEFAULT_ABILITY_TOMES, int: 8 },
    levelUpAbilities: makeUniformLevelUps('str'),
    classSplit: [
      { classId: 'rogue', levels: 10 },
      { classId: 'monk', levels: 5 },
      { classId: 'fighter', levels: 5 },
    ],
    skillPriorities: [{ skillId: 'search', targetRank: 'max' }],
    pinnedLevels: {},
    requiredFeats: [{ featId: 'wf_slashing' }, { featId: 'ws_slashing' }],
    customFeats: [],
  }
  const rLarge = optimizeTrPlan(largeSplitCfg, assignFeatsToSequence)
  assert.equal(rLarge.feasible, true, '10 Rog / 5 Mnk / 5 Ftr with WF + WS must be feasible')

  // 11b. Combat style mutual exclusion & validateConfig direct assertions
  const dualStyleCfg: TrPlannerConfig = {
    ...CFG_DWARF_SHIELD_DM,
    requiredFeats: [{ featId: 'thf' }, { featId: 'twf' }],
  }
  assert.equal(
    optimizeTrPlan(dualStyleCfg, assignFeatsToSequence).feasible,
    false,
    'THF + TWF together must be rejected',
  )
  const badSplitVal = validateConfig({
    ...CFG_DWARF_1TUMBLE,
    classSplit: [
      { classId: 'fighter', levels: 10 },
      { classId: 'dragon_lord', levels: 10 },
    ],
  })
  assert.ok(badSplitVal.errors.length > 0, 'Base class + archetype conflict must produce validation error')

  // 11c. Non-repeatable duplicate feat and exceeding maxRepeats must be rejected
  const dupFeatCfg: TrPlannerConfig = {
    ...CFG_DWARF_SHIELD_DM,
    requiredFeats: [{ featId: 'dodge' }, { featId: 'dodge' }],
  }
  assert.equal(
    optimizeTrPlan(dupFeatCfg, assignFeatsToSequence).feasible,
    false,
    'Duplicate non-repeatable feat must be rejected',
  )
  const overRepeatCfg: TrPlannerConfig = {
    ...CFG_DWARF_SHIELD_DM,
    requiredFeats: [
      { featId: 'toughness' },
      { featId: 'toughness' },
      { featId: 'toughness' },
      { featId: 'toughness' },
    ],
  }
  assert.equal(
    optimizeTrPlan(overRepeatCfg, assignFeatsToSequence).feasible,
    false,
    'Exceeding Toughness maxRepeats (3) must be rejected',
  )

  // 11d. URL codec & sanitizeTrPlannerConfig round-trip + Tumble 1/10/20 + prototype-pollution defense
  const encoded = encodeTrPlanConfig(CFG_DWARF_1TUMBLE)
  const decoded = decodeTrPlanConfig(encoded)
  assert.ok(decoded, 'Valid encoded config must decode cleanly')
  assert.equal(decoded!.raceId, CFG_DWARF_1TUMBLE.raceId)
  assert.equal(sanitizeTrPlannerConfig(null), null)
  assert.equal(sanitizeTrPlannerConfig({ classSplit: [], skillPriorities: [] }), null)
  const sanitized = sanitizeTrPlannerConfig({
    raceId: '__proto__',
    classSplit: [{ classId: 'constructor', levels: 99 }, { classId: 'artificer', levels: 20 }],
    skillPriorities: [
      { skillId: 'toString', targetRank: 'max' },
      { skillId: 'umd', targetRank: 999 },
      { skillId: 'tumble', targetRank: 999 },
    ],
    pinnedLevels: { __proto__: 'artificer', 1: 'artificer', 99: 'artificer' },
  })
  assert.ok(sanitized, 'Partially valid payload should sanitize cleanly')
  assert.equal(sanitized!.raceId, CFG_DWARF_1TUMBLE.raceId)
  assert.equal(sanitized!.classSplit.length, 1)
  assert.equal(sanitized!.classSplit[0].classId, 'artificer')
  assert.equal(sanitized!.skillPriorities.length, 2)
  assert.equal(sanitized!.skillPriorities[0].targetRank, 'max', 'Non-tumble skill always normalizes to max')
  assert.equal(sanitized!.skillPriorities[1].targetRank, 20, 'Tumble 999 snaps to 20')
  console.log('PASS Phase 2 Regression tests (large split, repeats, sanitizer, Tumble breakpoints)')

  // 12. Dragging the only Wizard level when Quicken Spell is pinned to its Wiz Bonus slot
  const wizQuickenBase: TrPlannerConfig = {
    ...CFG_DWARF_1TUMBLE,
    requiredFeats: [{ featId: 'quicken' }],
  }
  const rWizInit = optimizeTrPlan(wizQuickenBase, assignFeatsToSequence)
  assert.equal(rWizInit.feasible, true)
  const wizLv = rWizInit.sequence.indexOf('wizard') + 1
  const wizSlot = rWizInit.rows[wizLv - 1].availableFeatSlots.find((s) => s.pool === 'wizard')!
  assert.ok(wizSlot, 'Wizard 1 level must have a wizard bonus feat slot')

  const wizPinnedCfg: TrPlannerConfig = {
    ...wizQuickenBase,
    requiredFeats: [{ featId: 'quicken', pinLevel: wizLv, pinSlotIndex: wizSlot.slotIndex }],
  }
  const rWizPinned = optimizeTrPlan(wizPinnedCfg, assignFeatsToSequence)
  assert.equal(rWizPinned.feasible, true)

  const wizSwapMap = evaluateClassLevelSwaps(wizLv, rWizPinned, wizPinnedCfg, assignFeatsToSequence)
  const validWizSwap = Array.from(wizSwapMap.entries()).find(([, ev]) => ev.mode === 'swap')
  assert.ok(
    validWizSwap,
    'Dragging the only Wizard level with Quicken Spell pinned to Wiz Bonus must allow valid swaps',
  )
  const [newWizLv, wizSwapEv] = validWizSwap!
  assert.equal(
    wizSwapEv.adjustedRequiredFeats?.[0].pinLevel,
    newWizLv,
    'Quicken Spell pinLevel must remap to the new Wizard level',
  )
  const rAfterWizSwap = optimizeTrPlan(
    {
      ...wizPinnedCfg,
      pinnedLevels: {
        [wizLv]: wizSwapEv.swappedSeq![wizLv - 1],
        [newWizLv]: 'wizard',
      },
      requiredFeats: wizSwapEv.adjustedRequiredFeats!,
    },
    assignFeatsToSequence,
    { preferredSequence: wizSwapEv.swappedSeq },
  )
  assert.equal(rAfterWizSwap.feasible, true, 'Plan must remain feasible after swapping Wizard 1')
  const quickenAfter = rAfterWizSwap.featAssignment!.assignments.find((f) => f.featId === 'quicken')!
  assert.equal(quickenAfter.level, newWizLv, 'Quicken Spell must follow Wizard 1 to its new level')
  assert.equal(quickenAfter.pool, 'wizard', 'Quicken Spell must stay in the Wizard Bonus slot')
  console.log(`PASS Phase 2 Dragging Wizard 1 remaps pinned Quicken Spell (Lv ${wizLv} -> Lv ${newWizLv})`)

  // 12b. pinSlotIndex follows the new Wizard Bonus slot; 'any'-pool pins stay put; no pins => same array identity
  const newWizSlot = rAfterWizSwap.rows[newWizLv - 1].availableFeatSlots.find((s) => s.pool === 'wizard')!
  assert.equal(
    wizSwapEv.adjustedRequiredFeats![0].pinSlotIndex,
    newWizSlot.slotIndex,
    'pinSlotIndex must equal the new Wizard Bonus slot index',
  )

  const generalPinCfg: TrPlannerConfig = {
    ...wizQuickenBase,
    requiredFeats: [{ featId: 'quicken', pinLevel: 1 }],
  }
  const rGeneralPin = optimizeTrPlan(generalPinCfg, assignFeatsToSequence)
  assert.equal(rGeneralPin.feasible, true, 'Quicken pinned to Lv 1 General slot must be feasible')
  const quickenGeneralAssign = rGeneralPin.featAssignment!.assignments.find((f) => f.featId === 'quicken')!
  assert.equal(quickenGeneralAssign.pool, 'any', 'Lv 1 Quicken must be in General (any) pool')
  const generalSwaps = evaluateClassLevelSwaps(2, rGeneralPin, generalPinCfg, assignFeatsToSequence)
  let checkedGeneralSwap = false
  for (const ev of generalSwaps.values()) {
    if (ev.mode === 'swap') {
      checkedGeneralSwap = true
      assert.equal(ev.adjustedRequiredFeats![0].pinLevel, 1, "'any'-pool pin must not move")
    }
  }
  assert.ok(checkedGeneralSwap, 'Expected at least one valid swap with General-pinned feat')

  const noPinSwaps = evaluateClassLevelSwaps(2, rWizInit, wizQuickenBase, assignFeatsToSequence)
  let checkedNoPinSwap = false
  for (const ev of noPinSwaps.values()) {
    if (ev.mode === 'swap') {
      checkedNoPinSwap = true
      assert.equal(ev.adjustedRequiredFeats, wizQuickenBase.requiredFeats, 'No pins => same array identity')
    }
  }
  assert.ok(checkedNoPinSwap, 'Expected at least one valid swap with unpinned feat')
  console.log('PASS Phase 2 Remap polish (pinSlotIndex, any-pool, identity)')

  // 13. Mid-TR Resume (Current Progress): Dwarf 14 INT / +8 tome, Lv 9 (8 Arti / 1 Wiz),
  //     current ranks: 12 DD, 1 Intim, 6 Jump, 7 OL, 12 Search, 6 Tumble, 12 UMD -> optimize Lv 10-20
  const midTrCfg: TrPlannerConfig = {
    ...CFG_DWARF_10TUMBLE,
    startingAbilities: { ...DEFAULT_STARTING_ABILITIES, int: 14 },
    currentProgress: {
      currentLevel: 9,
      takenClassLevels: { artificer: 8, wizard: 1 },
      currentSkillHalfRanks: {
        disable_device: 24,
        intimidate: 2,
        jump: 12,
        open_lock: 14,
        search: 24,
        tumble: 12,
        umd: 24,
      },
    },
  }
  const rMid = optimizeTrPlan(midTrCfg, assignFeatsToSequence)
  assert.equal(rMid.feasible, true, 'Mid-TR Lv 10-20 plan must be feasible')
  assert.equal(rMid.totalPointsGranted, 86, 'Remaining Lv 10-20 skill points must be 86')
  assert.equal(getAchieved(rMid, 'intimidate'), 23, 'Mid-TR Intimidate must reach 23')
  assert.equal(getAchieved(rMid, 'search'), 23, 'Mid-TR Search must reach 23')
  assert.equal(getAchieved(rMid, 'disable_device'), 23, 'Mid-TR Disable Device must reach 23')
  assert.equal(getAchieved(rMid, 'jump'), 11, 'Mid-TR Jump must reach 11')
  assert.equal(getAchieved(rMid, 'umd'), 23, 'Mid-TR UMD must reach 23')
  assert.equal(getAchieved(rMid, 'tumble'), 10, 'Mid-TR Tumble must reach 10')
  assert.equal(getAchieved(rMid, 'open_lock'), 19, 'Mid-TR Open Lock must reach proven max 19')
  assert.equal(rMid.rows[8].isCompleted, true, 'Lv 9 row must be marked completed')
  assert.equal(rMid.rows[9].isCompleted, false, 'Lv 10 row must be optimizable')
  const midSwapMap = evaluateClassLevelSwaps(10, rMid, midTrCfg, assignFeatsToSequence)
  assert.equal(midSwapMap.get(9)?.allowed, false, 'Swapping into completed Lv 9 must be blocked')
  const midEncoded = encodeTrPlanConfig(midTrCfg)
  const midDecoded = decodeTrPlanConfig(midEncoded)
  assert.equal(midDecoded?.currentProgress?.currentLevel, 9, 'currentProgress must round-trip in URL codec')
  assert.equal(
    midDecoded?.currentProgress?.currentSkillHalfRanks.open_lock,
    14,
    'currentSkillHalfRanks must round-trip in URL codec',
  )
  console.log('PASS Phase 2 Mid-TR Resume (Lv 10-20 exact optimum 23/23/23/11/23/10/19, locked prefix, codec)')

  // 13b. Mid-TR Resume with already-taken feats (prereq satisfaction + future-only scheduling)
  const midTrWithFeatsCfg: TrPlannerConfig = {
    ...midTrCfg,
    requiredFeats: [
      { featId: 'dm_warding' },
      { featId: 'shield_mastery' },
      { featId: 'ism' },
      { featId: 'shield_deflection' },
      { featId: 'gsm' },
      { featId: 'quicken' },
      { featId: 'maximize' },
      { featId: 'insightful_reflexes' },
    ],
    currentProgress: {
      ...midTrCfg.currentProgress!,
      takenFeatIds: [
        'dm_warding',
        'shield_mastery',
        'ism',
        'quicken',
        'maximize',
        'insightful_reflexes',
      ],
    },
  }
  const rMidFeats = optimizeTrPlan(midTrWithFeatsCfg, assignFeatsToSequence)
  assert.equal(rMidFeats.feasible, true, 'Mid-TR with takenFeatIds must be feasible')
  const midFeatMap = new Map(rMidFeats.featAssignment!.assignments.map((f) => [f.featId, f]))
  assert.equal(midFeatMap.get('ism')?.isAlreadyTaken, true, 'ISM must be marked already taken')
  assert.ok(
    (midFeatMap.get('shield_deflection')?.level ?? 0) >= 10,
    'Untaken Shield Deflection must be scheduled at Lv >= 10',
  )
  assert.ok(
    (midFeatMap.get('gsm')?.level ?? 0) >= 10,
    'Untaken GSM must be scheduled at Lv >= 10',
  )
  const midGsmRow = rMidFeats.rows[midFeatMap.get('gsm')!.level - 1]
  assert.ok(midGsmRow.bab >= 13, `Mid-TR GSM requires BAB >= 13, got ${midGsmRow.bab}`)
  const sdFeat = midFeatMap.get('shield_deflection')!
  const sdSlot = rMidFeats.rows[sdFeat.level - 1].availableFeatSlots.find((s) => s.slotIndex === sdFeat.slotIndex)!
  const completedLv9Slot = rMidFeats.rows[8].availableFeatSlots[0]
  const dropIntoCompleted = evaluateFeatSlotDrop(
    sdFeat,
    sdSlot,
    completedLv9Slot,
    undefined,
    rMidFeats.rows,
    midTrWithFeatsCfg,
    featMap,
  )
  assert.equal(dropIntoCompleted.allowed, false, 'Dragging a feat into completed Lv 9 must be blocked')
  const midFeatsDecoded = decodeTrPlanConfig(encodeTrPlanConfig(midTrWithFeatsCfg))
  assert.deepEqual(
    midFeatsDecoded?.currentProgress?.takenFeatIds,
    midTrWithFeatsCfg.currentProgress!.takenFeatIds,
    'takenFeatIds must round-trip in URL codec',
  )
  console.log('PASS Phase 2 Mid-TR Resume with takenFeatIds (prereqs, Lv 10-20 slots, drop lock, codec)')

  // 13c. Mid-TR Resume strict prefix drag-and-drop (class reorder + taken feat reorder)
  const midStrictCfg: TrPlannerConfig = {
    ...midTrCfg,
    requiredFeats: [
      { featId: 'dm_warding' },
      { featId: 'shield_mastery' },
      { featId: 'ism' },
      { featId: 'shield_deflection' },
      { featId: 'gsm' },
      { featId: 'quicken' },
      { featId: 'maximize' },
      { featId: 'insightful_reflexes' },
    ],
    currentProgress: {
      ...midTrCfg.currentProgress!,
      takenFeatIds: ['dm_warding', 'shield_mastery', 'quicken', 'maximize', 'insightful_reflexes'],
    },
  }
  const rMidStrict = optimizeTrPlan(midStrictCfg, assignFeatsToSequence)
  assert.equal(rMidStrict.feasible, true, 'Mid-TR strict prefix config must be feasible')
  assert.equal(
    rMidStrict.featAssignment?.prefixFeatsValid,
    true,
    'All 5 valid Lv 1-9 taken feats must be legally placed',
  )

  // Completed class swap within Lv 1-9: Lv 9 (Wiz 1) <-> Lv 7 (Arti 7) must succeed
  const lv9Swaps = evaluateClassLevelSwaps(9, rMidStrict, midStrictCfg, assignFeatsToSequence)
  assert.equal(lv9Swaps.get(10)?.allowed, false, 'Completed Lv 9 <-> future Lv 10 must be blocked')
  const swap9to7 = lv9Swaps.get(7)
  assert.equal(swap9to7?.allowed, true, 'Completed Lv 9 (Wiz) <-> Lv 7 (Arti) must be allowed')
  assert.equal(swap9to7?.mode, 'swap', 'Completed Lv 9 <-> Lv 7 must be clean swap (not swap_warn)')

  // Completed class swap into Lv 1 (Wiz 1 <-> Arti 1) must be STRICTLY blocked when Lv 9 baseline skill ranks become unaffordable
  const tightBaselineCfg: TrPlannerConfig = {
    ...midStrictCfg,
    currentProgress: {
      ...midStrictCfg.currentProgress!,
      currentSkillHalfRanks: {
        ...midStrictCfg.currentProgress!.currentSkillHalfRanks,
        open_lock: 24, // 12 ranks -> needs 74 pts total (affordable with Arti Lv 1 = 78 pts, impossible with Wiz Lv 1 = 72 pts)
      },
    },
  }
  const rMidTight = optimizeTrPlan(tightBaselineCfg, assignFeatsToSequence)
  assert.equal(rMidTight.feasible, true, 'Tight baseline Mid-TR config must be feasible')
  const tightLv9Swaps = evaluateClassLevelSwaps(9, rMidTight, tightBaselineCfg, assignFeatsToSequence)
  const swap9to1 = tightLv9Swaps.get(1)
  assert.equal(
    swap9to1?.allowed,
    false,
    'Swapping Wiz into Lv 1 must be strictly blocked because Lv 9 baseline skill ranks become unaffordable',
  )

  // Completed feat drag-and-drop within Lv 1-9:
  const strictTakenMap = new Map(
    rMidStrict.featAssignment!.assignments.filter((f) => f.isAlreadyTaken).map((f) => [f.featId, f]),
  )
  const smTaken = strictTakenMap.get('shield_mastery')!
  const smSlot = rMidStrict.rows[smTaken.level - 1].availableFeatSlots.find(
    (s) => s.slotIndex === smTaken.slotIndex,
  )!
  const wiz9Slot = rMidStrict.rows[8].availableFeatSlots.find((s) => s.pool === 'wizard')!
  const smIntoWiz = evaluateFeatSlotDrop(
    smTaken,
    smSlot,
    wiz9Slot,
    rMidStrict.rows[8].feats.find((f) => !f.isAutoGranted && f.slotIndex === wiz9Slot.slotIndex),
    rMidStrict.rows,
    midStrictCfg,
    featMap,
  )
  assert.equal(
    smIntoWiz.allowed,
    false,
    'Moving non-metamagic Shield Mastery into Wiz 1 Bonus slot must be blocked',
  )

  const irTaken = strictTakenMap.get('insightful_reflexes')!
  const irSlot = rMidStrict.rows[irTaken.level - 1].availableFeatSlots.find(
    (s) => s.slotIndex === irTaken.slotIndex,
  )!
  const swapSmIr = evaluateFeatSlotDrop(
    smTaken,
    smSlot,
    irSlot,
    irTaken,
    rMidStrict.rows,
    midStrictCfg,
    featMap,
  )
  assert.equal(
    swapSmIr.allowed,
    true,
    'Swapping two valid general taken feats within Lv 1-9 must be allowed',
  )
  assert.equal(swapSmIr.mode, 'swap', 'Swapping Shield Mastery and Insightful Reflexes must be mode=swap')

  // Codec round-trip for takenClassSequence and takenFeatPins
  const reorderedCfg: TrPlannerConfig = {
    ...midStrictCfg,
    currentProgress: {
      ...midStrictCfg.currentProgress!,
      takenClassSequence: swap9to7!.swappedSeq!.slice(0, 9),
      takenFeatPins: [
        { level: 1, slotIndex: 0 },
        { level: 3, slotIndex: 0 },
        { level: 7, slotIndex: 0 },
        null,
        null,
      ],
    },
  }
  const decodedReordered = decodeTrPlanConfig(encodeTrPlanConfig(reorderedCfg))
  assert.deepEqual(
    decodedReordered?.currentProgress?.takenClassSequence,
    reorderedCfg.currentProgress!.takenClassSequence,
    'takenClassSequence must round-trip in URL codec',
  )
  assert.deepEqual(
    decodedReordered?.currentProgress?.takenFeatPins,
    reorderedCfg.currentProgress!.takenFeatPins,
    'takenFeatPins must round-trip in URL codec',
  )
  console.log('PASS Phase 2 Mid-TR strict prefix drag-and-drop (class reorder, skill baseline guard, taken feat reorder, codec)')

  // 13d. Review regression checks: repeatable feat in Mid-TR, codec security/null-pin, range subtraction
  const repeatableMidCfg: TrPlannerConfig = {
    ...midTrCfg,
    requiredFeats: [{ featId: 'toughness' }, { featId: 'toughness' }],
    currentProgress: {
      ...midTrCfg.currentProgress!,
      takenFeatIds: ['toughness'],
    },
  }
  const rRepMid = optimizeTrPlan(repeatableMidCfg, assignFeatsToSequence)
  assert.equal(rRepMid.feasible, true, 'Repeatable Toughness in Mid-TR must be feasible')
  const toughnessAssignments = rRepMid.featAssignment!.assignments.filter((f) => f.featId === 'toughness')
  assert.equal(
    toughnessAssignments.length,
    2,
    'Second copy of repeatable Toughness must still be scheduled in Lv 10-20 (not dropped)',
  )
  assert.ok(
    toughnessAssignments.some((f) => !f.isAlreadyTaken && f.level >= 10),
    'Second Toughness copy must be scheduled at Lv >= 10',
  )

  // Security & codec guards: path traversal featId dropped, JSON null pin not coerced to Lv 1
  const hostileRaw = {
    ...DEFAULT_TR_PLANNER_CONFIG,
    requiredFeats: [
      { featId: '../../etc/passwd', pinLevel: null, pinSlotIndex: null },
      { featId: 'toughness', pinLevel: null, pinSlotIndex: null },
    ],
  }
  const sanitizedHostile = sanitizeTrPlannerConfig(hostileRaw)
  assert.ok(sanitizedHostile, 'Sanitizer should recover valid parts of config')
  assert.equal(sanitizedHostile!.requiredFeats.length, 1, 'Unknown/traversal featId must be dropped')
  assert.equal(
    sanitizedHostile!.requiredFeats[0].pinLevel,
    undefined,
    'JSON null pinLevel must not coerce to Lv 1',
  )

  // Adjacent collapsed ranges preset toggle subtraction
  const mergedRanges = mergeLevelRanges([
    { start: 1, end: 5 },
    { start: 6, end: 15 },
  ])
  assert.deepEqual(mergedRanges, [{ start: 1, end: 15 }])
  assert.equal(isRangeFullyCollapsed(mergedRanges, 1, 5), true)
  assert.deepEqual(subtractLevelRange(mergedRanges, 1, 5), [{ start: 6, end: 15 }])
  console.log('PASS Phase 2 Review regressions (repeatable Mid-TR feat, codec security/null pins, range subtract)')

  console.log('ALL PHASE 2 TESTS PASSED!')
}

function runPhase3Tests() {
  // 1. All DDO_ALL_FEATS have unique valid IDs and non-empty effect
  const seenIds = new Set<string>()
  for (const f of DDO_ALL_FEATS) {
    assert.match(f.id, /^[a-z0-9_]+$/, `Feat id ${f.id} must be lowercase alphanumeric/underscore`)
    assert.equal(seenIds.has(f.id), false, `Duplicate feat id: ${f.id}`)
    seenIds.add(f.id)
    assert.ok(f.effect && f.effect.trim().length > 0, `Feat ${f.id} must have a non-empty effect`)
  }
  for (const f of DDO_ALL_FEATS) {
    for (const refId of [
      ...(f.prereqFeats ?? []),
      ...(f.prereqAnyFeats ?? []),
      ...(f.antiPrereqFeatIds ?? []),
    ]) {
      assert.equal(seenIds.has(refId), true, `Feat ${f.id} references unknown feat id: ${refId}`)
    }
  }
  for (const lf of DDO_LEGENDARY_FEATS) {
    assert.equal(lf.tier, 'legendary', `Legendary feat ${lf.id} must have tier 'legendary'`)
    assert.ok(
      lf.name.startsWith('Scion of '),
      `Only 'Scion of ...' feats belong in the Lv 30 Legendary slot (found ${lf.name})`,
    )
  }
  const legSoaDef = DDO_ALL_FEATS.find((f) => f.id === 'legendary_strength_of_arms')
  assert.equal(legSoaDef?.tier, 'epic', 'Legendary Strength of Arms must be an Epic slot feat')
  assert.equal(legSoaDef?.minCharacterLevel, 30, 'Legendary Strength of Arms requires Lv 30+')
  console.log(`PASS Phase 3 Catalog integrity (${DDO_ALL_FEATS.length} total feats)`)

  // 2. Full Lv 1-36 build with Heroic + Epic + Destiny + Legendary feats
  const epicBuildCfg: TrPlannerConfig = {
    ...DEFAULT_TR_PLANNER_CONFIG,
    includeEpicLevels: true,
    pinnedLevels: {},
    startingAbilities: { str: 18, dex: 10, con: 14, int: 12, wis: 10, cha: 10 },
    abilityTomes: { ...DEFAULT_ABILITY_TOMES, str: 8, con: 8, int: 8 },
    levelUpAbilities: makeUniformLevelUps('str'),
    classSplit: [{ classId: 'fighter', levels: 20 }],
    skillPriorities: [{ skillId: 'intimidate', targetRank: 'max' }],
    requiredFeats: [
      { featId: 'power_attack' },
      { featId: 'cleave' },
      { featId: 'great_cleave' },
      { featId: 'ic_slashing' },
      { featId: 'shield_mastery' },
      { featId: 'ism' },
      { featId: 'gsm' },
      { featId: 'toughness' },
      { featId: 'overwhelming_critical' },
      { featId: 'strength_of_arms' },
      { featId: 'legendary_strength_of_arms' },
      { featId: 'perfect_shield_mastery' },
      { featId: 'doublestrike' },
      { featId: 'single_weapon_specialty' },
      { featId: 'scion_of_arborea' },
      { featId: 'titans_blood' },
    ],
  }
  const rEpic = optimizeTrPlan(epicBuildCfg, assignFeatsToSequence)
  assert.equal(
    rEpic.feasible,
    true,
    `Full Lv 1-36 build must be feasible (diagnostics: ${rEpic.diagnostics.join('; ')})`,
  )
  assert.equal(rEpic.rows.length, 20, 'Heroic rows must stay strictly length 20')
  assert.ok(rEpic.epicRows && rEpic.epicRows.length === 16, 'epicRows must include all 16 levels from 21 to 36')
  const totalEpicSlots = rEpic.epicRows!.reduce((acc, r) => acc + r.availableFeatSlots.length, 0)
  assert.equal(totalEpicSlots, 12, 'Lv 21-36 must have 12 total feat slots (6 Epic + 5 Destiny + 1 Leg)')
  const legAssign = rEpic.featAssignment!.assignments.find((a) => a.featId === 'scion_of_arborea')!
  assert.equal(legAssign.level, 30, 'Scion of Arborea must be placed in Lv 30 Legendary slot')
  assert.equal(legAssign.pool, 'legendary')
  const legSoaAssign = rEpic.featAssignment!.assignments.find(
    (a) => a.featId === 'legendary_strength_of_arms',
  )!
  assert.equal(
    legSoaAssign.pool,
    'epic_general',
    'Legendary Strength of Arms must be placed in an Epic Feat slot (not Legendary)',
  )
  assert.ok(legSoaAssign.level >= 30, 'Legendary Strength of Arms must be at Lv 30+')
  console.log('PASS Phase 3 Full Lv 1-36 build (Epic, Destiny, Legendary scheduling)')

  // 3. Anti-requisite check: Two Weapon Specialty + Two Weapon Fighting must be rejected
  const antiReqCfg: TrPlannerConfig = {
    ...epicBuildCfg,
    startingAbilities: { ...epicBuildCfg.startingAbilities, dex: 17 },
    requiredFeats: [
      { featId: 'twf' },
      { featId: 'two_weapon_specialty' },
    ],
  }
  const rAnti = optimizeTrPlan(antiReqCfg, assignFeatsToSequence)
  assert.equal(rAnti.feasible, false, 'Two Weapon Specialty + TWF must be rejected by anti-requisite')
  console.log('PASS Phase 3 Anti-requisite enforcement (Two Weapon Specialty vs TWF)')

  // 4. Lv 1-36 DnD rules: Heroic -> Lv 21 Epic allowed; Destiny/Legendary -> Lv 24 Epic blocked
  const featMap = getAllFeatsMap()
  const toughnessAssign = rEpic.featAssignment!.assignments.find((a) => a.featId === 'toughness')!
  const toughnessSlot =
    rEpic.rows[toughnessAssign.level - 1]?.availableFeatSlots.find(
      (s) => s.slotIndex === toughnessAssign.slotIndex,
    ) ??
    rEpic.epicRows!
      .flatMap((r) => r.availableFeatSlots)
      .find((s) => s.level === toughnessAssign.level && s.slotIndex === toughnessAssign.slotIndex)!
  const toughnessDrops = evaluateAllFeatSlotDrops(
    toughnessAssign,
    toughnessSlot,
    rEpic.rows,
    epicBuildCfg,
    featMap,
    rEpic.epicRows!,
  )
  assert.equal(toughnessDrops.get('27:0')?.allowed, true, 'Heroic Toughness must be allowed in empty Lv 27 Epic slot')

  const dsAssign = rEpic.featAssignment!.assignments.find((a) => a.featId === 'doublestrike')!
  const dsSlot = rEpic.epicRows!
    .flatMap((r) => r.availableFeatSlots)
    .find((s) => s.level === dsAssign.level && s.slotIndex === dsAssign.slotIndex)!
  const dsDrops = evaluateAllFeatSlotDrops(dsAssign, dsSlot, rEpic.rows, epicBuildCfg, featMap, rEpic.epicRows!)
  assert.equal(dsDrops.get('24:0')?.allowed, false, 'Epic Destiny feat must be blocked from Lv 24 Epic slot')

  const legSlot = rEpic.epicRows!
    .flatMap((r) => r.availableFeatSlots)
    .find((s) => s.level === legAssign.level && s.slotIndex === legAssign.slotIndex)!
  const legDrops = evaluateAllFeatSlotDrops(legAssign, legSlot, rEpic.rows, epicBuildCfg, featMap, rEpic.epicRows!)
  assert.equal(legDrops.get('24:0')?.allowed, false, 'Legendary feat must be blocked from Lv 24 Epic slot')
  console.log('PASS Phase 3 Lv 1-36 DnD slot eligibility')

  // 5. In-game ability tome schedule (+2 at Lv 1, +3 at Lv 3, +7 at Lv 19/20, +8 at Lv 22) & Lv 24/28/32/36 increases
  const str1 = getAbilityScoreAtLevel(epicBuildCfg, 'str', 1)
  const str3 = getAbilityScoreAtLevel(epicBuildCfg, 'str', 3)
  const str20 = getAbilityScoreAtLevel(epicBuildCfg, 'str', 20)
  const str22 = getAbilityScoreAtLevel(epicBuildCfg, 'str', 22)
  const str36 = getAbilityScoreAtLevel(epicBuildCfg, 'str', 36)
  assert.equal(str1, 18 + 2, 'Lv 1 STR: 18 base + 2 tome = 20')
  assert.equal(str3, 18 + 3, 'Lv 3 STR: 18 base + 3 tome = 21')
  assert.equal(str20, 18 + 7 + 5, 'Lv 20 STR: 18 base + 7 tome + 5 level-ups = 30')
  assert.equal(str22, 18 + 8 + 5, 'Lv 22 STR: +8 tome active at Lv 22 = 31')
  assert.equal(str36, 18 + 8 + 9, 'Lv 36 STR: 18 base + 8 tome + 9 level-ups (4..36) = 35')
  // Lv 1 feat prerequisite uses +2 tome (11 base STR + 2 tome = 13 -> qualifies for Power Attack at Lv 1),
  // while Lv 1 skill points ignore INT tomes (0 at Lv 1 creation; same-level U37.1 tier at Lv 2+).
  const lv1TomeCfg: TrPlannerConfig = {
    ...epicBuildCfg,
    startingAbilities: { str: 11, dex: 10, con: 10, int: 12, wis: 10, cha: 10 },
    abilityTomes: { ...DEFAULT_ABILITY_TOMES, str: 2, int: 8 },
    requiredFeats: [{ featId: 'power_attack', pinLevel: 1 }],
  }
  const rLv1Tome = optimizeTrPlan(lv1TomeCfg, assignFeatsToSequence)
  assert.equal(rLv1Tome.feasible, true, '11 base STR + +2 STR tome must qualify for Power Attack at Lv 1')
  assert.equal(
    getSkillPointsAtLevel(lv1TomeCfg, 'fighter', 1),
    (2 + 1) * 4,
    'Lv 1 skill points must ignore INT tome (12 base INT -> +1 mod -> 12 pts for Fighter)',
  )
  // Artificer with 12 base INT + +8 tome across U37.1 thresholds (0@Lv1, +2@Lv2, +3@Lv3, +4@Lv7, +5@Lv11, +6@Lv15, +7@Lv19)
  const artiIntTomeCfg: TrPlannerConfig = {
    ...DEFAULT_TR_PLANNER_CONFIG,
    raceId: 'dwarf',
    startingAbilities: { ...DEFAULT_STARTING_ABILITIES, int: 12 },
    abilityTomes: { ...DEFAULT_ABILITY_TOMES, int: 8 },
    levelUpAbilities: makeUniformLevelUps('con'),
  }
  assert.equal(getSkillPointsAtLevel(artiIntTomeCfg, 'artificer', 1), 20, 'Arti Lv 1: (4 + 1) * 4 = 20 (0 tome)')
  assert.equal(getSkillPointsAtLevel(artiIntTomeCfg, 'artificer', 2), 6, 'Arti Lv 2: 4 + 2 = 6 (+2 tome)')
  assert.equal(getSkillPointsAtLevel(artiIntTomeCfg, 'artificer', 3), 6, 'Arti Lv 3: 4 + 2 = 6 (+3 tome)')
  assert.equal(getSkillPointsAtLevel(artiIntTomeCfg, 'artificer', 7), 7, 'Arti Lv 7: 4 + 3 = 7 (+4 tome)')
  assert.equal(getSkillPointsAtLevel(artiIntTomeCfg, 'artificer', 11), 7, 'Arti Lv 11: 4 + 3 = 7 (+5 tome)')
  assert.equal(getSkillPointsAtLevel(artiIntTomeCfg, 'artificer', 14), 7, 'Arti Lv 14: 4 + 3 = 7 (+5 tome)')
  assert.equal(getSkillPointsAtLevel(artiIntTomeCfg, 'artificer', 15), 8, 'Arti Lv 15: 4 + 4 = 8 (+6 tome)')
  assert.equal(getSkillPointsAtLevel(artiIntTomeCfg, 'artificer', 16), 8, 'Arti Lv 16: 4 + 4 = 8 (+6 tome)')
  assert.equal(getSkillPointsAtLevel(artiIntTomeCfg, 'artificer', 19), 8, 'Arti Lv 19: 4 + 4 = 8 (+7 tome)')
  // Direct unit assertions for getActiveTomeBonusForLevelUp & getActiveSkillTomeBonus
  assert.equal(getActiveTomeBonusForLevelUp(8, 1), 0, 'getActiveTomeBonusForLevelUp(8, 1) === 0')
  assert.equal(getActiveTomeBonusForLevelUp(8, 2), 2, 'getActiveTomeBonusForLevelUp(8, 2) === 2')
  assert.equal(getActiveTomeBonusForLevelUp(8, 3), 3, 'getActiveTomeBonusForLevelUp(8, 3) === 3')
  assert.equal(getActiveTomeBonusForLevelUp(8, 7), 4, 'getActiveTomeBonusForLevelUp(8, 7) === 4')
  assert.equal(getActiveTomeBonusForLevelUp(8, 11), 5, 'getActiveTomeBonusForLevelUp(8, 11) === 5')
  assert.equal(getActiveTomeBonusForLevelUp(8, 15), 6, 'getActiveTomeBonusForLevelUp(8, 15) === 6')
  assert.equal(getActiveTomeBonusForLevelUp(8, 19), 7, 'getActiveTomeBonusForLevelUp(8, 19) === 7')
  assert.equal(getActiveSkillTomeBonus(5, 1), 0, 'getActiveSkillTomeBonus(5, 1) === 0')
  assert.equal(getActiveSkillTomeBonus(5, 2), 2, 'getActiveSkillTomeBonus(5, 2) === 2')
  assert.equal(getActiveSkillTomeBonus(5, 3), 3, 'getActiveSkillTomeBonus(5, 3) === 3')
  assert.equal(getActiveSkillTomeBonus(5, 7), 4, 'getActiveSkillTomeBonus(5, 7) === 4')
  assert.equal(getActiveSkillTomeBonus(5, 11), 5, 'getActiveSkillTomeBonus(5, 11) === 5')
  console.log('PASS Phase 3 In-game tome schedule (+2@Lv1, +8@Lv22) & Lv 2+ U37.1 skill-point timing')

  // 6. Codec round-trip & stale includeEpicLevels:false migration
  const pinnedEpicCfg: TrPlannerConfig = {
    ...epicBuildCfg,
    requiredFeats: [{ featId: 'scion_of_arborea', pinLevel: 30, pinSlotIndex: 1 }],
  }
  const decodedEpic = decodeTrPlanConfig(encodeTrPlanConfig(pinnedEpicCfg))
  assert.ok(decodedEpic && isEpicPlanningActive(decodedEpic), 'Decoded config must have Lv 21-36 active')
  assert.equal(decodedEpic?.levelUpAbilities[36], 'str', 'Lv 36 levelUpAbility must round-trip')
  assert.equal(decodedEpic?.requiredFeats[0]?.pinLevel, 30, 'Lv 30 pinLevel must round-trip')
  const staleDisabled = sanitizeTrPlannerConfig({ ...pinnedEpicCfg, includeEpicLevels: false })
  assert.ok(
    staleDisabled && isEpicPlanningActive(staleDisabled),
    'Stale persisted includeEpicLevels:false must be stripped so users are not trapped in Heroic-only mode',
  )
  console.log('PASS Phase 3 Codec round-trip & stale toggle migration')

  // 7. Mid-TR Lv 9 + 13 remaining Heroic/Epic/Destiny/Legendary feats (4 Lv 10-20 slots + 12 Lv 21-36 slots)
  const midTrEpicCfg: TrPlannerConfig = {
    ...DEFAULT_TR_PLANNER_CONFIG,
    pinnedLevels: {},
    startingAbilities: { str: 16, dex: 10, con: 14, int: 14, wis: 10, cha: 10 },
    abilityTomes: { ...DEFAULT_ABILITY_TOMES, str: 8, int: 8 },
    levelUpAbilities: makeUniformLevelUps('str'),
    currentProgress: {
      currentLevel: 9,
      takenClassLevels: { artificer: 8, wizard: 1 },
      currentSkillHalfRanks: {
        disable_device: 24,
        intimidate: 2,
        jump: 12,
        open_lock: 14,
        search: 24,
        tumble: 12,
        umd: 24,
      },
      takenFeatIds: ['shield_mastery', 'ism', 'power_attack', 'cleave', 'ic_slashing'],
    },
    requiredFeats: [
      { featId: 'shield_mastery' },
      { featId: 'ism' },
      { featId: 'power_attack' },
      { featId: 'cleave' },
      { featId: 'ic_slashing' },
      // 4 remaining Heroic feats (for Lv 10-20)
      { featId: 'gsm' },
      { featId: 'great_cleave' },
      { featId: 'toughness' },
      { featId: 'quicken' },
      // 5 Epic feats
      { featId: 'overwhelming_critical' },
      { featId: 'strength_of_arms' },
      { featId: 'legendary_strength_of_arms' },
      { featId: 'great_str' },
      { featId: 'great_str' },
      // 3 Epic Destiny feats
      { featId: 'perfect_shield_mastery' },
      { featId: 'doublestrike' },
      { featId: 'titans_blood' },
      // 1 Legendary feat
      { featId: 'scion_of_arborea' },
    ],
  }
  const rMidEpic = optimizeTrPlan(midTrEpicCfg, assignFeatsToSequence)
  assert.equal(
    rMidEpic.feasible,
    true,
    `Mid-TR Lv 9 + 13 remaining Heroic/Epic/Destiny/Legendary feats must be feasible (diagnostics: ${rMidEpic.diagnostics.join('; ')})`,
  )
  const midLeg = rMidEpic.featAssignment!.assignments.find((a) => a.featId === 'scion_of_arborea')!
  assert.equal(midLeg.level, 30, 'Mid-TR Scion of Arborea must schedule at Lv 30')
  const rMidEpicStaleFlag = optimizeTrPlan(
    { ...midTrEpicCfg, includeEpicLevels: false },
    assignFeatsToSequence,
  )
  assert.equal(
    rMidEpicStaleFlag.feasible,
    true,
    'Epic/Destiny/Legendary feats must never be counted against Heroic-only slots even if includeEpicLevels:false is passed',
  )
  console.log('PASS Phase 3 Mid-TR Lv 9 + 13 remaining Lv 10-36 feats')

  // 8. Delete-hover dependent feat cascade (transitive all-of, OR-prereq, duplicate copy)
  const dodgeChain = [
    { featId: 'dodge' },
    { featId: 'mobility' },
    { featId: 'spring_attack' },
    { featId: 'toughness' },
  ]
  const dodgeDeps = getDependentFeatIndicesOnRemove(0, dodgeChain, new Set(), 'dwarf', featMap)
  assert.deepEqual(Array.from(dodgeDeps).sort(), [1, 2], 'Removing Dodge must highlight Mobility and Spring Attack')
  const ocChain = [{ featId: 'ic_slashing' }, { featId: 'overwhelming_critical' }]
  const ocDeps = getDependentFeatIndicesOnRemove(0, ocChain, new Set(), 'dwarf', featMap)
  assert.deepEqual(Array.from(ocDeps), [1], 'Removing last IC feat must highlight Overwhelming Critical')
  const ocTwoIc = [{ featId: 'ic_slashing' }, { featId: 'ic_piercing' }, { featId: 'overwhelming_critical' }]
  assert.equal(
    getDependentFeatIndicesOnRemove(0, ocTwoIc, new Set(), 'dwarf', featMap).size,
    0,
    'Removing one IC feat when another IC feat remains must not highlight Overwhelming Critical',
  )
  const toughChain = [{ featId: 'toughness' }, { featId: 'epic_toughness' }]
  const toughDeps = getDependentFeatIndicesOnRemove(0, toughChain, new Set(), 'dwarf', featMap)
  assert.deepEqual(Array.from(toughDeps), [1], 'Removing Toughness must highlight Epic Toughness')
  console.log('PASS Phase 3 Delete-hover dependent feat cascade')

  // 9. Race catalog completeness (30 races: 18 standard + 12 iconic), Wood Elf, Dhampir, Duergar, and Iconics
  assert.equal(DDO_RACES.length, 30, 'DDO_RACES must contain all 30 playable DDO races (18 standard + 12 iconic)')
  assert.equal(DDO_RACES.filter((r) => !r.isIconic).length, 18, 'Expected 18 standard races')
  assert.equal(DDO_RACES.filter((r) => r.isIconic).length, 12, 'Expected 12 iconic races')
  assert.deepEqual(RACE_MAP.wood_elf.abilityModifiers, { dex: 2, int: -2 })
  assert.deepEqual(RACE_MAP.dhampir.abilityModifiers, { str: 2 })
  assert.deepEqual(RACE_MAP.duergar.abilityModifiers, { str: 1, con: 1 })
  assert.deepEqual(RACE_MAP.dhampir_dark_bargainer.abilityModifiers, { cha: 1, int: 1 })
  assert.equal(RACE_MAP.dhampir_dark_bargainer.forcedLevel1ClassId, 'warlock')
  assert.deepEqual(RACE_MAP.duergar_mindcleaver.abilityModifiers, { str: 1, int: 1 })
  assert.equal(RACE_MAP.duergar_mindcleaver.forcedLevel1ClassId, 'fighter')

  const woodElfCfg: TrPlannerConfig = {
    ...CFG_DWARF_1TUMBLE,
    raceId: 'wood_elf',
    requiredFeats: [],
  }
  assert.equal(optimizeTrPlan(woodElfCfg, assignFeatsToSequence).feasible, true, 'Wood Elf build must optimize cleanly')
  assert.equal(
    optimizeTrPlan({ ...woodElfCfg, raceId: 'dhampir' }, assignFeatsToSequence).feasible,
    true,
    'Dhampir build must optimize cleanly',
  )
  for (const newRaceId of ['wood_elf', 'dhampir', 'duergar', 'dhampir_dark_bargainer', 'duergar_mindcleaver'] as const) {
    assert.equal(
      decodeTrPlanConfig(encodeTrPlanConfig({ ...woodElfCfg, raceId: newRaceId }))?.raceId,
      newRaceId,
      `${newRaceId} raceId must round-trip through URL codec`,
    )
  }
  assert.equal(
    optimizeTrPlan({ ...woodElfCfg, requiredFeats: [{ featId: 'dm_shadow' }] }, assignFeatsToSequence).feasible,
    false,
    'Wood Elf is not eligible for Least Dragonmark of Shadow',
  )
  assert.equal(
    optimizeTrPlan({ ...woodElfCfg, raceId: 'duergar', requiredFeats: [{ featId: 'dm_warding' }] }, assignFeatsToSequence).feasible,
    false,
    'Duergar is not eligible for Least Dragonmark of Warding',
  )
  assert.equal(
    optimizeTrPlan(
      {
        ...woodElfCfg,
        raceId: 'duergar_mindcleaver',
        classSplit: [
          { classId: 'fighter', levels: 1 },
          { classId: 'artificer', levels: 19 },
        ],
        requiredFeats: [{ featId: 'dm_warding' }],
      },
      assignFeatsToSequence,
    ).feasible,
    false,
    'Duergar Mindcleaver is not eligible for Least Dragonmark of Warding',
  )
  const darkBargainerCfg: TrPlannerConfig = {
    ...CFG_DWARF_1TUMBLE,
    raceId: 'dhampir_dark_bargainer',
    classSplit: [
      { classId: 'warlock', levels: 1 },
      { classId: 'artificer', levels: 19 },
    ],
    pinnedLevels: {},
    requiredFeats: [],
  }
  const darkBargainerPlan = optimizeTrPlan(darkBargainerCfg, assignFeatsToSequence)
  assert.equal(darkBargainerPlan.feasible, true, 'Dhampir Dark Bargainer build must optimize cleanly')
  assert.equal(darkBargainerPlan.sequence[0], 'warlock', 'Dhampir Dark Bargainer must take Warlock at Lv 1 without manual pin')
  assert.ok(
    validateConfig({
      ...darkBargainerCfg,
      classSplit: [{ classId: 'artificer', levels: 20 }],
    }).errors.length > 0,
    'Dhampir Dark Bargainer without Warlock must fail config validation',
  )
  const mindcleaverCfg: TrPlannerConfig = {
    ...CFG_DWARF_1TUMBLE,
    raceId: 'duergar_mindcleaver',
    classSplit: [
      { classId: 'fighter', levels: 1 },
      { classId: 'artificer', levels: 19 },
    ],
    pinnedLevels: {},
    requiredFeats: [],
  }
  const mindcleaverPlan = optimizeTrPlan(mindcleaverCfg, assignFeatsToSequence)
  assert.equal(mindcleaverPlan.feasible, true, 'Duergar Mindcleaver build must optimize cleanly')
  assert.equal(mindcleaverPlan.sequence[0], 'fighter', 'Duergar Mindcleaver must take Fighter at Lv 1 without manual pin')
  assert.ok(
    validateConfig({
      ...mindcleaverCfg,
      classSplit: [{ classId: 'artificer', levels: 20 }],
    }).errors.length > 0,
    'Duergar Mindcleaver without Fighter must fail config validation',
  )
  console.log('PASS Phase 3 Race catalog (30 races), traits, Dragonmark exclusions & Iconic L1 rules')

  console.log('ALL PHASE 3 TESTS PASSED!')
}

runPhase1Tests()
runPhase2Tests()
runPhase3Tests()
