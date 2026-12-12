import AddIcon from '@mui/icons-material/Add'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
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
  Typography,
} from '@mui/material'
import { useState } from 'react'

import {
  ABILITY_IDS,
  ABILITY_LABELS,
  CLASS_MAP,
  DDO_CLASSES,
  DDO_RACES,
  LEVEL_UP_MILESTONES,
  RACE_MAP,
  validateConfig,
} from '@/domains/trPlanner/ddoData'
import { makeUniformLevelUps } from '@/domains/trPlanner/presets'
import type {
  AbilityId,
  ClassId,
  LevelUpMilestone,
  RaceId,
  TrPlannerConfig,
} from '@/domains/trPlanner/types'

import { ClassIcon } from './TrPlannerIcons'

interface CharacterConfigPanelProps {
  config: TrPlannerConfig
  onChange: (next: TrPlannerConfig) => void
  highlightedAbilities?: Set<AbilityId>
  showAllAbilities?: boolean
}

export default function CharacterConfigPanel({
  config,
  onChange,
  highlightedAbilities,
  showAllAbilities = false,
}: CharacterConfigPanelProps) {
  const [abilityDrafts, setAbilityDrafts] = useState<Partial<Record<AbilityId, string>>>({})
  const race = RACE_MAP[config.raceId]
  const validation = validateConfig(config)
  const totalLevels = config.classSplit.reduce((sum, e) => sum + e.levels, 0)
  const usedBaseClasses = new Set(config.classSplit.map((e) => CLASS_MAP[e.classId].baseClassId))

  const allLevelUpsSame = LEVEL_UP_MILESTONES.every(
    (m) => config.levelUpAbilities[m] === config.levelUpAbilities[4],
  )
  const uniformLevelUpValue: AbilityId | 'custom' = allLevelUpsSame
    ? config.levelUpAbilities[4]
    : 'custom'

  const clearFeatSlotPins = () =>
    config.requiredFeats.some((f) => f.pinSlotIndex !== undefined)
      ? config.requiredFeats.map((f) => ({ ...f, pinSlotIndex: undefined }))
      : config.requiredFeats

  const handleRaceChange = (raceId: RaceId) => {
    const prevRace = RACE_MAP[config.raceId]
    const nextRace = RACE_MAP[raceId]
    const nextSplit = config.classSplit.map((e) => ({ ...e }))
    const nextPins = { ...config.pinnedLevels }
    let nextMilestone = config.milestone

    // Clear old Iconic forced L1 pin when switching away from an Iconic race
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
          if (nextMilestone?.classId === nextSplit[conflictIdx].classId) nextMilestone = undefined
          nextSplit[conflictIdx] = {
            classId: forced,
            levels: Math.max(1, nextSplit[conflictIdx].levels),
          }
        } else if (nextSplit.length < 3) {
          nextSplit.push({ classId: forced, levels: 1 })
          if (nextSplit[0].levels > 1) nextSplit[0].levels -= 1
        } else {
          const last = nextSplit[nextSplit.length - 1]
          if (nextMilestone?.classId === last.classId) nextMilestone = undefined
          nextSplit[nextSplit.length - 1] = { classId: forced, levels: Math.max(1, last.levels) }
        }
      }
      nextPins[1] = forced
    }
    onChange({
      ...config,
      raceId,
      classSplit: nextSplit,
      pinnedLevels: nextPins,
      milestone: nextMilestone,
      requiredFeats: clearFeatSlotPins(),
    })
  }

  const handleClassChange = (index: number, classId: ClassId) => {
    const prevClassId = config.classSplit[index]?.classId
    const nextSplit = config.classSplit.map((e, i) => (i === index ? { ...e, classId } : e))
    const nextMilestone =
      config.milestone?.classId === prevClassId ? undefined : config.milestone
    onChange({
      ...config,
      classSplit: nextSplit,
      pinnedLevels: {},
      milestone: nextMilestone,
      requiredFeats: clearFeatSlotPins(),
    })
  }

  const handleLevelsChange = (index: number, raw: string) => {
    const parsed = Math.max(0, Math.min(20, Number.parseInt(raw, 10) || 0))
    const targetClassId = config.classSplit[index]?.classId
    const nextSplit = config.classSplit.map((e, i) => (i === index ? { ...e, levels: parsed } : e))
    let nextMilestone = config.milestone
    if (nextMilestone && nextMilestone.classId === targetClassId) {
      if (parsed <= 0) {
        nextMilestone = undefined
      } else if (nextMilestone.classLevel > parsed) {
        nextMilestone = { ...nextMilestone, classLevel: parsed }
      }
    }
    onChange({
      ...config,
      classSplit: nextSplit,
      milestone: nextMilestone,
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
    nextSplit[0] = { ...nextSplit[0], levels: nextSplit[0].levels + removed.levels }
    const nextPins = { ...config.pinnedLevels }
    for (const [k, v] of Object.entries(nextPins)) {
      if (v === removed.classId) delete nextPins[Number(k)]
    }
    const nextMilestone =
      config.milestone?.classId === removed.classId ? undefined : config.milestone
    onChange({
      ...config,
      classSplit: nextSplit,
      pinnedLevels: nextPins,
      milestone: nextMilestone,
      requiredFeats: clearFeatSlotPins(),
    })
  }

  const handleAbilityInputChange = (ability: AbilityId, raw: string) => {
    setAbilityDrafts((prev) => ({ ...prev, [ability]: raw }))
    const parsed = Number.parseInt(raw, 10)
    if (Number.isFinite(parsed) && parsed >= 6 && parsed <= 24) {
      onChange({
        ...config,
        startingAbilities: { ...config.startingAbilities, [ability]: parsed },
      })
    }
  }

  const handleAbilityInputBlur = (ability: AbilityId) => {
    const raw = abilityDrafts[ability]
    setAbilityDrafts((prev) => {
      const next = { ...prev }
      delete next[ability]
      return next
    })
    if (raw === undefined) return
    const parsed = Number.parseInt(raw, 10)
    const clamped = Number.isFinite(parsed) ? Math.max(6, Math.min(24, parsed)) : config.startingAbilities[ability]
    if (clamped !== config.startingAbilities[ability]) {
      onChange({
        ...config,
        startingAbilities: { ...config.startingAbilities, [ability]: clamped },
      })
    }
  }

  const handleTomeChange = (ability: AbilityId, value: number) => {
    const clamped = Math.max(0, Math.min(8, value))
    onChange({
      ...config,
      abilityTomes: { ...config.abilityTomes, [ability]: clamped },
    })
  }

  const handleUniformLevelUp = (val: AbilityId | 'custom') => {
    if (val === 'custom') return
    onChange({ ...config, levelUpAbilities: makeUniformLevelUps(val) })
  }

  const handleSingleLevelUp = (milestone: LevelUpMilestone, ability: AbilityId) => {
    onChange({
      ...config,
      levelUpAbilities: { ...config.levelUpAbilities, [milestone]: ability },
    })
  }

  const handleMilestoneClassChange = (val: string) => {
    if (!val) {
      onChange({ ...config, milestone: undefined })
      return
    }
    const classId = val as ClassId
    const entry = config.classSplit.find((e) => e.classId === classId)
    const defaultLv = Math.min(12, entry?.levels ?? 1)
    onChange({
      ...config,
      milestone: {
        classId,
        classLevel: defaultLv,
      },
    })
  }

  return (
    <Paper sx={{ p: 2, height: '100%' }}>
      <Typography variant="subtitle1" fontWeight="bold" sx={{ mb: 1.5 }}>
        1. Character, Class Split &amp; Intelligence
      </Typography>

      <Stack spacing={2}>
        {/* Race */}
        <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={1.5}>
          <FormControl size="small" sx={{ minWidth: 220 }}>
            <InputLabel id="tr-race-label">Race</InputLabel>
            <Select
              labelId="tr-race-label"
              label="Race"
              value={config.raceId}
              onChange={(e) => handleRaceChange(e.target.value as RaceId)}
            >
              {DDO_RACES.map((r) => (
                <MenuItem key={r.id} value={r.id}>
                  {r.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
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
          {race.intModNote && (
            <Typography variant="caption" color="text.secondary">
              {race.intModNote}
            </Typography>
          )}
        </Stack>

        {/* Class Split */}
        <Box>
          <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" justifyContent="space-between" gap={1} sx={{ mb: 1 }}>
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

          {config.classSplit.length < 3 && (
            <Button
              size="small"
              startIcon={<AddIcon />}
              onClick={handleAddClass}
              sx={{ mt: 1, textTransform: 'none' }}
            >
              Add Class
            </Button>
          )}
        </Box>

        {/* Starting INT, INT Tome, Level-Up Ability Increases */}
        <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={1.5}>
          <TextField
            size="small"
            type="number"
            label={highlightedAbilities?.has('int') ? 'Starting INT (Feat Req)' : 'Starting INT'}
            value={abilityDrafts.int ?? String(config.startingAbilities.int)}
            onChange={(e) => handleAbilityInputChange('int', e.target.value)}
            onBlur={() => handleAbilityInputBlur('int')}
            slotProps={{ htmlInput: { min: 6, max: 24 } }}
            sx={{
              width: highlightedAbilities?.has('int') ? 156 : 120,
              ...(highlightedAbilities?.has('int')
                ? { '& .MuiOutlinedInput-notchedOutline': { borderColor: 'primary.main' } }
                : {}),
            }}
          />

          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel id="tr-int-tome-label">INT Tome</InputLabel>
            <Select
              labelId="tr-int-tome-label"
              label="INT Tome"
              value={config.abilityTomes.int}
              onChange={(e) => handleTomeChange('int', Number(e.target.value))}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((t) => (
                <MenuItem key={t} value={t}>
                  {t === 0 ? 'None (+0)' : `+${t} Tome`}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 160 }}>
            <InputLabel id="tr-levelup-stat-label">Level-Up Stats (4–20)</InputLabel>
            <Select
              labelId="tr-levelup-stat-label"
              label="Level-Up Stats (4–20)"
              value={uniformLevelUpValue}
              onChange={(e) => handleUniformLevelUp(e.target.value as AbilityId | 'custom')}
            >
              {ABILITY_IDS.map((ab) => (
                <MenuItem key={ab} value={ab}>
                  All {ABILITY_LABELS[ab]}
                </MenuItem>
              ))}
              {uniformLevelUpValue === 'custom' && <MenuItem value="custom">Custom</MenuItem>}
            </Select>
          </FormControl>
        </Stack>

        {/* Optional All Abilities & Custom Level-Up Accordion */}
        <Accordion
          defaultExpanded={showAllAbilities}
          disableGutters
          variant="outlined"
          sx={{ '&:before': { display: 'none' } }}
        >
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={1}>
              <Typography variant="body2" fontWeight={600}>
                Other Ability Scores (STR–CHA) &amp; Per-Level Stat Overrides
              </Typography>
              {highlightedAbilities &&
                ABILITY_IDS.some((ab) => ab !== 'int' && highlightedAbilities.has(ab)) && (
                  <Chip
                    size="small"
                    color="primary"
                    variant="outlined"
                    label={`Feat Req: ${ABILITY_IDS.filter((ab) => ab !== 'int' && highlightedAbilities.has(ab))
                      .map((ab) => ABILITY_LABELS[ab])
                      .join(', ')}`}
                    sx={{ height: 22, fontSize: '0.7rem' }}
                  />
                )}
            </Stack>
          </AccordionSummary>
          <AccordionDetails>
            <Stack spacing={1.5}>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' },
                  gap: 1.25,
                }}
              >
                {ABILITY_IDS.filter((ab) => ab !== 'int').map((ab) => {
                  const isHighlighted = highlightedAbilities?.has(ab)
                  return (
                    <Box
                      key={ab}
                      sx={{
                        p: 1,
                        border: '1px solid',
                        borderColor: isHighlighted ? 'primary.main' : 'divider',
                        borderRadius: 1,
                        minWidth: 0,
                      }}
                    >
                      <Typography variant="caption" fontWeight={700} color={isHighlighted ? 'primary.main' : 'text.secondary'}>
                        {ABILITY_LABELS[ab]}{isHighlighted ? ' (Feat Req)' : ''}
                      </Typography>
                      <Stack direction="row" gap={0.75} sx={{ mt: 0.5 }}>
                        <TextField
                          size="small"
                          type="number"
                          label="Base"
                          value={abilityDrafts[ab] ?? String(config.startingAbilities[ab])}
                          onChange={(e) => handleAbilityInputChange(ab, e.target.value)}
                          onBlur={() => handleAbilityInputBlur(ab)}
                          slotProps={{ htmlInput: { min: 6, max: 24 } }}
                          sx={{ flex: 1, minWidth: 0 }}
                        />
                        <FormControl size="small" sx={{ flex: 1, minWidth: 0 }}>
                          <InputLabel id={`tome-${ab}-label`}>Tome</InputLabel>
                          <Select
                            labelId={`tome-${ab}-label`}
                            label="Tome"
                            value={config.abilityTomes[ab]}
                            onChange={(e) => handleTomeChange(ab, Number(e.target.value))}
                          >
                            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((t) => (
                              <MenuItem key={t} value={t}>
                                +{t}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      </Stack>
                    </Box>
                  )
                })}
              </Box>

              <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={1}>
                <Typography variant="caption" color="text.secondary">
                  Per-level +1:
                </Typography>
                {LEVEL_UP_MILESTONES.map((m) => (
                  <FormControl key={m} size="small" sx={{ minWidth: 84 }}>
                    <InputLabel id={`lu-${m}-label`}>Lv {m}</InputLabel>
                    <Select
                      labelId={`lu-${m}-label`}
                      label={`Lv ${m}`}
                      value={config.levelUpAbilities[m]}
                      onChange={(e) => handleSingleLevelUp(m, e.target.value as AbilityId)}
                    >
                      {ABILITY_IDS.map((ab) => (
                        <MenuItem key={ab} value={ab}>
                          {ABILITY_LABELS[ab]}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                ))}
              </Stack>
            </Stack>
          </AccordionDetails>
        </Accordion>

        {/* Class Milestone Constraint */}
        <Box>
          <Typography variant="body2" fontWeight={600} sx={{ mb: 1 }}>
            Optional Class Milestone (e.g. Rush Artificer 12)
          </Typography>
          <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={1.5}>
            <FormControl size="small" sx={{ minWidth: 180 }}>
              <InputLabel id="tr-milestone-class-label">Milestone Class</InputLabel>
              <Select
                labelId="tr-milestone-class-label"
                label="Milestone Class"
                value={config.milestone?.classId ?? ''}
                onChange={(e) => handleMilestoneClassChange(e.target.value)}
                renderValue={(val) => {
                  if (!val) return 'None'
                  const c = CLASS_MAP[val as ClassId]
                  return (
                    <Stack direction="row" alignItems="center" gap={0.75}>
                      <ClassIcon classId={c.id} size={22} />
                      <span>{c.name}</span>
                    </Stack>
                  )
                }}
              >
                <MenuItem value="">None</MenuItem>
                {config.classSplit
                  .filter((e) => e.levels > 0)
                  .map((e) => (
                    <MenuItem key={e.classId} value={e.classId}>
                      <Stack direction="row" alignItems="center" gap={0.75}>
                        <ClassIcon classId={e.classId} size={22} />
                        <span>{CLASS_MAP[e.classId].name}</span>
                      </Stack>
                    </MenuItem>
                  ))}
              </Select>
            </FormControl>

            {config.milestone && (
              <>
                <TextField
                  size="small"
                  type="number"
                  label="Reach Class Lv"
                  value={config.milestone.classLevel}
                  onChange={(e) => {
                    const maxClassLv =
                      config.classSplit.find((c) => c.classId === config.milestone?.classId)?.levels ?? 20
                    const val = Math.max(1, Math.min(maxClassLv, Number.parseInt(e.target.value, 10) || 1))
                    onChange({
                      ...config,
                      milestone: { ...config.milestone!, classLevel: val },
                    })
                  }}
                  slotProps={{ htmlInput: { min: 1, max: 20 } }}
                  sx={{ width: 130 }}
                />

                <TextField
                  size="small"
                  type="number"
                  label="By Char Lv ≤"
                  placeholder="Any (ASAP)"
                  value={config.milestone.maxCharacterLevel ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value.trim()
                    const val = raw === '' ? undefined : Math.max(1, Math.min(20, Number.parseInt(raw, 10) || 20))
                    onChange({
                      ...config,
                      milestone: { ...config.milestone!, maxCharacterLevel: val },
                    })
                  }}
                  slotProps={{ htmlInput: { min: config.milestone.classLevel, max: 20 } }}
                  sx={{ width: 135 }}
                />
              </>
            )}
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
