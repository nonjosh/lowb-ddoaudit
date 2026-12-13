import AddIcon from '@mui/icons-material/Add'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import {
  Alert,
  Box,
  Button,
  Chip,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'

import {
  ABILITY_IDS,
  ABILITY_LABELS,
  CLASS_MAP,
  DDO_CLASSES,
  DDO_RACES,
  RACE_MAP,
  getBabFromClassCounts,
  validateConfig,
} from '@/domains/trPlanner/ddoData'
import type {
  AbilityId,
  ClassId,
  DdoRaceDef,
  RaceId,
  TrPlannerConfig,
} from '@/domains/trPlanner/types'

import { AbilityIcon, ClassIcon } from './TrPlannerIcons'

function getRaceModifierEntries(race: DdoRaceDef): Array<{ ability: AbilityId; delta: number }> {
  const mods = race.abilityModifiers
  if (!mods) return []
  const positives: Array<{ ability: AbilityId; delta: number }> = []
  const negatives: Array<{ ability: AbilityId; delta: number }> = []
  for (const ab of ABILITY_IDS) {
    const val = mods[ab]
    if (!val) continue
    if (val > 0) positives.push({ ability: ab, delta: val })
    else negatives.push({ ability: ab, delta: val })
  }
  return [...positives, ...negatives]
}

function formatRaceModifierText(race: DdoRaceDef): string {
  const parts = getRaceModifierEntries(race).map(
    ({ ability, delta }) => `${delta > 0 ? `+${delta}` : delta} ${ABILITY_LABELS[ability]}`,
  )
  if (race.abilityModNote) parts.push(race.abilityModNote)
  return parts.join(', ')
}

interface ClassRacePanelProps {
  config: TrPlannerConfig
  onChange: (next: TrPlannerConfig) => void
}

export default function ClassRacePanel({ config, onChange }: ClassRacePanelProps) {
  const race = RACE_MAP[config.raceId]
  const validation = validateConfig(config)
  const totalLevels = config.classSplit.reduce((sum, e) => sum + e.levels, 0)
  const usedBaseClasses = new Set(config.classSplit.map((e) => CLASS_MAP[e.classId].baseClassId))

  const clearFeatSlotPins = () =>
    config.requiredFeats.some((f) => f.pinSlotIndex !== undefined)
      ? config.requiredFeats.map((f) => ({ ...f, pinSlotIndex: undefined }))
      : config.requiredFeats

  const clearProgressSlotPins = (resetSequence = false) => {
    if (!config.currentProgress) return undefined
    const cp = config.currentProgress
    if (!cp.takenFeatPins && !(resetSequence && cp.takenClassSequence)) return cp
    return {
      ...cp,
      ...(cp.takenFeatPins ? { takenFeatPins: undefined } : {}),
      ...(resetSequence && cp.takenClassSequence ? { takenClassSequence: undefined } : {}),
    }
  }

  const handleRaceChange = (raceId: RaceId) => {
    const prevRace = RACE_MAP[config.raceId]
    const nextRace = RACE_MAP[raceId]
    const nextSplit = config.classSplit.map((e) => ({ ...e }))
    const nextPins = { ...config.pinnedLevels }

    if (prevRace.forcedLevel1ClassId && nextPins[1] === prevRace.forcedLevel1ClassId) {
      delete nextPins[1]
    }

    if (nextRace.forcedLevel1ClassId) {
      const forced = nextRace.forcedLevel1ClassId
      const forcedBase = CLASS_MAP[forced].baseClassId
      const existingIdx = nextSplit.findIndex((e) => e.classId === forced)
      if (existingIdx !== -1) {
        if (nextSplit[existingIdx].levels <= 0) {
          nextSplit[existingIdx].levels = 1
        }
      } else {
        const conflictIdx = nextSplit.findIndex((e) => CLASS_MAP[e.classId].baseClassId === forcedBase)
        if (conflictIdx !== -1) {
          nextSplit[conflictIdx] = {
            classId: forced,
            levels: Math.max(1, nextSplit[conflictIdx].levels),
          }
        } else if (nextSplit.length < 3) {
          nextSplit.push({ classId: forced, levels: 1 })
          if (nextSplit[0].levels > 1) nextSplit[0].levels -= 1
        } else {
          const last = nextSplit[nextSplit.length - 1]
          nextSplit[nextSplit.length - 1] = { classId: forced, levels: Math.max(1, last.levels) }
        }
      }
      if (!config.currentProgress) {
        nextPins[1] = forced
      }
    }
    onChange({
      ...config,
      raceId,
      classSplit: nextSplit,
      pinnedLevels: nextPins,
      currentProgress: clearProgressSlotPins(true),
      requiredFeats: clearFeatSlotPins(),
    })
  }

  const handleClassChange = (index: number, classId: ClassId) => {
    const nextSplit = config.classSplit.map((e, i) => (i === index ? { ...e, classId } : e))
    const forcedL1 = RACE_MAP[config.raceId].forcedLevel1ClassId
    onChange({
      ...config,
      classSplit: nextSplit,
      pinnedLevels: forcedL1 && !config.currentProgress ? { 1: forcedL1 } : {},
      currentProgress: clearProgressSlotPins(true),
      requiredFeats: clearFeatSlotPins(),
    })
  }

  const handleLevelsChange = (index: number, raw: string) => {
    const parsed = Math.max(0, Math.min(20, Number.parseInt(raw, 10) || 0))
    const nextSplit = config.classSplit.map((e, i) => (i === index ? { ...e, levels: parsed } : e))
    onChange({
      ...config,
      classSplit: nextSplit,
      currentProgress: clearProgressSlotPins(false),
      requiredFeats: clearFeatSlotPins(),
    })
  }

  const handleAddClass = () => {
    if (config.classSplit.length >= 3) return
    const candidate = DDO_CLASSES.find((c) => !usedBaseClasses.has(c.baseClassId))
    if (!candidate) return
    const nextSplit = [...config.classSplit, { classId: candidate.id, levels: 1 }]
    if (totalLevels >= 20 && nextSplit[0].levels > 1) {
      nextSplit[0] = { ...nextSplit[0], levels: nextSplit[0].levels - 1 }
    }
    onChange({ ...config, classSplit: nextSplit, requiredFeats: clearFeatSlotPins() })
  }

  const handleRemoveClass = (index: number) => {
    if (config.classSplit.length <= 1) return
    const removed = config.classSplit[index]
    const nextSplit = config.classSplit.filter((_, i) => i !== index)
    nextSplit[0] = { ...nextSplit[0], levels: Math.min(20, nextSplit[0].levels + removed.levels) }
    const nextPins = { ...config.pinnedLevels }
    for (const [k, v] of Object.entries(nextPins)) {
      if (v === removed.classId) delete nextPins[Number(k)]
    }
    onChange({
      ...config,
      classSplit: nextSplit,
      pinnedLevels: nextPins,
      currentProgress: clearProgressSlotPins(true),
      requiredFeats: clearFeatSlotPins(),
    })
  }

  const finalBab = getBabFromClassCounts(
    Object.fromEntries(config.classSplit.filter((e) => e.levels > 0).map((e) => [e.classId, e.levels])),
  )

  return (
    <Paper sx={{ p: 2, height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Stack direction="row" alignItems="center" gap={1} sx={{ mb: 0.25 }}>
        <Box
          component="span"
          sx={{
            width: 22,
            height: 22,
            borderRadius: '50%',
            bgcolor: 'rgba(144, 202, 249, 0.16)',
            color: 'primary.light',
            fontSize: '0.74rem',
            fontWeight: 800,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          2
        </Box>
        <Typography variant="subtitle1" fontWeight="bold">
          Race &amp; Class Split
        </Typography>
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ mb: 1.5, display: 'block' }}>
        Choose race and up to 3 classes totaling 20 heroic levels.
      </Typography>

      <Stack spacing={2}>
        {/* Race */}
        <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={1}>
          <FormControl size="small" sx={{ minWidth: 220 }}>
            <InputLabel id="tr-race-label">Race</InputLabel>
            <Select
              labelId="tr-race-label"
              label="Race"
              value={config.raceId}
              onChange={(e) => handleRaceChange(e.target.value as RaceId)}
              renderValue={(val) => RACE_MAP[val as RaceId].name}
            >
              {DDO_RACES.map((r) => {
                const modText = formatRaceModifierText(r)
                return (
                  <MenuItem key={r.id} value={r.id}>
                    <Stack
                      direction="row"
                      alignItems="center"
                      justifyContent="space-between"
                      gap={1.5}
                      sx={{ width: '100%' }}
                    >
                      <span>{r.name}</span>
                      {modText && (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
                        >
                          {modText}
                        </Typography>
                      )}
                    </Stack>
                  </MenuItem>
                )
              })}
            </Select>
          </FormControl>
          {getRaceModifierEntries(race).map(({ ability, delta }) => (
            <Tooltip
              key={ability}
              title="Innate racial ability modifier (include in Section 1 Base scores)"
            >
              <Chip
                size="small"
                color={delta > 0 ? 'success' : 'error'}
                variant="outlined"
                label={
                  <Stack component="span" direction="row" alignItems="center" gap={0.45}>
                    <AbilityIcon abilityId={ability} size={16} />
                    <span>
                      {delta > 0 ? `+${delta}` : delta} {ABILITY_LABELS[ability]}
                    </span>
                  </Stack>
                }
                sx={{ height: 26, fontSize: '0.73rem', fontWeight: 600 }}
              />
            </Tooltip>
          ))}
          {race.abilityModNote && (
            <Tooltip title="Innate racial ability modifier (include in Section 1 Base scores)">
              <Chip
                size="small"
                variant="outlined"
                label={race.abilityModNote}
                sx={{ height: 26, fontSize: '0.72rem' }}
              />
            </Tooltip>
          )}
          {race.extraSkillPointPerLevel && (
            <Chip size="small" color="success" variant="outlined" label="+1 Skill Pt/Lv (+4 at L1)" />
          )}
          {race.extraLevel1Feat && (
            <Chip size="small" color="info" variant="outlined" label="+1 Bonus Feat at L1" />
          )}
          {race.forcedLevel1ClassId && (
            <Chip
              size="small"
              color="warning"
              variant="outlined"
              label={
                <Stack component="span" direction="row" alignItems="center" gap={0.6}>
                  <ClassIcon classId={race.forcedLevel1ClassId} size={20} />
                  <span>Forced L1: {CLASS_MAP[race.forcedLevel1ClassId].name}</span>
                </Stack>
              }
              sx={{ height: 30 }}
            />
          )}
        </Stack>

        {/* Class Split */}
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
            <Typography variant="body2" fontWeight={600}>
              Class Split (up to 3 classes)
            </Typography>
            <Chip
              size="small"
              color={totalLevels === 20 ? 'success' : 'error'}
              label={`Total: ${totalLevels} / 20`}
            />
          </Stack>

          <Stack spacing={1}>
            {config.classSplit.map((entry, idx) => {
              const cls = CLASS_MAP[entry.classId]
              return (
                <Stack
                  key={idx}
                  direction="row"
                  useFlexGap
                  flexWrap={{ xs: 'wrap', sm: 'nowrap' }}
                  alignItems="center"
                  gap={1}
                >
                  <FormControl size="small" sx={{ minWidth: 0, flex: '1 1 200px' }}>
                    <InputLabel id={`tr-class-${idx}-label`}>Class {idx + 1}</InputLabel>
                    <Select
                      labelId={`tr-class-${idx}-label`}
                      label={`Class ${idx + 1}`}
                      value={entry.classId}
                      onChange={(e) => handleClassChange(idx, e.target.value as ClassId)}
                      renderValue={(val) => {
                        const c = CLASS_MAP[val as ClassId]
                        return (
                          <Stack direction="row" alignItems="center" gap={0.75} sx={{ minWidth: 0 }}>
                            <ClassIcon classId={c.id} size={22} />
                            <Box
                              component="span"
                              sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                            >
                              {c.name} ({c.baseSkillPoints}+INT, BAB {c.babRate === 1 ? '1/1' : c.babRate === 0.75 ? '3/4' : '1/2'})
                            </Box>
                          </Stack>
                        )
                      }}
                    >
                      {DDO_CLASSES.map((c) => {
                        const conflict =
                          c.baseClassId !== cls.baseClassId && usedBaseClasses.has(c.baseClassId)
                        return (
                          <MenuItem key={c.id} value={c.id} disabled={conflict}>
                            <Stack direction="row" alignItems="center" gap={0.75}>
                              <ClassIcon classId={c.id} size={22} />
                              <span>
                                {c.name} ({c.baseSkillPoints}+INT, BAB {c.babRate === 1 ? '1/1' : c.babRate === 0.75 ? '3/4' : '1/2'})
                              </span>
                            </Stack>
                          </MenuItem>
                        )
                      })}
                    </Select>
                  </FormControl>

                  <TextField
                    size="small"
                    type="number"
                    label="Levels"
                    value={entry.levels}
                    onChange={(e) => handleLevelsChange(idx, e.target.value)}
                    slotProps={{ htmlInput: { min: 1, max: 20 } }}
                    sx={{ width: 88 }}
                  />

                  <IconButton
                    size="small"
                    aria-label={`Remove class ${idx + 1}`}
                    onClick={() => handleRemoveClass(idx)}
                    disabled={config.classSplit.length <= 1}
                  >
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </Stack>
              )
            })}
          </Stack>

          <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" justifyContent="space-between" gap={1} sx={{ mt: 1 }}>
            <Box>
              {config.classSplit.length < 3 && (
                <Button
                  size="small"
                  startIcon={<AddIcon />}
                  onClick={handleAddClass}
                  sx={{ textTransform: 'none' }}
                >
                  Add Class
                </Button>
              )}
            </Box>
            <Chip
              size="small"
              variant="outlined"
              label={`Final BAB: +${finalBab}`}
              sx={{ height: 24, fontSize: '0.73rem', fontWeight: 600 }}
            />
          </Stack>
        </Box>

        {/* Validation Messages */}
        {validation.errors.map((err) => (
          <Alert key={err} severity="error" sx={{ py: 0.25 }}>
            {err}
          </Alert>
        ))}
        {validation.warnings.map((warn) => (
          <Alert key={warn} severity="warning" sx={{ py: 0.25 }}>
            {warn}
          </Alert>
        ))}
      </Stack>
    </Paper>
  )
}
