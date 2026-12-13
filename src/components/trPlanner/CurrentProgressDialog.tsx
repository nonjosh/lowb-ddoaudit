import CheckIcon from '@mui/icons-material/Check'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useMemo, useState } from 'react'

import {
  CLASS_MAP,
  RACE_MAP,
  SKILL_MAP,
  STANDARD_FEAT_LEVELS,
  getMaxHalfRanksAtLevel,
} from '@/domains/trPlanner/ddoData'
import { DDO_HEROIC_FEATS, getAllFeatsMap } from '@/domains/trPlanner/featData'
import type {
  ClassId,
  CurrentBuildProgress,
  DdoFeatDef,
  SkillId,
  TrPlannerConfig,
} from '@/domains/trPlanner/types'

import { ClassIcon, FeatIcon, SkillIcon } from './TrPlannerIcons'

interface CurrentProgressDialogProps {
  open: boolean
  config: TrPlannerConfig
  onClose: () => void
  onApply: (progress: CurrentBuildProgress) => void
  onClear: () => void
}

function buildInitialTakenClasses(config: TrPlannerConfig): Partial<Record<ClassId, number>> {
  if (config.currentProgress?.takenClassLevels) {
    return { ...config.currentProgress.takenClassLevels }
  }
  const activeSplit = config.classSplit.filter((e) => e.levels > 0)
  const forcedL1 = RACE_MAP[config.raceId].forcedLevel1ClassId
  if (forcedL1 && activeSplit.some((e) => e.classId === forcedL1)) {
    return { [forcedL1]: 1 }
  }
  if (activeSplit.length > 0) {
    return { [activeSplit[0].classId]: 1 }
  }
  return {}
}

function buildInitialSkillDrafts(config: TrPlannerConfig): Partial<Record<SkillId, string>> {
  const drafts: Partial<Record<SkillId, string>> = {}
  const existing = config.currentProgress?.currentSkillHalfRanks ?? {}
  for (const item of config.skillPriorities) {
    const half = existing[item.skillId] ?? 0
    drafts[item.skillId] = half > 0 ? String(half / 2) : '0'
  }
  return drafts
}

function CurrentProgressDialogForm({
  config,
  onClose,
  onApply,
  onClear,
}: Omit<CurrentProgressDialogProps, 'open'>) {
  const activeSplit = useMemo(
    () => config.classSplit.filter((e) => e.levels > 0),
    [config.classSplit],
  )
  const forcedL1 = RACE_MAP[config.raceId].forcedLevel1ClassId

  const [takenClasses, setTakenClasses] = useState<Partial<Record<ClassId, number>>>(() =>
    buildInitialTakenClasses(config),
  )
  const currentLevel = useMemo(
    () => activeSplit.reduce((sum, e) => sum + (takenClasses[e.classId] ?? 0), 0),
    [activeSplit, takenClasses],
  )
  const effectiveDisplayLv = Math.max(1, Math.min(19, currentLevel || 1))
  const [skillDrafts, setSkillDrafts] = useState<Partial<Record<SkillId, string>>>(() =>
    buildInitialSkillDrafts(config),
  )
  const [takenFeatIds, setTakenFeatIds] = useState<string[]>(
    () => config.currentProgress?.takenFeatIds ?? [],
  )
  const [extraFeatInput, setExtraFeatInput] = useState('')

  const featMap = useMemo(() => getAllFeatsMap(config.customFeats), [config.customFeats])
  const allFeats = useMemo(
    () => [...DDO_HEROIC_FEATS, ...config.customFeats],
    [config.customFeats],
  )
  const requiredFeatIdSet = useMemo(
    () => new Set(config.requiredFeats.map((f) => f.featId)),
    [config.requiredFeats],
  )
  const uniqueRequiredFeats = useMemo(() => {
    const seen = new Set<string>()
    const list: DdoFeatDef[] = []
    for (const entry of config.requiredFeats) {
      if (seen.has(entry.featId)) continue
      seen.add(entry.featId)
      const def = featMap.get(entry.featId)
      if (def && (def.tier ?? 'heroic') === 'heroic') list.push(def)
    }
    return list
  }, [config.requiredFeats, featMap])

  const prefixSlotsCount = useMemo(() => {
    const race = RACE_MAP[config.raceId]
    let count = STANDARD_FEAT_LEVELS.filter((lv) => lv <= currentLevel).length
    if (race.extraLevel1Feat && currentLevel >= 1) count += 1
    for (const e of activeSplit) {
      const taken = takenClasses[e.classId] ?? 0
      if (taken <= 0) continue
      count += CLASS_MAP[e.classId].bonusFeatLevels.filter((lv) => lv <= taken).length
    }
    return count
  }, [activeSplit, config.raceId, currentLevel, takenClasses])

  const extraTakenFeats = useMemo(
    () => takenFeatIds.filter((id) => !requiredFeatIdSet.has(id)),
    [requiredFeatIdSet, takenFeatIds],
  )

  const handleToggleTakenFeat = (featId: string) => {
    setTakenFeatIds((prev) =>
      prev.includes(featId) ? prev.filter((id) => id !== featId) : [...prev, featId],
    )
  }

  const handleAddExtraTakenFeat = (feat: DdoFeatDef | null) => {
    setExtraFeatInput('')
    if (!feat) return
    setTakenFeatIds((prev) => (prev.includes(feat.id) ? prev : [...prev, feat.id]))
  }

  const seenAtCurrent = useMemo(() => {
    const set = new Set<ClassId>()
    for (const e of activeSplit) {
      if ((takenClasses[e.classId] ?? 0) > 0) set.add(e.classId)
    }
    return set
  }, [activeSplit, takenClasses])

  const validationErrors = useMemo(() => {
    const errs: string[] = []
    if (currentLevel < 1 || currentLevel > 19) {
      errs.push('Enter between 1 and 19 total class levels taken so far.')
      return errs
    }
    if (forcedL1 && (takenClasses[forcedL1] ?? 0) < 1) {
      errs.push(`${RACE_MAP[config.raceId].name} must have at least 1 level of ${CLASS_MAP[forcedL1].name}.`)
    }
    for (const item of config.skillPriorities) {
      const raw = (skillDrafts[item.skillId] ?? '0').trim()
      const parsed = raw === '' ? 0 : Number(raw)
      const capHalf = getMaxHalfRanksAtLevel(item.skillId, seenAtCurrent, currentLevel)
      const capRank = capHalf / 2
      if (!Number.isFinite(parsed) || parsed < 0) {
        errs.push(`${SKILL_MAP[item.skillId].name} must be a non-negative number.`)
      } else if (Math.abs(parsed * 2 - Math.round(parsed * 2)) > 1e-6) {
        errs.push(`${SKILL_MAP[item.skillId].name} must be in 0.5 rank increments (e.g. 6 or 6.5).`)
      } else if (Math.round(parsed * 2) > capHalf) {
        errs.push(`${SKILL_MAP[item.skillId].name} (${parsed}) exceeds Lv ${currentLevel} cap (${capRank}).`)
      }
    }
    return errs
  }, [config.raceId, config.skillPriorities, currentLevel, forcedL1, seenAtCurrent, skillDrafts, takenClasses])

  const handleTakenClassChange = (classId: ClassId, maxAllowed: number, raw: string) => {
    const parsed = Number.parseInt(raw, 10)
    const clamped = Number.isFinite(parsed) ? Math.max(0, Math.min(maxAllowed, parsed)) : 0
    setTakenClasses((prev) => ({ ...prev, [classId]: clamped }))
  }

  const handleSubmit = () => {
    if (validationErrors.length > 0) return
    const cleanedTaken: Partial<Record<ClassId, number>> = {}
    for (const e of activeSplit) {
      const n = takenClasses[e.classId] ?? 0
      if (n > 0) cleanedTaken[e.classId] = n
    }
    const cleanedSkills: Partial<Record<SkillId, number>> = {}
    for (const item of config.skillPriorities) {
      const raw = (skillDrafts[item.skillId] ?? '0').trim()
      const parsed = raw === '' ? 0 : Number(raw)
      const half = Math.round(parsed * 2)
      if (half > 0) cleanedSkills[item.skillId] = half
    }
    // Preserve existing takenClassSequence if takenClassLevels is unchanged or only extended
    let preservedSeq: ClassId[] | undefined
    const prevCp = config.currentProgress
    let classCountsCompatible = false
    if (prevCp) {
      const prevCounts = new Map<ClassId, number>()
      if (prevCp.takenClassSequence && prevCp.takenClassSequence.length === prevCp.currentLevel) {
        for (const c of prevCp.takenClassSequence) {
          prevCounts.set(c, (prevCounts.get(c) ?? 0) + 1)
        }
      } else {
        for (const [k, v] of Object.entries(prevCp.takenClassLevels)) {
          if ((v ?? 0) > 0) prevCounts.set(k as ClassId, v!)
        }
      }
      let canExtend = currentLevel >= prevCp.currentLevel
      if (canExtend) {
        for (const [c, cnt] of prevCounts) {
          if ((cleanedTaken[c] ?? 0) < cnt) {
            canExtend = false
            break
          }
        }
      }
      classCountsCompatible = canExtend
      if (canExtend && prevCp.takenClassSequence && prevCp.takenClassSequence.length === prevCp.currentLevel) {
        const nextSeq = prevCp.takenClassSequence.slice()
        for (const e of activeSplit) {
          const extra = (cleanedTaken[e.classId] ?? 0) - (prevCounts.get(e.classId) ?? 0)
          for (let k = 0; k < extra; k++) nextSeq.push(e.classId)
        }
        if (nextSeq.length === currentLevel) {
          preservedSeq = nextSeq
        }
      }
    }

    // Preserve takenFeatPins for unchanged takenFeatIds whenever class counts were preserved/extended
    let preservedFeatPins: Array<{ level: number; slotIndex: number } | null> | undefined
    if (classCountsCompatible && prevCp?.takenFeatIds && prevCp.takenFeatPins && takenFeatIds.length > 0) {
      const usedOldIdx = new Set<number>()
      const nextPins: Array<{ level: number; slotIndex: number } | null> = []
      let hasAnyPin = false
      for (const fid of takenFeatIds) {
        const oldIdx = prevCp.takenFeatIds.findIndex(
          (oldFid, i) => oldFid === fid && !usedOldIdx.has(i),
        )
        if (oldIdx !== -1 && prevCp.takenFeatPins[oldIdx]) {
          usedOldIdx.add(oldIdx)
          nextPins.push(prevCp.takenFeatPins[oldIdx])
          hasAnyPin = true
        } else {
          nextPins.push(null)
        }
      }
      if (hasAnyPin) preservedFeatPins = nextPins
    }

    onApply({
      currentLevel,
      takenClassLevels: cleanedTaken,
      ...(preservedSeq ? { takenClassSequence: preservedSeq } : {}),
      currentSkillHalfRanks: cleanedSkills,
      ...(takenFeatIds.length > 0 ? { takenFeatIds } : {}),
      ...(preservedFeatPins ? { takenFeatPins: preservedFeatPins } : {}),
    })
  }

  return (
    <>
      <DialogTitle>Resume Mid-TR (Lock Current Progress)</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            Enter your class levels already taken, current trained base skill ranks, and already-taken
            feats. Levels 1–{effectiveDisplayLv} will be locked and the planner will optimize levels{' '}
            {Math.min(20, effectiveDisplayLv + 1)}–20.
          </Typography>

          {/* Taken Class Levels (Current Level derived automatically) */}
          <Box>
            <Stack
              direction="row"
              useFlexGap
              flexWrap="wrap"
              alignItems="center"
              justifyContent="space-between"
              gap={1}
              sx={{ mb: 1 }}
            >
              <Typography variant="caption" color="text.secondary" fontWeight={700}>
                Classes Taken So Far
              </Typography>
              <Chip
                size="small"
                color={currentLevel >= 1 && currentLevel <= 19 ? 'primary' : 'error'}
                label={`Current Level: Lv ${currentLevel}`}
                sx={{ height: 22, fontSize: '0.72rem', fontWeight: 700 }}
              />
            </Stack>
            <Stack spacing={1}>
              {activeSplit.map((entry) => {
                const cls = CLASS_MAP[entry.classId]
                return (
                  <Stack
                    key={entry.classId}
                    direction="row"
                    alignItems="center"
                    justifyContent="space-between"
                    gap={1.5}
                  >
                    <Stack direction="row" alignItems="center" gap={0.75}>
                      <ClassIcon classId={entry.classId} size={22} />
                      <Typography variant="body2" fontWeight={600}>
                        {cls.name}
                      </Typography>
                      {forcedL1 === entry.classId && (
                        <Chip size="small" variant="outlined" color="warning" label="Iconic L1" sx={{ height: 20, fontSize: '0.68rem' }} />
                      )}
                    </Stack>
                    <Stack direction="row" alignItems="center" gap={0.75}>
                      <TextField
                        size="small"
                        type="number"
                        value={takenClasses[entry.classId] ?? 0}
                        onChange={(e) => handleTakenClassChange(entry.classId, entry.levels, e.target.value)}
                        slotProps={{
                          htmlInput: {
                            min: forcedL1 === entry.classId ? 1 : 0,
                            max: entry.levels,
                            'aria-label': `${cls.name} levels taken`,
                          },
                        }}
                        sx={{ width: 78 }}
                      />
                      <Typography variant="caption" color="text.secondary" sx={{ minWidth: 32 }}>
                        / {entry.levels}
                      </Typography>
                    </Stack>
                  </Stack>
                )
              })}
            </Stack>
          </Box>

          <Divider />

          {/* Current Trained Skill Ranks */}
          <Box>
            <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ display: 'block', mb: 0.25 }}>
              Current Trained Base Skill Ranks (at Lv {currentLevel})
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
              Use trained ranks only (exclude ability mod, gear, enhancements, and tomes). Half-ranks (e.g. 6.5) are supported.
            </Typography>
            {config.skillPriorities.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No skills selected in Skill Priorities.
              </Typography>
            ) : (
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                  gap: 1,
                }}
              >
                {config.skillPriorities.map((item) => {
                  const skill = SKILL_MAP[item.skillId]
                  const capHalf = getMaxHalfRanksAtLevel(item.skillId, seenAtCurrent, effectiveDisplayLv)
                  const capRank = capHalf / 2
                  return (
                    <Stack
                      key={item.skillId}
                      direction="row"
                      alignItems="center"
                      justifyContent="space-between"
                      gap={1}
                      sx={{
                        px: 1,
                        py: 0.6,
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 1,
                      }}
                    >
                      <Stack direction="row" alignItems="center" gap={0.75} sx={{ minWidth: 0 }}>
                        <SkillIcon skillId={item.skillId} size={20} />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" fontWeight={600} noWrap>
                            {skill.name}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1 }}>
                            Cap: {capRank}
                          </Typography>
                        </Box>
                      </Stack>
                      <TextField
                        size="small"
                        type="number"
                        value={skillDrafts[item.skillId] ?? '0'}
                        onChange={(e) =>
                          setSkillDrafts((prev) => ({ ...prev, [item.skillId]: e.target.value }))
                        }
                        slotProps={{
                          htmlInput: {
                            min: 0,
                            max: capRank,
                            step: 0.5,
                            'aria-label': `${skill.name} current trained ranks`,
                          },
                        }}
                        sx={{ width: 78, flexShrink: 0 }}
                      />
                    </Stack>
                  )
                })}
              </Box>
            )}
          </Box>

          <Divider />

          {/* Already-Taken Feats */}
          <Box>
            <Stack
              direction="row"
              useFlexGap
              flexWrap="wrap"
              alignItems="center"
              justifyContent="space-between"
              gap={1}
              sx={{ mb: 0.5 }}
            >
              <Typography variant="caption" color="text.secondary" fontWeight={700}>
                Already-Taken Feats (Lv 1–{currentLevel})
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                color={takenFeatIds.length > prefixSlotsCount ? 'warning' : 'default'}
                label={`Taken: ${takenFeatIds.length} / ${prefixSlotsCount} slots`}
                sx={{ height: 22, fontSize: '0.7rem' }}
              />
            </Stack>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
              Mark feats you already took so they satisfy prerequisites and only remaining feats are scheduled in Lv {Math.min(20, currentLevel + 1)}–20.
            </Typography>

            {uniqueRequiredFeats.length > 0 && (
              <Stack direction="row" useFlexGap flexWrap="wrap" gap={0.75} sx={{ mb: 1.25 }}>
                {uniqueRequiredFeats.map((def) => {
                  const isTaken = takenFeatIds.includes(def.id)
                  return (
                    <Chip
                      key={def.id}
                      size="small"
                      clickable
                      color={isTaken ? 'secondary' : 'default'}
                      variant={isTaken ? 'filled' : 'outlined'}
                      onClick={() => handleToggleTakenFeat(def.id)}
                      label={
                        <Stack component="span" direction="row" alignItems="center" gap={0.5}>
                          <FeatIcon featId={def.id} category={def.category} size={18} />
                          <span>{def.name}</span>
                          {isTaken && <CheckIcon sx={{ fontSize: 14 }} />}
                        </Stack>
                      }
                      sx={{ height: 28, fontSize: '0.74rem', fontWeight: isTaken ? 700 : 500 }}
                    />
                  )
                })}
              </Stack>
            )}

            <Autocomplete
              size="small"
              options={allFeats}
              groupBy={(o) => o.category}
              getOptionLabel={(o) => o.name}
              value={null}
              inputValue={extraFeatInput}
              onInputChange={(_, val, reason) => setExtraFeatInput(reason === 'reset' ? '' : val)}
              onChange={(_, val) => handleAddExtraTakenFeat(val)}
              clearOnBlur
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Add other taken feat (optional)"
                  placeholder="Search any heroic feat already taken..."
                />
              )}
            />

            {extraTakenFeats.length > 0 && (
              <Stack direction="row" useFlexGap flexWrap="wrap" gap={0.75} sx={{ mt: 1 }}>
                {extraTakenFeats.map((fid) => {
                  const def = featMap.get(fid)
                  return (
                    <Chip
                      key={fid}
                      size="small"
                      color="secondary"
                      variant="outlined"
                      onDelete={() => handleToggleTakenFeat(fid)}
                      label={
                        <Stack component="span" direction="row" alignItems="center" gap={0.5}>
                          <FeatIcon featId={fid} category={def?.category} size={18} />
                          <span>{def?.name ?? fid}</span>
                        </Stack>
                      }
                      sx={{ height: 26, fontSize: '0.73rem' }}
                    />
                  )
                })}
              </Stack>
            )}
          </Box>

          {validationErrors.length > 0 && (
            <Alert severity="error" sx={{ py: 0.25 }}>
              {validationErrors[0]}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ justifyContent: 'space-between', px: 2.5, py: 1.5 }}>
        <Box>
          {config.currentProgress && (
            <Button color="error" onClick={onClear} sx={{ textTransform: 'none' }}>
              Clear Progress
            </Button>
          )}
        </Box>
        <Stack direction="row" gap={1}>
          <Button onClick={onClose} sx={{ textTransform: 'none' }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            disabled={validationErrors.length > 0}
            onClick={handleSubmit}
            sx={{ textTransform: 'none' }}
          >
            Apply &amp; Optimize Lv {Math.min(20, currentLevel + 1)}–20
          </Button>
        </Stack>
      </DialogActions>
    </>
  )
}

export default function CurrentProgressDialog({
  open,
  config,
  onClose,
  onApply,
  onClear,
}: CurrentProgressDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      {open && (
        <CurrentProgressDialogForm
          config={config}
          onClose={onClose}
          onApply={onApply}
          onClear={onClear}
        />
      )}
    </Dialog>
  )
}
