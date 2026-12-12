import { Box, Chip, Stack } from '@mui/material'
import { getContrastRatio } from '@mui/material/styles'
import { useState } from 'react'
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
import type { ClassId, FeatCategory, SkillId } from '@/domains/trPlanner/types'

export const BONUS_FEAT_BG = '#b39ddb'
export const BONUS_FEAT_TEXT = '#140e24'
export const BONUS_FEAT_BORDER = 'rgba(179, 157, 219, 0.65)'

interface ClassIconProps {
  classId: ClassId
  size?: number
}

export function ClassIcon({ classId, size = 22 }: ClassIconProps) {
  const [failedId, setFailedId] = useState<string | null>(null)
  const cls = CLASS_MAP[classId]
  const fileName = cls.baseClassId.replace(/_/g, '-')
  const failed = failedId === classId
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
      }}
    >
      {!failed && (
        <Box
          component="img"
          src={`${import.meta.env.BASE_URL}class-icons/${fileName}.png`}
          alt=""
          sx={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
          onError={() => setFailedId(classId)}
        />
      )}
    </Box>
  )
}

interface ClassChipProps {
  classId: ClassId
  label: string
  iconSize?: number
}

/**
 * Renders a class badge with the class icon cleanly centered inside the pill label
 * (avoiding MUI Chip's default icon prop margins that clip/overflow on compact chips).
 */
export function ClassChip({ classId, label, iconSize = 20 }: ClassChipProps) {
  const cls = CLASS_MAP[classId]
  const textColor = getContrastRatio(cls.color, '#111111') >= 4.5 ? '#111111' : '#ffffff'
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

interface SkillIconProps {
  skillId: SkillId
  size?: number
}

export function SkillIcon({ skillId, size = 22 }: SkillIconProps) {
  const [failedId, setFailedId] = useState<string | null>(null)
  const failed = failedId === skillId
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
      }}
    >
      {!failed && (
        <Box
          component="img"
          src={`${import.meta.env.BASE_URL}skill-icons/${skillId}.png`}
          alt=""
          sx={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
          onError={() => setFailedId(skillId)}
        />
      )}
    </Box>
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
  const [failedFeatId, setFailedFeatId] = useState<string | null>(null)
  const imgFailed = failedFeatId === featId
  const isCustom = featId.startsWith('custom_')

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
        bgcolor: imgFailed || isCustom ? 'rgba(255, 255, 255, 0.12)' : 'transparent',
      }}
    >
      {imgFailed || isCustom ? (
        <FeatFallbackGlyph category={category} size={size} />
      ) : (
        <Box
          component="img"
          src={`${import.meta.env.BASE_URL}feat-icons/${featId}.png`}
          alt=""
          sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          onError={() => setFailedFeatId(featId)}
        />
      )}
    </Box>
  )
}
