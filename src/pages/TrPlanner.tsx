import HistoryEduIcon from '@mui/icons-material/HistoryEdu'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import {
  Box,
  Button,
  CircularProgress,
  Container,
  Fade,
  LinearProgress,
  Paper,
  Stack,
  Typography,
} from '@mui/material'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import AbilityScoresPanel from '@/components/trPlanner/AbilityScoresPanel'
import ClassRacePanel from '@/components/trPlanner/ClassRacePanel'
import CurrentProgressDialog from '@/components/trPlanner/CurrentProgressDialog'
import FeatPlannerPanel from '@/components/trPlanner/FeatPlannerPanel'
import LevelPlanTable from '@/components/trPlanner/LevelPlanTable'
import SkillPriorityPanel from '@/components/trPlanner/SkillPriorityPanel'
import {
  decodeTrPlanConfig,
  encodeTrPlanConfig,
  sanitizeTrPlannerConfig,
} from '@/domains/trPlanner/configCodec'
import { DEFAULT_TR_PLANNER_CONFIG, RACE_MAP } from '@/domains/trPlanner/ddoData'
import { getAllFeatsMap } from '@/domains/trPlanner/featData'
import type {
  AbilityId,
  ClassId,
  CurrentBuildProgress,
  RequiredFeatEntry,
  TrPlannerConfig,
} from '@/domains/trPlanner/types'
import { useCraftingStorage } from '@/hooks/useCraftingStorage'
import { useTrPlanSolver } from '@/hooks/useTrPlanSolver'

const STORAGE_KEY = 'tr-planner-config-v1'

export default function TrPlanner() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [progressOpen, setProgressOpen] = useState(false)
  const [storedConfig, setConfig] = useCraftingStorage<TrPlannerConfig>(
    STORAGE_KEY,
    DEFAULT_TR_PLANNER_CONFIG,
  )
  const config = useMemo(
    () => sanitizeTrPlannerConfig(storedConfig) ?? DEFAULT_TR_PLANNER_CONFIG,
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
    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete('plan')
    if (decoded) {
      triggerImmediate()
      setConfig(decoded)
    }
    setSearchParams(nextParams, { replace: true })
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

  const handleReset = () => {
    triggerImmediate()
    setConfig(DEFAULT_TR_PLANNER_CONFIG)
  }

  const handleApplyCurrentProgress = (progress: CurrentBuildProgress) => {
    triggerImmediate()
    const filteredPins: Partial<Record<number, ClassId>> = {}
    for (const [lvStr, cls] of Object.entries(config.pinnedLevels)) {
      const lv = Number(lvStr)
      if (lv > progress.currentLevel && cls) {
        filteredPins[lv] = cls
      }
    }
    const cleanedFeats = config.requiredFeats.map((f) =>
      f.pinLevel !== undefined && f.pinLevel <= progress.currentLevel
        ? { ...f, pinLevel: undefined, pinSlotIndex: undefined }
        : f,
    )
    setConfig({
      ...config,
      currentProgress: progress,
      pinnedLevels: filteredPins,
      requiredFeats: cleanedFeats,
    })
    setProgressOpen(false)
  }

  const handleClearCurrentProgress = () => {
    triggerImmediate()
    setConfig({ ...config, currentProgress: undefined })
    setProgressOpen(false)
  }

  const handleTogglePin = (level: number, classId: ClassId) => {
    const nextPins = { ...config.pinnedLevels }
    const isUnpinning = Boolean(nextPins[level])
    if (isUnpinning) {
      delete nextPins[level]
      triggerImmediate()
    } else {
      nextPins[level] = classId
      triggerImmediate(result?.sequence)
    }
    setConfig({ ...config, pinnedLevels: nextPins })
  }

  const handleSwapClassLevels = (
    fromLevel: number,
    toLevel: number,
    swappedSeq: ClassId[],
    adjustedRequiredFeats?: RequiredFeatEntry[],
    adjustedTakenFeatPins?: Array<{ level: number; slotIndex: number } | null>,
  ) => {
    triggerImmediate(swappedSeq)
    const cp = config.currentProgress
    if (cp && fromLevel <= cp.currentLevel && toLevel <= cp.currentLevel) {
      setConfig({
        ...config,
        currentProgress: {
          ...cp,
          takenClassSequence: swappedSeq.slice(0, cp.currentLevel),
          ...(adjustedTakenFeatPins !== undefined ? { takenFeatPins: adjustedTakenFeatPins } : {}),
        },
        requiredFeats: adjustedRequiredFeats ?? config.requiredFeats,
      })
      return
    }
    const forcedL1 = RACE_MAP[config.raceId].forcedLevel1ClassId
    const nextPins = { ...config.pinnedLevels }
    const fromWasPinned = Boolean(config.pinnedLevels[fromLevel])
    const toWasPinned = Boolean(config.pinnedLevels[toLevel])
    nextPins[toLevel] = swappedSeq[toLevel - 1]
    if (fromWasPinned && !toWasPinned && !(fromLevel === 1 && forcedL1)) {
      delete nextPins[fromLevel]
    } else {
      nextPins[fromLevel] = swappedSeq[fromLevel - 1]
    }
    setConfig({
      ...config,
      pinnedLevels: nextPins,
      requiredFeats: adjustedRequiredFeats ?? config.requiredFeats,
    })
  }

  const handleMoveFeatToSlot = (
    featId: string,
    reqIndex: number | undefined,
    targetLevel: number,
    targetSlotIndex: number,
    takenIndex?: number,
  ) => {
    const cp = config.currentProgress
    if (takenIndex !== undefined && cp && targetLevel <= cp.currentLevel) {
      const takenIds = cp.takenFeatIds ?? []
      if (takenIndex < 0 || takenIndex >= takenIds.length) return
      triggerImmediate(result?.sequence)
      const nextTakenPins: Array<{ level: number; slotIndex: number } | null> = Array.from(
        { length: takenIds.length },
        (_, i) => cp.takenFeatPins?.[i] ?? null,
      )
      nextTakenPins[takenIndex] = { level: targetLevel, slotIndex: targetSlotIndex }
      setConfig({
        ...config,
        currentProgress: {
          ...cp,
          takenFeatPins: nextTakenPins,
        },
      })
      return
    }

    const targetIdx =
      reqIndex !== undefined && config.requiredFeats[reqIndex]?.featId === featId
        ? reqIndex
        : config.requiredFeats.findIndex((f) => f.featId === featId)
    if (targetIdx === -1) return

    triggerImmediate(result?.sequence)
    const nextFeats = config.requiredFeats.map((f, idx) =>
      idx === targetIdx
        ? {
            ...f,
            pinLevel: targetLevel,
            pinSlotIndex: targetSlotIndex,
          }
        : f,
    )
    setConfig({ ...config, requiredFeats: nextFeats })
  }

  const handleSwapFeatSlots = (
    featA: { featId: string; reqIndex?: number; takenIndex?: number; level: number; slotIndex: number },
    featB: { featId: string; reqIndex?: number; takenIndex?: number; level: number; slotIndex: number },
  ) => {
    const cp = config.currentProgress
    if (featA.takenIndex !== undefined && featB.takenIndex !== undefined && cp) {
      const takenIds = cp.takenFeatIds ?? []
      if (
        featA.takenIndex < 0 ||
        featA.takenIndex >= takenIds.length ||
        featB.takenIndex < 0 ||
        featB.takenIndex >= takenIds.length
      ) {
        return
      }
      triggerImmediate(result?.sequence)
      const nextTakenPins: Array<{ level: number; slotIndex: number } | null> = Array.from(
        { length: takenIds.length },
        (_, i) => cp.takenFeatPins?.[i] ?? null,
      )
      nextTakenPins[featA.takenIndex] = { level: featB.level, slotIndex: featB.slotIndex }
      nextTakenPins[featB.takenIndex] = { level: featA.level, slotIndex: featA.slotIndex }
      setConfig({
        ...config,
        currentProgress: {
          ...cp,
          takenFeatPins: nextTakenPins,
        },
      })
      return
    }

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

    triggerImmediate(result?.sequence)

    nextFeats[idxA] = {
      ...nextFeats[idxA],
      pinLevel: featB.level,
      pinSlotIndex: featB.slotIndex,
    }
    nextFeats[idxB] = {
      ...nextFeats[idxB],
      pinLevel: featA.level,
      pinSlotIndex: featA.slotIndex,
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
      pinnedLevels: forcedL1 && !config.currentProgress ? { 1: forcedL1 } : {},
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
      ...(config.currentProgress
        ? {
            currentProgress: {
              ...config.currentProgress,
              takenFeatPins: undefined,
            },
          }
        : {}),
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

          <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={1}>
            <Button
              size="small"
              variant={config.currentProgress ? 'contained' : 'outlined'}
              color={config.currentProgress ? 'secondary' : 'primary'}
              startIcon={<HistoryEduIcon />}
              onClick={() => setProgressOpen(true)}
              sx={{ textTransform: 'none' }}
            >
              {config.currentProgress
                ? `Lv ${config.currentProgress.currentLevel} Locked · Edit`
                : 'Resume Mid-TR'}
            </Button>
            <Button
              size="small"
              variant="outlined"
              startIcon={<RestartAltIcon />}
              onClick={handleReset}
              sx={{ textTransform: 'none' }}
            >
              Reset
            </Button>
          </Stack>
        </Stack>
      </Paper>

      {/* Section 1: Ability Scores (left) & Race / Class Split (right) */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.25fr) minmax(0, 1fr)' },
          gap: 2,
          mb: 2,
          alignItems: 'stretch',
        }}
      >
        <AbilityScoresPanel
          config={config}
          onChange={setConfig}
          highlightedAbilities={highlightedAbilities}
        />
        <ClassRacePanel config={config} onChange={setConfig} />
      </Box>

      {/* Section 2: Required Feats (left) & Skill Priorities (right) */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
          gap: 2,
          mb: 2,
          alignItems: 'stretch',
        }}
      >
        <FeatPlannerPanel
          config={config}
          onChange={setConfig}
          featAssignment={result?.featAssignment}
          onUnpinFeat={handleUnpinFeat}
        />
        <SkillPriorityPanel
          skillPriorities={config.skillPriorities}
          activeClassIds={activeClassIds}
          onChange={(skillPriorities) => setConfig({ ...config, skillPriorities })}
        />
      </Box>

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
          <Box sx={{ position: 'relative' }} aria-busy={isOptimizing}>
            <Box
              inert={isOptimizing || undefined}
              sx={{ opacity: isOptimizing ? 0.55 : 1, transition: 'opacity 180ms ease' }}
            >
              <LevelPlanTable
                config={config}
                result={result}
                onTogglePin={handleTogglePin}
                onSwapClassLevels={handleSwapClassLevels}
                onMoveFeatToSlot={handleMoveFeatToSlot}
                onSwapFeatSlots={handleSwapFeatSlots}
                onClearClassPins={handleClearClassPins}
                onClearFeatPins={handleClearFeatPins}
                onEditProgress={() => setProgressOpen(true)}
                onClearProgress={handleClearCurrentProgress}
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
      <CurrentProgressDialog
        open={progressOpen}
        config={config}
        onClose={() => setProgressOpen(false)}
        onApply={handleApplyCurrentProgress}
        onClear={handleClearCurrentProgress}
      />
    </Container>
  )
}
