import { Box, Chip, Stack } from '@mui/material'
import { getContrastRatio } from '@mui/material/styles'
import { type ReactNode, useState } from 'react'
import {
  GiBowArrow,
  GiCrossedSwords,
  GiCycle,
  GiDragonHead,
  GiShield,
  GiSpellBook,
  GiStarsStack,
} from 'react-icons/gi'

import { CLASS_MAP } from '@/domains/trPlanner/ddoData'
import type { AbilityId, ClassId, FeatCategory, SkillId } from '@/domains/trPlanner/types'

export const BONUS_FEAT_BG = '#b39ddb'
export const BONUS_FEAT_TEXT = '#140e24'
export const BONUS_FEAT_BORDER = 'rgba(179, 157, 219, 0.65)'

const SAFE_ICON_ID_RE = /^[a-z0-9_-]+$/

interface AssetIconProps {
  src: string | null
  size: number
  objectFit?: 'contain' | 'cover'
  fallback?: ReactNode
}

function AssetIcon({ src, size, objectFit = 'contain', fallback }: AssetIconProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showFallback = !src || failedSrc === src
  return (
    <Box
      component="span"
      aria-hidden="true"
      sx={{
        width: size,
        height: size,
        borderRadius: '3px',
        overflow: 'hidden',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        bgcolor: showFallback && fallback ? 'rgba(255, 255, 255, 0.12)' : 'transparent',
      }}
    >
      {showFallback ? (
        fallback ?? null
      ) : (
        <Box
          component="img"
          src={src}
          alt=""
          draggable={false}
          sx={{
            width: '100%',
            height: '100%',
            objectFit,
            display: 'block',
            pointerEvents: 'none',
            userSelect: 'none',
          }}
          onError={() => setFailedSrc(src)}
        />
      )}
    </Box>
  )
}

interface ClassIconProps {
  classId: ClassId
  size?: number
}

export function ClassIcon({ classId, size = 22 }: ClassIconProps) {
  const cls = CLASS_MAP[classId]
  const fileName = cls.baseClassId.replace(/_/g, '-')
  return (
    <AssetIcon
      src={`${import.meta.env.BASE_URL}class-icons/${fileName}.png`}
      size={size}
    />
  )
}

interface ClassChipProps {
  classId: ClassId
  label: string
  iconSize?: number
  stacked?: boolean
}

/**
 * Renders a class badge with the class icon cleanly centered inside the pill label
 * (avoiding MUI Chip's default icon prop margins that clip/overflow on compact chips).
 */
export function ClassChip({ classId, label, iconSize = 20, stacked = false }: ClassChipProps) {
  const cls = CLASS_MAP[classId]
  const textColor = getContrastRatio(cls.color, '#111111') >= 4.5 ? '#111111' : '#ffffff'
  if (stacked) {
    return (
      <Box
        component="span"
        sx={{
          display: 'inline-flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 0.25,
          px: 0.55,
          py: 0.35,
          minWidth: 46,
          borderRadius: '8px',
          bgcolor: cls.color,
          color: textColor,
          fontWeight: 700,
          fontSize: '0.68rem',
          lineHeight: 1.05,
          whiteSpace: 'nowrap',
        }}
      >
        <ClassIcon classId={classId} size={iconSize} />
        <span>{label}</span>
      </Box>
    )
  }
  return (
    <Chip
      size="small"
      label={
        <Stack component="span" direction="row" alignItems="center" gap={0.65}>
          <ClassIcon classId={classId} size={iconSize} />
          <span>{label}</span>
        </Stack>
      }
      sx={{
        height: 30,
        fontWeight: 700,
        fontSize: '0.78rem',
        bgcolor: cls.color,
        color: textColor,
        '& .MuiChip-label': {
          px: 1,
          display: 'inline-flex',
          alignItems: 'center',
        },
      }}
    />
  )
}

interface AbilityIconProps {
  abilityId: AbilityId
  size?: number
}

export function AbilityIcon({ abilityId, size = 22 }: AbilityIconProps) {
  return (
    <AssetIcon
      src={`${import.meta.env.BASE_URL}ability-icons/${abilityId}.png`}
      size={size}
    />
  )
}

interface SkillIconProps {
  skillId: SkillId
  size?: number
}

export function SkillIcon({ skillId, size = 22 }: SkillIconProps) {
  return (
    <AssetIcon
      src={`${import.meta.env.BASE_URL}skill-icons/${skillId}.png`}
      size={size}
    />
  )
}

function FeatFallbackGlyph({ category, size }: { category?: FeatCategory; size: number }) {
  const px = Math.max(12, Math.round(size * 0.85))
  switch (category) {
    case 'Melee':
      return <GiCrossedSwords size={px} />
    case 'Ranged':
      return <GiBowArrow size={px} />
    case 'Spellcasting':
      return <GiSpellBook size={px} />
    case 'Defense':
      return <GiShield size={px} />
    case 'Dragonmark':
      return <GiDragonHead size={px} />
    case 'Past Life':
      return <GiCycle size={px} />
    default:
      return <GiStarsStack size={px} />
  }
}

interface FeatIconProps {
  featId: string
  category?: FeatCategory
  size?: number
}

export function FeatIcon({ featId, category, size = 22 }: FeatIconProps) {
  const isCustom = featId.startsWith('custom_')
  const isSafe = !isCustom && SAFE_ICON_ID_RE.test(featId)
  return (
    <AssetIcon
      src={isSafe ? `${import.meta.env.BASE_URL}feat-icons/${featId}.png` : null}
      size={size}
      objectFit="cover"
      fallback={<FeatFallbackGlyph category={category} size={size} />}
    />
  )
}
