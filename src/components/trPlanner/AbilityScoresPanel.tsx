import {
  Box,
  Chip,
  Divider,
  FormControl,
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
  EPIC_LEVEL_UP_MILESTONES,
  LEVEL_UP_MILESTONES,
  getAbilityModifier,
  getAbilityScoreAtLevel,
  makeUniformLevelUps,
} from '@/domains/trPlanner/ddoData'
import type {
  AbilityId,
  AnyLevelUpMilestone,
  TrPlannerConfig,
} from '@/domains/trPlanner/types'

import { AbilityIcon } from './TrPlannerIcons'

interface AbilityScoresPanelProps {
  config: TrPlannerConfig
  onChange: (next: TrPlannerConfig) => void
  highlightedAbilities?: Set<AbilityId>
}

export default function AbilityScoresPanel({
  config,
  onChange,
  highlightedAbilities,
}: AbilityScoresPanelProps) {
  const [abilityDrafts, setAbilityDrafts] = useState<Partial<Record<AbilityId, string>>>({})
  const previewLevel = 36

  const activeMilestones: readonly AnyLevelUpMilestone[] = [
    ...LEVEL_UP_MILESTONES,
    ...EPIC_LEVEL_UP_MILESTONES,
  ]
  const allLevelUpsSame = activeMilestones.every(
    (m) => (config.levelUpAbilities[m] ?? config.levelUpAbilities[20]) === config.levelUpAbilities[4],
  )
  const uniformLevelUpValue: AbilityId | 'custom' = allLevelUpsSame
    ? config.levelUpAbilities[4]
    : 'custom'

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
    const clamped = Number.isFinite(parsed)
      ? Math.max(6, Math.min(24, parsed))
      : config.startingAbilities[ability]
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

  const handleSingleLevelUp = (milestone: AnyLevelUpMilestone, ability: AbilityId) => {
    onChange({
      ...config,
      levelUpAbilities: { ...config.levelUpAbilities, [milestone]: ability },
    })
  }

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
          1
        </Box>
        <Typography variant="subtitle1" fontWeight="bold">
          Ability Scores &amp; Level-Ups
        </Typography>
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ mb: 1.5, display: 'block' }}>
        Base stats, ability tomes (+0 to +8), and Lv 4–{previewLevel} +1 increases.
      </Typography>

      {/* Side-by-side: 6 Ability Scores (left) + Vertical Level-Up Stat Increases (right) */}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        alignItems="stretch"
        sx={{ flex: 1 }}
      >
        {/* Left Pane: 6 Vertical Ability Rows */}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" alignItems="center" gap={0.75} sx={{ px: 1, pb: 0.5 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ flex: 1 }}>
              Ability
            </Typography>
            <Typography variant="caption" color="text.secondary" fontWeight={700} align="center" sx={{ width: 64 }}>
              Base
            </Typography>
            <Typography variant="caption" color="text.secondary" fontWeight={700} align="center" sx={{ width: 72 }}>
              Tome
            </Typography>
            <Typography variant="caption" color="text.secondary" fontWeight={700} align="right" sx={{ width: 66 }}>
              Lv {previewLevel}
            </Typography>
          </Stack>

          <Stack spacing={0.65}>
            {ABILITY_IDS.map((ab) => {
              const isHighlighted = highlightedAbilities?.has(ab)
              const previewScore = getAbilityScoreAtLevel(config, ab, previewLevel)
              const previewMod = getAbilityModifier(previewScore)
              return (
                <Stack
                  key={ab}
                  direction="row"
                  alignItems="center"
                  gap={0.75}
                  sx={{
                    px: 1,
                    py: 0.55,
                    border: '1px solid',
                    borderColor: isHighlighted ? 'primary.main' : 'divider',
                    borderRadius: 1,
                    bgcolor: isHighlighted ? 'rgba(144, 202, 249, 0.06)' : 'rgba(255, 255, 255, 0.015)',
                  }}
                >
                  <Stack
                    direction="row"
                    useFlexGap
                    flexWrap="wrap"
                    alignItems="center"
                    gap={0.65}
                    sx={{ flex: 1, minWidth: 0 }}
                  >
                    <AbilityIcon abilityId={ab} size={20} />
                    <Typography
                      variant="body2"
                      fontWeight={700}
                      color={isHighlighted ? 'primary.light' : 'text.primary'}
                      sx={{ width: 32 }}
                    >
                      {ABILITY_LABELS[ab]}
                    </Typography>
                    {isHighlighted && (
                      <Chip
                        size="small"
                        color="primary"
                        variant="outlined"
                        label="Feat Req"
                        sx={{ height: 18, fontSize: '0.62rem', '& .MuiChip-label': { px: 0.55 } }}
                      />
                    )}
                  </Stack>

                  <TextField
                    size="small"
                    type="number"
                    value={abilityDrafts[ab] ?? String(config.startingAbilities[ab])}
                    onChange={(e) => handleAbilityInputChange(ab, e.target.value)}
                    onBlur={() => handleAbilityInputBlur(ab)}
                    slotProps={{
                      htmlInput: {
                        min: 6,
                        max: 24,
                        'aria-label': `${ABILITY_LABELS[ab]} base score`,
                        style: { textAlign: 'center', paddingTop: 4, paddingBottom: 4, fontSize: '0.82rem' },
                      },
                    }}
                    sx={{ width: 64, flexShrink: 0 }}
                  />

                  <FormControl size="small" sx={{ width: 72, flexShrink: 0 }}>
                    <Select
                      inputProps={{ 'aria-label': `${ABILITY_LABELS[ab]} tome` }}
                      value={config.abilityTomes[ab]}
                      onChange={(e) => handleTomeChange(ab, Number(e.target.value))}
                      sx={{
                        fontSize: '0.82rem',
                        '& .MuiSelect-select': { py: 0.5 },
                      }}
                    >
                      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((t) => (
                        <MenuItem key={t} value={t}>
                          +{t}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>

                  <Typography
                    variant="body2"
                    fontWeight={600}
                    color={isHighlighted ? 'primary.light' : 'text.secondary'}
                    align="right"
                    sx={{ width: 66, flexShrink: 0, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', fontSize: '0.82rem' }}
                  >
                    {previewScore} ({previewMod >= 0 ? `+${previewMod}` : previewMod})
                  </Typography>
                </Stack>
              )
            })}
          </Stack>
        </Box>

        <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', sm: 'block' } }} />
        <Divider sx={{ display: { xs: 'block', sm: 'none' } }} />

        {/* Right Pane: Vertical Level-Up Stat Increases (+1) */}
        <Box sx={{ width: { xs: '100%', sm: 216 }, flexShrink: 0 }}>
          <Stack spacing={0.85}>
            <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ lineHeight: 1.2 }}>
              Level-Up (+1)
            </Typography>
            <FormControl size="small" fullWidth>
              <InputLabel id="tr-levelup-stat-label">Set All</InputLabel>
              <Select
                labelId="tr-levelup-stat-label"
                label="Set All"
                value={uniformLevelUpValue}
                onChange={(e) => handleUniformLevelUp(e.target.value as AbilityId | 'custom')}
                renderValue={(val) =>
                  val === 'custom' ? (
                    'Custom'
                  ) : (
                    <Stack direction="row" alignItems="center" gap={0.55}>
                      <AbilityIcon abilityId={val} size={16} />
                      <span>All {ABILITY_LABELS[val]}</span>
                    </Stack>
                  )
                }
                sx={{ fontSize: '0.78rem', '& .MuiSelect-select': { py: 0.45 } }}
              >
                {ABILITY_IDS.map((ab) => (
                  <MenuItem key={ab} value={ab}>
                    <Stack direction="row" alignItems="center" gap={0.55}>
                      <AbilityIcon abilityId={ab} size={16} />
                      <span>All {ABILITY_LABELS[ab]}</span>
                    </Stack>
                  </MenuItem>
                ))}
                {uniformLevelUpValue === 'custom' && <MenuItem value="custom">Custom</MenuItem>}
              </Select>
            </FormControl>

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 0.75,
                alignItems: 'start',
              }}
            >
              <Stack spacing={0.75}>
                {LEVEL_UP_MILESTONES.map((m) => (
                  <FormControl key={m} size="small" fullWidth>
                    <InputLabel id={`lu-${m}-label`}>Lv {m}</InputLabel>
                    <Select
                      labelId={`lu-${m}-label`}
                      label={`Lv ${m}`}
                      value={config.levelUpAbilities[m]}
                      onChange={(e) => handleSingleLevelUp(m, e.target.value as AbilityId)}
                      renderValue={(val) => (
                        <Stack direction="row" alignItems="center" gap={0.5}>
                          <AbilityIcon abilityId={val} size={16} />
                          <span>{ABILITY_LABELS[val]}</span>
                        </Stack>
                      )}
                      sx={{ fontSize: '0.78rem', '& .MuiSelect-select': { py: 0.45 } }}
                    >
                      {ABILITY_IDS.map((ab) => (
                        <MenuItem key={ab} value={ab}>
                          <Stack direction="row" alignItems="center" gap={0.5}>
                            <AbilityIcon abilityId={ab} size={16} />
                            <span>{ABILITY_LABELS[ab]}</span>
                          </Stack>
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                ))}
              </Stack>

              <Stack spacing={0.75}>
                {EPIC_LEVEL_UP_MILESTONES.map((m) => (
                  <FormControl key={m} size="small" fullWidth>
                    <InputLabel id={`lu-${m}-label`}>Lv {m}</InputLabel>
                    <Select
                      labelId={`lu-${m}-label`}
                      label={`Lv ${m}`}
                      value={config.levelUpAbilities[m] ?? config.levelUpAbilities[20]}
                      onChange={(e) => handleSingleLevelUp(m, e.target.value as AbilityId)}
                      renderValue={(val) => (
                        <Stack direction="row" alignItems="center" gap={0.5}>
                          <AbilityIcon abilityId={val} size={16} />
                          <span>{ABILITY_LABELS[val]}</span>
                        </Stack>
                      )}
                      sx={{ fontSize: '0.78rem', '& .MuiSelect-select': { py: 0.45 } }}
                    >
                      {ABILITY_IDS.map((ab) => (
                        <MenuItem key={ab} value={ab}>
                          <Stack direction="row" alignItems="center" gap={0.5}>
                            <AbilityIcon abilityId={ab} size={16} />
                            <span>{ABILITY_LABELS[ab]}</span>
                          </Stack>
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                ))}
              </Stack>
            </Box>
          </Stack>
        </Box>
      </Stack>
    </Paper>
  )
}
