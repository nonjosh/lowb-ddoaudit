import { Box, Chip, Divider, Stack, Tooltip, type TooltipProps, Typography } from '@mui/material'
import type { ReactElement } from 'react'

import { getFeatAntiPrereqLines, getFeatPrereqLines } from '@/domains/trPlanner/featData'
import type { DdoFeatDef, FeatPoolId } from '@/domains/trPlanner/types'

import { FeatIcon } from './TrPlannerIcons'

const POOL_LABELS: Record<FeatPoolId, string> = {
  fighter: 'Fighter',
  wizard: 'Wizard',
  artificer: 'Artificer',
  alchemist: 'Alchemist',
  monk: 'Monk',
  arcane_trickster: 'Arcane Trickster',
  epic_general: 'Epic',
  epic_destiny: 'Epic Destiny',
  legendary: 'Legendary',
}

interface FeatTooltipProps {
  feat?: DdoFeatDef
  featMap: Map<string, DdoFeatDef>
  assignmentNote?: string
  disabled?: boolean
  placement?: TooltipProps['placement']
  children: ReactElement
}

interface FeatTooltipContentProps {
  feat: DdoFeatDef
  featMap: Map<string, DdoFeatDef>
  assignmentNote?: string
}

function FeatTooltipContent({ feat, featMap, assignmentNote }: FeatTooltipContentProps) {
  const prereqs = getFeatPrereqLines(feat, featMap)
  const antiPrereqs = getFeatAntiPrereqLines(feat)
  const bonusPools = feat.bonusPools?.map((p) => POOL_LABELS[p]).join(', ')
  const hasRequirementsOrLimits =
    prereqs.length > 0 || antiPrereqs.length > 0 || Boolean(bonusPools) || Boolean(feat.repeatable)

  return (
    <Stack spacing={0.85} sx={{ p: 0.25 }}>
      {/* Header */}
      <Stack direction="row" alignItems="center" gap={0.85}>
        <FeatIcon featId={feat.id} category={feat.category} size={26} />
        <Box sx={{ minWidth: 0, flexGrow: 1 }}>
          <Typography variant="body2" fontWeight={700} sx={{ lineHeight: 1.2 }}>
            {feat.name}
          </Typography>
          {assignmentNote && (
            <Typography
              variant="caption"
              sx={{ display: 'block', color: 'primary.main', fontWeight: 600, mt: 0.15 }}
            >
              {assignmentNote}
            </Typography>
          )}
        </Box>
        <Chip
          size="small"
          variant="outlined"
          label={feat.category}
          sx={{ height: 20, fontSize: '0.66rem', flexShrink: 0 }}
        />
      </Stack>

      {/* Requirements & Limits (shown first; hidden when none) */}
      {hasRequirementsOrLimits && (
        <>
          <Divider sx={{ borderColor: 'rgba(255, 255, 255, 0.12)' }} />

          {prereqs.length > 0 && (
            <Box>
              <Typography
                variant="caption"
                fontWeight={700}
                sx={{
                  display: 'block',
                  color: 'text.secondary',
                  textTransform: 'uppercase',
                  fontSize: '0.65rem',
                  letterSpacing: 0.4,
                }}
              >
                Prerequisites
              </Typography>
              <Stack spacing={0.15} sx={{ mt: 0.2 }}>
                {prereqs.map((line) => (
                  <Typography key={line} variant="caption" sx={{ color: '#90caf9', lineHeight: 1.35 }}>
                    • {line}
                  </Typography>
                ))}
              </Stack>
            </Box>
          )}

          {antiPrereqs.length > 0 && (
            <Box>
              <Typography
                variant="caption"
                fontWeight={700}
                sx={{
                  display: 'block',
                  color: 'text.secondary',
                  textTransform: 'uppercase',
                  fontSize: '0.65rem',
                  letterSpacing: 0.4,
                }}
              >
                Anti-requisites
              </Typography>
              <Stack spacing={0.15} sx={{ mt: 0.2 }}>
                {antiPrereqs.map((line) => (
                  <Typography key={line} variant="caption" sx={{ color: '#ffb74d', lineHeight: 1.35 }}>
                    • {line}
                  </Typography>
                ))}
              </Stack>
            </Box>
          )}

          {(bonusPools || feat.repeatable) && (
            <Stack direction="row" useFlexGap flexWrap="wrap" gap={0.75}>
              {bonusPools && (
                <Typography variant="caption" color="text.secondary">
                  <strong>Bonus Pools:</strong> {bonusPools}
                </Typography>
              )}
              {feat.repeatable && (
                <Typography variant="caption" color="text.secondary">
                  <strong>Repeatable:</strong> {feat.maxRepeats ? `up to ${feat.maxRepeats}x` : 'Yes'}
                </Typography>
              )}
            </Stack>
          )}
        </>
      )}

      {/* Description */}
      <Divider sx={{ borderColor: 'rgba(255, 255, 255, 0.12)' }} />
      <Box>
        <Typography
          variant="caption"
          fontWeight={700}
          sx={{
            display: 'block',
            color: 'text.secondary',
            textTransform: 'uppercase',
            fontSize: '0.65rem',
            letterSpacing: 0.4,
          }}
        >
          Description
        </Typography>
        <Typography variant="caption" sx={{ display: 'block', color: 'text.primary', lineHeight: 1.4, mt: 0.2 }}>
          {feat.effect || 'Custom feat.'}
        </Typography>
      </Box>
    </Stack>
  )
}

export default function FeatTooltip({
  feat,
  featMap,
  assignmentNote,
  disabled = false,
  placement = 'top',
  children,
}: FeatTooltipProps) {
  if (!feat || disabled) {
    return children
  }

  return (
    <Tooltip
      arrow
      enterDelay={200}
      placement={placement}
      title={<FeatTooltipContent feat={feat} featMap={featMap} assignmentNote={assignmentNote} />}
      slotProps={{
        tooltip: {
          sx: {
            maxWidth: 340,
            p: 1.25,
            bgcolor: '#181b22',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            boxShadow: 8,
            color: 'text.primary',
          },
        },
        arrow: {
          sx: {
            color: '#181b22',
          },
        },
      }}
    >
      {children}
    </Tooltip>
  )
}
