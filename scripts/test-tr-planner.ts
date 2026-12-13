import assert from 'node:assert/strict'

import {
  decodeTrPlanConfig,
  encodeTrPlanConfig,
  sanitizeTrPlannerConfig,
} from '../src/domains/trPlanner/configCodec'
import {
  SKILL_MAP,
  getBabFromClassCounts,
  getMaxHalfRanksAtLevel,
  getSkillPointsAtLevel,
  isClassSkill,
  isTrapCapableClass,
  validateConfig,
} from '../src/domains/trPlanner/ddoData'
import {
  DDO_HEROIC_FEATS,
  getAllFeatsMap,
  getPrerequisiteChain,
} from '../src/domains/trPlanner/featData'
import {
  assignFeatsToSequence,
  diagnoseFeatInfeasibility,
  evaluateFeatSlotDrop,
} from '../src/domains/trPlanner/featSolver'
import {
  DEFAULT_ABILITY_TOMES,
  DEFAULT_STARTING_ABILITIES,
  TR_PLANNER_PRESETS,
  makeUniformLevelUps,
} from '../src/domains/trPlanner/presets'
import { evaluateClassLevelSwaps, optimizeTrPlan } from '../src/domains/trPlanner/skillSolver'
import type { ClassId, SkillId, TrPlanResult, TrPlannerConfig } from '../src/domains/trPlanner/types'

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
  const p1 = TR_PLANNER_PRESETS[0].config
  const r1 = optimizeTrPlan(p1)
  assertPlanInvariants(p1, r1, 'Preset 1 (1 Tumble)')
  assert.equal(r1.totalPointsGranted, 142, 'Preset 1 total skill points must be 142')
  assert.equal(getAchieved(r1, 'tumble'), 1, 'Preset 1 tumble')
  assert.equal(getAchieved(r1, 'intimidate'), 23, 'Preset 1 intimidate')
  assert.equal(getAchieved(r1, 'search'), 23, 'Preset 1 search')
  assert.equal(getAchieved(r1, 'disable_device'), 23, 'Preset 1 disable_device')
  assert.equal(getAchieved(r1, 'jump'), 11, 'Preset 1 jump')
  assert.equal(getAchieved(r1, 'umd'), 23, 'Preset 1 umd')
  assert.equal(getAchieved(r1, 'open_lock'), 22, 'Preset 1 open_lock (proven max = 22)')
  console.log(`PASS Preset 1 (1 Tumble): 23/23/23/11/23/22/1 + ${r1.totalSparePoints} spare (${r1.elapsedMs}ms)`)

  // 2. Dwarf 15 Arti / 4 Pal / 1 Wiz (10 Tumble, unconstrained Arti 12 milestone)
  const p2 = TR_PLANNER_PRESETS[1].config
  const r2 = optimizeTrPlan(p2, undefined, { includeTradeoffs: true })
  assertPlanInvariants(p2, r2, 'Preset 2 (10 Tumble)')
  assert.equal(r2.totalPointsGranted, 142)
  assert.equal(getAchieved(r2, 'intimidate'), 23)
  assert.equal(getAchieved(r2, 'search'), 23)
  assert.equal(getAchieved(r2, 'disable_device'), 23)
  assert.equal(getAchieved(r2, 'jump'), 11)
  assert.equal(getAchieved(r2, 'umd'), 23)
  assert.equal(getAchieved(r2, 'tumble'), 10)
  assert.equal(getAchieved(r2, 'open_lock'), 6, 'Preset 2 open_lock (proven max = 6)')
  assert.equal(r2.milestoneReachedLevel, 15, 'Preset 2 reaches 12 Arti at Lv 15')
  console.log(`PASS Preset 2 (10 Tumble): 23/23/23/11/23/10/6, Arti 12 at Lv ${r2.milestoneReachedLevel} (${r2.elapsedMs}ms)`)

  // 3. Same build with hard milestone Arti 12 by Lv <= 14
  const p2Rush14: TrPlannerConfig = {
    ...p2,
    milestone: { classId: 'artificer', classLevel: 12, maxCharacterLevel: 14 },
  }
  const r2Rush14 = optimizeTrPlan(p2Rush14)
  assertPlanInvariants(p2Rush14, r2Rush14, 'Preset 2 (Arti 12 by Lv 14)')
  assert.equal(getAchieved(r2Rush14, 'intimidate'), 23)
  assert.equal(getAchieved(r2Rush14, 'search'), 23)
  assert.equal(getAchieved(r2Rush14, 'disable_device'), 23)
  assert.equal(getAchieved(r2Rush14, 'jump'), 11)
  assert.equal(getAchieved(r2Rush14, 'umd'), 23)
  assert.equal(getAchieved(r2Rush14, 'tumble'), 10)
  assert.equal(getAchieved(r2Rush14, 'open_lock'), 5, 'Arti 12 by Lv 14 open_lock (proven max = 5)')
  assert.ok((r2Rush14.milestoneReachedLevel ?? 99) <= 14)
  console.log(`PASS Preset 2 Rush Lv 14: 23/23/23/11/23/10/5, Arti 12 at Lv ${r2Rush14.milestoneReachedLevel} (${r2Rush14.elapsedMs}ms)`)

  // 4. Human 18 Wiz / 2 Rog (bonus skill pts + INT level-ups at 4/8/12/16)
  const p3 = TR_PLANNER_PRESETS[2].config
  const r3 = optimizeTrPlan(p3)
  assertPlanInvariants(p3, r3, 'Preset 3 (Human 18 Wiz / 2 Rog)')
  assert.equal(r3.sequence[0], 'rogue', 'Rogue must be taken at Level 1 for x4 skill points')
  console.log(`PASS Preset 3 (Human 18 Wiz / 2 Rog): ${r3.totalPointsGranted} pts, ${r3.totalEffectiveRanks} eff ranks (${r3.elapsedMs}ms)`)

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
  // 1. Joint Skill + BAB-gated Feat optimization (Dwarf 15 Arti / 4 Pal / 1 Wiz — THF + Feats preset)
  const thfPreset = TR_PLANNER_PRESETS.find((p) => p.id === 'dwarf-15arti-4pal-1wiz-thf-feats')!
  const rThf = optimizeTrPlan(thfPreset.config, assignFeatsToSequence)
  assertPlanInvariants(thfPreset.config, rThf, 'Phase 2 THF + Feats')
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
    ...thfPreset.config,
    skillPriorities: [
      { skillId: 'intimidate', targetRank: 'max' },
      { skillId: 'search', targetRank: 'max' },
      { skillId: 'disable_device', targetRank: 'max' },
      { skillId: 'balance', targetRank: 7 },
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
    ...thfPreset.config,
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

  // 4. Dwarf Shield + Dragonmark preset (dm_warding, shield_deflection BAB 8, gsm BAB 13)
  const dmPreset = TR_PLANNER_PRESETS.find((p) => p.id === 'dwarf-15arti-4pal-1wiz-shield-dm')!
  const rDm = optimizeTrPlan(dmPreset.config, assignFeatsToSequence)
  assertPlanInvariants(dmPreset.config, rDm, 'Phase 2 Shield + Dragonmark')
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
    ...dmPreset.config,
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
    ...dmPreset.config,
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
    ...dmPreset.config,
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
    ...dmPreset.config,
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
    ...dmPreset.config,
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
  const badPrereqSwap = evaluateFeatSlotDrop(thfFeat, thfSlot, ithfSlot, ithfFeat, thfRows, thfPreset.config, featMap)
  assert.equal(badPrereqSwap.allowed, false, 'Swapping THF and ITHF must be invalid (red)')

  // Cannot move Improved Critical (BAB +8) to Lv 1 (BAB +0)
  const lv1Slot = thfRows[0].availableFeatSlots[0]
  const lv1Feat = thfRows[0].feats.find((f) => !f.isAutoGranted && f.slotIndex === lv1Slot.slotIndex)
  const badBabDrop = evaluateFeatSlotDrop(icFeat, icSlot, lv1Slot, lv1Feat, thfRows, thfPreset.config, featMap)
  assert.equal(badBabDrop.allowed, false, 'Moving IC: Slashing to Lv 1 must be invalid (red)')

  // Moving a feat to an eligible empty slot is allowed (green)
  const openSlotRow = thfRows.find((r) =>
    r.level >= 15 && r.availableFeatSlots.some((s) => s.pool === 'any' && !r.feats.some((f) => !f.isAutoGranted && f.slotIndex === s.slotIndex)),
  )
  if (openSlotRow) {
    const openSlot = openSlotRow.availableFeatSlots.find(
      (s) => s.pool === 'any' && !openSlotRow.feats.some((f) => !f.isAutoGranted && f.slotIndex === s.slotIndex),
    )!
    const goodMove = evaluateFeatSlotDrop(icFeat, icSlot, openSlot, undefined, thfRows, thfPreset.config, featMap)
    assert.equal(goodMove.allowed, true, 'Moving IC: Slashing to open General slot at Lv >= 15 must be allowed (green)')
    assert.equal(goodMove.mode, 'move')
  }

  // pinSlotIndex enforcement on a Human Lv 1 (2 slots: General=0, Human Bonus=1)
  const humanSlotPinCfg: TrPlannerConfig = {
    ...TR_PLANNER_PRESETS[2].config,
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

  // 10. evaluateClassLevelSwaps & preferredSequence preservation
  const p1Res = optimizeTrPlan(TR_PLANNER_PRESETS[0].config, assignFeatsToSequence)
  const swapMap = evaluateClassLevelSwaps(2, p1Res, TR_PLANNER_PRESETS[0].config, assignFeatsToSequence)
  const validSwap = Array.from(swapMap.entries()).find(([, ev]) => ev.mode === 'swap')
  assert.ok(validSwap, 'Preset 1 must have at least one valid skill-preserving class swap from Lv 2')
  const [targetLv, swapEv] = validSwap!
  const pinnedAfterSwap = optimizeTrPlan(
    {
      ...TR_PLANNER_PRESETS[0].config,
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

  // 11. Regression tests from 5-model review:
  // 11a. milestone.maxCharacterLevel must never be violated in exact mode
  const tightMilestoneCfg: TrPlannerConfig = {
    ...TR_PLANNER_PRESETS[2].config,
    milestone: { classId: 'wizard', classLevel: 16, maxCharacterLevel: 17 },
  }
  const rTight = optimizeTrPlan(tightMilestoneCfg, assignFeatsToSequence)
  assert.equal(rTight.feasible, true, 'Wizard 16 by Lv 17 must be feasible')
  assert.ok(
    (rTight.milestoneReachedLevel ?? 99) <= 17,
    `Milestone must be reached by Lv <= 17, got ${rTight.milestoneReachedLevel}`,
  )

  // 11b. Large split (>80k perms) with combined milestone + feat constraints must succeed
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
    milestone: { classId: 'monk', classLevel: 5, maxCharacterLevel: 8 },
    requiredFeats: [{ featId: 'wf_slashing' }, { featId: 'ws_slashing', maxLevel: 9 }],
    customFeats: [],
  }
  const rLarge = optimizeTrPlan(largeSplitCfg, assignFeatsToSequence)
  assert.equal(rLarge.feasible, true, '10 Rog / 5 Mnk / 5 Ftr with Monk 5 <= 8 and WS <= 9 must be feasible')
  assert.ok((rLarge.milestoneReachedLevel ?? 99) <= 8, 'Monk 5 must be reached by Lv <= 8')

  // 11e. Combat style mutual exclusion & validateConfig direct assertions
  const dualStyleCfg: TrPlannerConfig = {
    ...dmPreset.config,
    requiredFeats: [{ featId: 'thf' }, { featId: 'twf' }],
  }
  assert.equal(
    optimizeTrPlan(dualStyleCfg, assignFeatsToSequence).feasible,
    false,
    'THF + TWF together must be rejected',
  )
  const badSplitVal = validateConfig({
    ...TR_PLANNER_PRESETS[0].config,
    classSplit: [
      { classId: 'fighter', levels: 10 },
      { classId: 'dragon_lord', levels: 10 },
    ],
  })
  assert.ok(badSplitVal.errors.length > 0, 'Base class + archetype conflict must produce validation error')

  // 11c. Non-repeatable duplicate feat and exceeding maxRepeats must be rejected
  const dupFeatCfg: TrPlannerConfig = {
    ...dmPreset.config,
    requiredFeats: [{ featId: 'dodge' }, { featId: 'dodge' }],
  }
  assert.equal(
    optimizeTrPlan(dupFeatCfg, assignFeatsToSequence).feasible,
    false,
    'Duplicate non-repeatable feat must be rejected',
  )
  const overRepeatCfg: TrPlannerConfig = {
    ...dmPreset.config,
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

  // 11d. URL codec & sanitizeTrPlannerConfig round-trip + malformed/prototype-pollution defense
  const encoded = encodeTrPlanConfig(TR_PLANNER_PRESETS[0].config)
  const decoded = decodeTrPlanConfig(encoded)
  assert.ok(decoded, 'Valid encoded config must decode cleanly')
  assert.equal(decoded!.raceId, TR_PLANNER_PRESETS[0].config.raceId)
  assert.equal(sanitizeTrPlannerConfig(null), null)
  assert.equal(sanitizeTrPlannerConfig({ classSplit: [], skillPriorities: [] }), null)
  const sanitized = sanitizeTrPlannerConfig({
    raceId: '__proto__',
    classSplit: [{ classId: 'constructor', levels: 99 }, { classId: 'artificer', levels: 20 }],
    skillPriorities: [{ skillId: 'toString', targetRank: 'max' }, { skillId: 'umd', targetRank: 999 }],
    pinnedLevels: { __proto__: 'artificer', 1: 'artificer', 99: 'artificer' },
  })
  assert.ok(sanitized, 'Partially valid payload should sanitize cleanly')
  assert.equal(sanitized!.raceId, TR_PLANNER_PRESETS[0].config.raceId)
  assert.equal(sanitized!.classSplit.length, 1)
  assert.equal(sanitized!.classSplit[0].classId, 'artificer')
  assert.equal(sanitized!.skillPriorities.length, 1)
  assert.equal(sanitized!.skillPriorities[0].targetRank, 23)
  console.log('PASS Phase 2 Review regression tests (milestone, large split, repeats, sanitizer)')

  // 12. Dragging the only Wizard level when Quicken Spell is pinned to its Wiz Bonus slot
  const wizQuickenBase: TrPlannerConfig = {
    ...TR_PLANNER_PRESETS[0].config,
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

  // 12b. pinSlotIndex follows the new Wizard Bonus slot; maxLevel below the new level is cleared;
  //      'any'-pool pins stay put; no pins => same array identity
  const newWizSlot = rAfterWizSwap.rows[newWizLv - 1].availableFeatSlots.find((s) => s.pool === 'wizard')!
  assert.equal(
    wizSwapEv.adjustedRequiredFeats![0].pinSlotIndex,
    newWizSlot.slotIndex,
    'pinSlotIndex must equal the new Wizard Bonus slot index',
  )
  const maxLvCfg: TrPlannerConfig = {
    ...wizPinnedCfg,
    requiredFeats: [{ featId: 'quicken', pinLevel: wizLv, pinSlotIndex: wizSlot.slotIndex, maxLevel: wizLv }],
  }
  const rMaxLv = optimizeTrPlan(maxLvCfg, assignFeatsToSequence)
  assert.equal(rMaxLv.feasible, true, 'Wizard 1 pinned with maxLevel = wizLv must be feasible')
  const maxLvSwap = Array.from(
    evaluateClassLevelSwaps(wizLv, rMaxLv, maxLvCfg, assignFeatsToSequence).entries(),
  ).find(([lv, ev]) => ev.mode === 'swap' && lv > wizLv)
  assert.ok(maxLvSwap, 'Expected at least one valid later-level swap for Wizard 1')
  assert.equal(
    maxLvSwap[1].adjustedRequiredFeats![0].maxLevel,
    undefined,
    'maxLevel below the new level must be cleared',
  )
  assert.ok(
    maxLvSwap[1].reason.includes('pinned feat max level cleared'),
    'Swap reason must disclose cleared maxLevel',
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
  console.log('PASS Phase 2 Remap polish (pinSlotIndex, maxLevel clear, any-pool, identity)')

  console.log('ALL PHASE 2 TESTS PASSED!')
}

runPhase1Tests()
runPhase2Tests()
