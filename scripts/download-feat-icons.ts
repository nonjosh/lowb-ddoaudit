import { Buffer } from 'node:buffer'
import { access, mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

import { DDO_ALL_FEATS } from '../src/domains/trPlanner/featData'

const OUT_DIR = path.resolve(process.cwd(), 'public/feat-icons')

const EXPLICIT_ICON_URLS: Record<string, string> = {
  // Dragonmarks
  dm_warding: 'https://images.ddowiki.com/Dragonmark_warding.png',
  dm_shadow: 'https://images.ddowiki.com/Dragonmark_shadow.png',
  dm_scribing: 'https://images.ddowiki.com/Icon_Enhancement_Greater_Dragonmark_of_Scribing.png',
  dm_storm: 'https://images.ddowiki.com/DragonmarkStorm.png',
  dm_finding: 'https://images.ddowiki.com/DragonmarkofFinding.png',
  dm_healing: 'https://images.ddowiki.com/Dragonmark_healing.png',
  dm_making: 'https://images.ddowiki.com/Dragonmark_making.png',
  dm_passage: 'https://images.ddowiki.com/Dragonmark_passage.png',
  dm_sentinel: 'https://images.ddowiki.com/Dragonmark_sentinel.png',
  // Shield / Melee special names
  shield_deflection: 'https://images.ddowiki.com/Icon_Feat_Improved_Shield_Bash.png',
  shield_proficiency: 'https://images.ddowiki.com/Icon_Feat_Shield_Proficiency.png',
  manyshot: 'https://images.ddowiki.com/Icon_Feat_Many_Shot.png',
  bow_strength: 'https://images.ddowiki.com/Feat_bow_strength.png',
  stunning_blow: 'https://images.ddowiki.com/Stunning_Blow_icon.png',
  deflect_arrows: 'https://images.ddowiki.com/DeflectArrowIcon.png',
  accelerate_spell: 'https://images.ddowiki.com/Icon_Feat_Accelerate.png',
  // Past lives
  pl_acolyte_divine: 'https://images.ddowiki.com/Icon_Feat_Past_Life_Favored_Soul.png',
  pl_arcane_initiate: 'https://images.ddowiki.com/Icon_Feat_Past_Life_Wizard.png',
  pl_arcane_prodigy: 'https://images.ddowiki.com/Icon_Feat_Past_Life_Sorcerer.png',
  pl_bardic_dilettante: 'https://images.ddowiki.com/Icon_Feat_Past_Life_Bard.png',
  pl_berserkers_fury: 'https://images.ddowiki.com/Icon_Feat_Past_Life_Barbarian.png',
  pl_delver_forbidden: 'https://images.ddowiki.com/Icon_Feat_Past_Life_Warlock.png',
  pl_disciple_fist: 'https://images.ddowiki.com/Icon_Feat_Past_Life_Monk.png',
  pl_harbinger_nature: 'https://images.ddowiki.com/Icon_Feat_Past_Life_Druid.png',
  pl_initiate_faith: 'https://images.ddowiki.com/Icon_Feat_Past_Life_Cleric.png',
  pl_mixer_magics: 'https://images.ddowiki.com/Icon_Feat_Past_Life_Alchemist.png',
  pl_sneak_shadows: 'https://images.ddowiki.com/Icon_Feat_Past_Life_Rogue.png',
  pl_soldier_faith: 'https://images.ddowiki.com/Icon_Feat_Past_Life_Paladin.png',
  pl_student_artifice: 'https://images.ddowiki.com/Icon_Feat_Past_Life_Artificer.png',
  pl_student_sword: 'https://images.ddowiki.com/Icon_Feat_Past_Life_Fighter.png',
  pl_warrior_wild: 'https://images.ddowiki.com/Icon_Feat_Past_Life_Ranger.png',
}

function candidateUrlsForFeat(id: string, wikiSlug?: string): string[] {
  const urls: string[] = []
  if (EXPLICIT_ICON_URLS[id]) urls.push(EXPLICIT_ICON_URLS[id])
  if (wikiSlug) {
    const clean = wikiSlug.replace(/^Proficiency:_/, 'Exotic_Weapon_Proficiency_')
    urls.push(`https://images.ddowiki.com/Icon_Feat_${wikiSlug}.png`)
    if (clean !== wikiSlug) urls.push(`https://images.ddowiki.com/Icon_Feat_${clean}.png`)
    urls.push(`https://images.ddowiki.com/Feat_${wikiSlug}.png`)
  }
  if (id.startsWith('ewp_')) urls.push('https://images.ddowiki.com/Icon_Feat_Exotic_Weapon_Proficiency.png')
  if (id.startsWith('wf_')) urls.push('https://images.ddowiki.com/Icon_Feat_Weapon_Focus.png')
  if (id.startsWith('ws_')) urls.push('https://images.ddowiki.com/Icon_Feat_Weapon_Specialization.png')
  if (id.startsWith('gwf_')) urls.push('https://images.ddowiki.com/Icon_Feat_Greater_Weapon_Focus.png')
  if (id.startsWith('gws_')) urls.push('https://images.ddowiki.com/Icon_Feat_Greater_Weapon_Specialization.png')
  if (id.startsWith('ic_')) urls.push('https://images.ddowiki.com/Icon_Feat_Improved_Critical.png')
  if (id.startsWith('sf_') && !id.startsWith('sf_intimidate')) {
    urls.push('https://images.ddowiki.com/Icon_Feat_Spell_Focus.png')
  }
  if (id.startsWith('gsf_')) urls.push('https://images.ddowiki.com/Icon_Feat_Greater_Spell_Focus.png')
  if (
    id === 'sf_intimidate' ||
    id === 'sf_umd' ||
    id === 'sf_search' ||
    id === 'sf_disable_device' ||
    id === 'sf_concentration' ||
    id === 'sf_perform' ||
    id === 'sf_heal' ||
    id === 'sf_balance'
  ) {
    urls.push('https://images.ddowiki.com/Icon_Feat_Skill_Focus.png')
  }
  if (id === 'iswf' || id === 'gswf') {
    urls.push('https://images.ddowiki.com/Icon_Feat_Single_Weapon_Fighting.png')
  }
  if (id.startsWith('esp_')) {
    urls.push('https://images.ddowiki.com/Icon_Feat_Epic_Spell_Power.png')
  }
  if (id.startsWith('spell_specialty_')) {
    urls.push('https://images.ddowiki.com/Icon_Feat_Spell_Focus.png')
  }
  if (wikiSlug) {
    urls.push(`https://images.ddowiki.com/Icon_${wikiSlug}.png`)
  }
  return Array.from(new Set(urls))
}

async function fetchPng(url: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) })
    if (!res.ok) return null
    const ct = res.headers.get('content-type') ?? ''
    if (!ct.includes('image/')) return null
    const buf = Buffer.from(await res.arrayBuffer())
    return buf.length > 100 ? buf : null
  } catch {
    return null
  }
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await access(p)
    return true
  } catch {
    return false
  }
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true })
  const force = process.argv.includes('--force')
  let ok = 0
  let skipped = 0
  const missing: string[] = []

  // Process in small batches of 8 to be polite
  for (let i = 0; i < DDO_ALL_FEATS.length; i += 8) {
    const batch = DDO_ALL_FEATS.slice(i, i + 8)
    await Promise.all(
      batch.map(async (feat) => {
        const outPath = path.join(OUT_DIR, `${feat.id}.png`)
        if (!force && (await fileExists(outPath))) {
          skipped += 1
          return
        }
        const candidates = candidateUrlsForFeat(feat.id, feat.wikiSlug)
        for (const url of candidates) {
          const buf = await fetchPng(url)
          if (buf) {
            await writeFile(outPath, buf)
            ok += 1
            return
          }
        }
        missing.push(feat.id)
      }),
    )
  }

  console.log(`Downloaded ${ok} icons, skipped ${skipped} existing, ${missing.length} missing (${DDO_ALL_FEATS.length} total).`)
  if (missing.length > 0) {
    console.log('Missing (will use RPG category icon fallback):', missing.join(', '))
  }
}

void main()
