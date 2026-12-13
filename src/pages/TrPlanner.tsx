import RestartAltIcon from '@mui/icons-material/RestartAlt'
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Container,
  Fade,
  LinearProgress,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material'
import { useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

import CharacterConfigPanel from '@/components/trPlanner/CharacterConfigPanel'
import FeatPlannerPanel from '@/components/trPlanner/FeatPlannerPanel'
import LevelPlanTable from '@/components/trPlanner/LevelPlanTable'
import SkillPriorityPanel from '@/components/trPlanner/SkillPriorityPanel'
import {
  decodeTrPlanConfig,
  encodeTrPlanConfig,
  sanitizeTrPlannerConfig,
} from '@/domains/trPlanner/configCodec'
import { RACE_MAP } from '@/domains/trPlanner/ddoData'
import { getAllFeatsMap } from '@/domains/trPlanner/featData'
import { TR_PLANNER_PRESETS } from '@/domains/trPlanner/presets'
import type {
  AbilityId,
  ClassId,
  RequiredFeatEntry,
  TrPlannerConfig,
} from '@/domains/trPlanner/types'
import { useCraftingStorage } from '@/hooks/useCraftingStorage'
import { useTrPlanSolver } from '@/hooks/useTrPlanSolver'

const STORAGE_KEY = 'tr-planner-config-v1'

export default function TrPlanner() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [storedConfig, setConfig] = useCraftingStorage<TrPlannerConfig>(
    STORAGE_KEY,
    TR_PLANNER_PRESETS[0].config,
  )
  const config = useMemo(
    () => sanitizeTrPlannerConfig(storedConfig) ?? TR_PLANNER_PRESETS[0].config,
    [storedConfig],
  )

  const { result, isOptimizing, triggerImmediate } = useTrPlanSolver(config, {
    debounceMs: 250,
    throttleMs: 400,
  })

  useEffect(() => {
    const encoded = searchParams.get('plan')
    if (!encoded) return
    const decoded = decodeTrPlanConfig(encoded)
    if (decoded) {
      triggerImmediate()
      setConfig(decoded)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setConfig, setSearchParams, triggerImmediate])

  const activeClassIds = useMemo(
    () => config.classSplit.filter((e) => e.levels > 0).map((e) => e.classId),
    [config.classSplit],
  )

  const highlightedAbilities = useMemo(() => {
    const set = new Set<AbilityId>()
    const featMap = getAllFeatsMap(config.customFeats)
    for (const entry of config.requiredFeats) {
      const def = featMap.get(entry.featId)
      if (!def?.minAbilities) continue
      for (const ab of Object.keys(def.minAbilities)) {
        set.add(ab as AbilityId)
      }
    }
    return set
  }, [config.customFeats, config.requiredFeats])

  const handleApplyPreset = (nextConfig: TrPlannerConfig) => {
    triggerImmediate()
    setConfig(nextConfig)
  }

  const handleTogglePin = (level: number, classId: ClassId) => {
    triggerImmediate()
    const nextPins = { ...config.pinnedLevels }
    if (nextPins[level]) {
      delete nextPins[level]
    } else {
      nextPins[level] = classId
    }
    setConfig({ ...config, pinnedLevels: nextPins })
  }

  const handleSwapClassLevels = (
    fromLevel: number,
    toLevel: number,
    swappedSeq: ClassId[],
    adjustedRequiredFeats?: RequiredFeatEntry[],
  ) => {
    triggerImmediate(swappedSeq)
    const nextPins = { ...config.pinnedLevels }
    nextPins[fromLevel] = swappedSeq[fromLevel - 1]
    nextPins[toLevel] = swappedSeq[toLevel - 1]
    setConfig({
      ...config,
      pinnedLevels: nextPins,
      requiredFeats: adjustedRequiredFeats ?? config.requiredFeats,
    })
  }

  const handleSelectMilestoneLevel = (maxCharacterLevel: number) => {
    if (!config.milestone) return
    triggerImmediate()
    setConfig({
      ...config,
      milestone: { ...config.milestone, maxCharacterLevel },
    })
  }

  const handleMoveFeatToSlot = (
    featId: string,
    reqIndex: number | undefined,
    targetLevel: number,
    targetSlotIndex: number,
  ) => {
    const targetIdx =
      reqIndex !== undefined && config.requiredFeats[reqIndex]?.featId === featId
        ? reqIndex
        : config.requiredFeats.findIndex((f) => f.featId === featId)
    if (targetIdx === -1) return

    triggerImmediate()
    const nextFeats = config.requiredFeats.map((f, idx) =>
      idx === targetIdx
        ? {
            ...f,
            pinLevel: targetLevel,
            pinSlotIndex: targetSlotIndex,
            maxLevel: f.maxLevel && f.maxLevel < targetLevel ? undefined : f.maxLevel,
          }
        : f,
    )
    setConfig({ ...config, requiredFeats: nextFeats })
  }

  const handleSwapFeatSlots = (
    featA: { featId: string; reqIndex?: number; level: number; slotIndex: number },
    featB: { featId: string; reqIndex?: number; level: number; slotIndex: number },
  ) => {
    const nextFeats = config.requiredFeats.map((f) => ({ ...f }))
    const idxA =
      featA.reqIndex !== undefined && nextFeats[featA.reqIndex]?.featId === featA.featId
        ? featA.reqIndex
        : nextFeats.findIndex((f) => f.featId === featA.featId)
    const idxB =
      featB.reqIndex !== undefined && nextFeats[featB.reqIndex]?.featId === featB.featId
        ? featB.reqIndex
        : nextFeats.findIndex((f, i) => f.featId === featB.featId && i !== idxA)
    if (idxA === -1 || idxB === -1) return

    triggerImmediate()

    nextFeats[idxA] = {
      ...nextFeats[idxA],
      pinLevel: featB.level,
      pinSlotIndex: featB.slotIndex,
      maxLevel: nextFeats[idxA].maxLevel && nextFeats[idxA].maxLevel! < featB.level ? undefined : nextFeats[idxA].maxLevel,
    }
    nextFeats[idxB] = {
      ...nextFeats[idxB],
      pinLevel: featA.level,
      pinSlotIndex: featA.slotIndex,
      maxLevel: nextFeats[idxB].maxLevel && nextFeats[idxB].maxLevel! < featA.level ? undefined : nextFeats[idxB].maxLevel,
    }
    // Also swap their priority order when moving across different levels
    if (featA.level !== featB.level) {
      const tmp = nextFeats[idxA]
      nextFeats[idxA] = nextFeats[idxB]
      nextFeats[idxB] = tmp
    }

    setConfig({ ...config, requiredFeats: nextFeats })
  }

  const handleClearClassPins = () => {
    triggerImmediate()
    const forcedL1 = RACE_MAP[config.raceId].forcedLevel1ClassId
    setConfig({
      ...config,
      pinnedLevels: forcedL1 ? { 1: forcedL1 } : {},
    })
  }

  const handleUnpinFeat = (index: number) => {
    triggerImmediate()
    setConfig({
      ...config,
      requiredFeats: config.requiredFeats.map((f, i) =>
        i === index ? { ...f, pinLevel: undefined, pinSlotIndex: undefined } : f,
      ),
    })
  }

  const handleClearFeatPins = () => {
    triggerImmediate()
    setConfig({
      ...config,
      requiredFeats: config.requiredFeats.map((f) => ({
        ...f,
        pinLevel: undefined,
        pinSlotIndex: undefined,
      })),
    })
  }

  const handleCopyShareUrl = async (): Promise<boolean> => {
    const encoded = encodeTrPlanConfig(config)
    if (!encoded) return false
    const url = `${window.location.origin}${window.location.pathname}?plan=${encodeURIComponent(encoded)}`
    try {
      await navigator.clipboard.writeText(url)
      return true
    } catch {
      return false
    }
  }

  return (
    <Container maxWidth="xl" sx={{ py: 2 }}>
      <Paper sx={{ p: 2, mb: 2 }}>
        <Stack
          direction="row"
          useFlexGap
          flexWrap="wrap"
          alignItems="center"
          justifyContent="space-between"
          gap={1.5}
        >
          <Box>
            <Typography variant="h5">TR Leveling Planner</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Optimize your Heroic 1–20 class order for maximum effective skill points and heroic
              feat prerequisites during True Reincarnation.
            </Typography>
          </Box>

          <Stack direction="row" alignItems="center" gap={1}>
            <Button
              size="small"
              variant="outlined"
              startIcon={<RestartAltIcon />}
              onClick={() => handleApplyPreset(TR_PLANNER_PRESETS[0].config)}
              sx={{ textTransform: 'none' }}
            >
              Reset
            </Button>
          </Stack>
        </Stack>

        <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={1} sx={{ mt: 1.5 }}>
          <Typography variant="caption" color="text.secondary" fontWeight={600}>
            Presets:
          </Typography>
          {TR_PLANNER_PRESETS.map((preset) => (
            <Tooltip key={preset.id} title={preset.description} arrow>
              <Chip
                size="small"
                clickable
                variant="outlined"
                label={preset.name}
                onClick={() => handleApplyPreset(preset.config)}
              />
            </Tooltip>
          ))}
        </Stack>
      </Paper>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
          gap: 2,
          mb: 2,
          alignItems: 'stretch',
        }}
      >
        <CharacterConfigPanel
          config={config}
          onChange={setConfig}
          highlightedAbilities={highlightedAbilities}
        />
        <SkillPriorityPanel
          skillPriorities={config.skillPriorities}
          activeClassIds={activeClassIds}
          onChange={(skillPriorities) => setConfig({ ...config, skillPriorities })}
        />
      </Box>

      <FeatPlannerPanel
        config={config}
        onChange={setConfig}
        featAssignment={result?.featAssignment}
        onUnpinFeat={handleUnpinFeat}
      />

      <Box sx={{ position: 'relative', minHeight: !result && isOptimizing ? 220 : undefined }}>
        {isOptimizing && (
          <LinearProgress
            sx={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              zIndex: 11,
              height: 3,
              borderTopLeftRadius: 4,
              borderTopRightRadius: 4,
            }}
          />
        )}
        {!result && isOptimizing && (
          <Paper
            sx={{
              minHeight: 220,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1.5,
              p: 3,
            }}
          >
            <CircularProgress size={32} thickness={4.5} />
            <Typography variant="body2" color="text.secondary" fontWeight={500}>
              Calculating optimal 1–20 TR plan...
            </Typography>
          </Paper>
        )}
        {result && (
          <Box sx={{ position: 'relative' }}>
            <Box sx={{ opacity: isOptimizing ? 0.55 : 1, transition: 'opacity 180ms ease' }}>
              <LevelPlanTable
                config={config}
                result={result}
                onTogglePin={handleTogglePin}
                onSwapClassLevels={handleSwapClassLevels}
                onSelectMilestoneLevel={handleSelectMilestoneLevel}
                onMoveFeatToSlot={handleMoveFeatToSlot}
                onSwapFeatSlots={handleSwapFeatSlots}
                onClearClassPins={handleClearClassPins}
                onClearFeatPins={handleClearFeatPins}
                onCopyShareUrl={handleCopyShareUrl}
                showFeatsColumn={config.requiredFeats.length > 0}
              />
            </Box>
            <Fade in={isOptimizing} unmountOnExit>
              <Box
                sx={{
                  position: 'absolute',
                  inset: 0,
                  zIndex: 10,
                  bgcolor: 'rgba(18, 18, 18, 0.28)',
                  backdropFilter: 'blur(1px)',
                  borderRadius: 1,
                  pointerEvents: 'auto',
                  cursor: 'wait',
                }}
              />
            </Fade>
          </Box>
        )}
      </Box>

      <Fade in={isOptimizing} unmountOnExit>
        <Paper
          role="status"
          aria-live="polite"
          elevation={8}
          sx={{
            position: 'fixed',
            bottom: { xs: 16, sm: 24 },
            right: { xs: 16, sm: 24 },
            maxWidth: 'calc(100vw - 32px)',
            zIndex: 1300,
            px: 2,
            py: 1.25,
            borderRadius: 999,
            border: '1px solid',
            borderColor: 'primary.main',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 1.25,
          }}
        >
          <CircularProgress size={18} thickness={5} />
          <Typography variant="body2" fontWeight={600}>
            Optimizing 1–20 leveling plan...
          </Typography>
        </Paper>
      </Fade>
    </Container>
  )
}
