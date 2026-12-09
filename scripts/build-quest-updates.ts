#!/usr/bin/env npx tsx
/* eslint-disable no-undef */
/**
 * Rebuilds src/data/questUpdates.json, the cached quest / pack / saga -> update map.
 * The raid index is derived from the quest records where `raid` is true.
 *
 * Usage: npx tsx scripts/build-quest-updates.ts
 *
 * Source: https://ddowiki.com/page/Quests_by_update (read through the Jina reader
 * proxy because ddowiki.com blocks automated requests).
 *
 * Each wiki section is an update, module or the base game, and its bullet list names
 * the quests that section introduced (or reworked). A quest can appear in more than
 * one section; the earliest section wins, so a rework never relabels old content.
 * Names are resolved to DDO Audit quest ids with the same exact -> normalized ->
 * chain / "Return to " rules as build-quest-groupings.ts, plus a few wiki-only spellings.
 * Unresolved update quests are printed instead of guessed.
 */

import * as fs from 'fs'
import * as path from 'path'

const WIKI_URL = 'https://r.jina.ai/https://ddowiki.com/page/Quests_by_update'
const QUESTS_URL = 'https://api.ddoaudit.com/v1/quests?force=false'
const OUTPUT_PATH = path.join(process.cwd(), 'src', 'data', 'questUpdates.json')
const SAGAS_PATH = path.join(process.cwd(), 'src', 'data', 'sagas.json')

interface QuestRecord {
  id: string | number
  name?: string | null
  group_size?: string | null
  required_adventure_pack?: string | null
}

interface SagaRecord {
  name: string
  adventurePacks?: string[]
  quests: string[]
}

interface Section {
  /** Lower runs first: base game 0, modules N, updates 1000 + N. */
  rank: number
  /** Display label, null for base game and modules (no update shown). */
  label: string | null
}

/** Wiki spellings that only become the API spelling after an extra step. */
const WIKI_ALIASES: Record<string, string> = {
  // The wiki lists this raid by its codex name; the API calls it The Legendary Shroud.
  'codex and the shroud': 'legendary shroud',
  // Short/old spellings the API does not use.
  'storming the beaches': 'storm the beaches',
  'toee fire node': 'temple of elemental evil fire node',
  'toee water node': 'temple of elemental evil water node',
}

function normalizeQuestName(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/\(\s*(?:quest|epic)\s*\)/g, '')
    .replace(/^legendary\s+(?:the|a)\s+/, 'legendary ')
    .replace(/^(a|an|the)\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Must stay identical to normalizeRaidName in src/domains/raids/raidUpdates.ts. */
function normalizeRaidName(name: string): string {
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/['’`]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

function parseSection(heading: string): Section | null {
  const update = /\bUpdate\s+(\d+)\b/i.exec(heading)
  if (update) return { rank: 1000 + Number(update[1]), label: `U${update[1]}` }
  const module = /\bModule\s+(\d+)\b/i.exec(heading)
  if (module) return { rank: Number(module[1]), label: null }
  if (/Stormreach/i.test(heading)) return { rank: 0, label: null }
  return null
}

function parseWiki(markdown: string): Map<string, { section: Section; name: string }> {
  const byName = new Map<string, { section: Section; name: string }>()
  let section: Section | null = null

  for (const line of markdown.split('\n')) {
    if (line.startsWith('## ')) {
      const heading = /^##\s+(.+?)(?:\[\[edit\]|$)/.exec(line)?.[1] ?? ''
      section = parseSection(heading)
      continue
    }
    if (!section) continue

    // Every bullet, including the indented quests inside a chain: base-game quests
    // are often only listed as children, and they must outrank a later rework.
    const bullet = /^\s*\*\s+\[([^\]]+)\]/.exec(line)
    if (!bullet) continue
    const name = bullet[1]
    const key = normalizeQuestName(name)
    const existing = byName.get(key)
    if (!existing || section.rank < existing.section.rank) byName.set(key, { section, name })
  }

  return byName
}

async function main() {
  const response = await fetch(WIKI_URL, {
    headers: { accept: 'text/plain' },
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok) throw new Error(`Wiki fetch failed (${response.status})`)
  const sections = parseWiki(await response.text())
  if (sections.size === 0) throw new Error('No quests parsed — wiki layout changed')

  const questsResponse = await fetch(QUESTS_URL, { signal: AbortSignal.timeout(30_000) })
  if (!questsResponse.ok) throw new Error(`Quest fetch failed (${questsResponse.status})`)
  const payload = (await questsResponse.json()) as { data?: QuestRecord[] } | QuestRecord[]
  const quests = Array.isArray(payload) ? payload : (payload.data ?? [])

  const idsByName = new Map<string, string[]>()
  const idsByNormalizedName = new Map<string, string[]>()
  const questById = new Map<string, QuestRecord>()
  const addTo = (map: Map<string, string[]>, key: string, id: string) =>
    map.set(key, [...(map.get(key) ?? []), id])

  for (const quest of quests) {
    const id = quest.id === undefined || quest.id === null ? '' : String(quest.id)
    const name = (quest.name ?? '').trim()
    if (!id || !name) continue
    questById.set(id, quest)
    addTo(idsByName, name, id)
    addTo(idsByNormalizedName, normalizeQuestName(name), id)
  }

  const resolveWikiName = (name: string): string[] => {
    const key = normalizeQuestName(name)
    const exact = idsByName.get(name)
    if (exact) return exact
    const normalized = idsByNormalizedName.get(key) ?? idsByNormalizedName.get(WIKI_ALIASES[key] ?? '')
    if (normalized) return normalized
    // Base-game sections name a quest by its chain ("Duality: The Old Archives");
    // the API stores the child name. Exact matches still win above.
    const chain = normalizeQuestName(name.replace(/^[^:]+:\s*/, ''))
    if (chain !== key) {
      const chained = idsByNormalizedName.get(chain)
      if (chained) return chained
    }
    return idsByNormalizedName.get(key.replace(/^return to\s+/, '')) ?? []
  }

  const resolved = new Map<string, Section>()
  const unresolved: string[] = []

  for (const { section, name } of sections.values()) {
    const ids = resolveWikiName(name)
    if (ids.length === 0) {
      if (section.label) unresolved.push(name)
      continue
    }
    for (const id of new Set(ids)) {
      const existing = resolved.get(id)
      if (!existing || section.rank < existing.rank) resolved.set(id, section)
    }
  }

  interface QuestUpdateRecord {
    name: string
    update: string
    raid: boolean
  }
  const questUpdates: Record<string, QuestUpdateRecord> = {}
  for (const [id, section] of resolved) {
    const quest = questById.get(id)
    if (!section.label || !quest?.name) continue
    questUpdates[id] = {
      name: quest.name,
      update: section.label,
      raid: String(quest.group_size ?? '').toLowerCase() === 'raid',
    }
  }

  // Base-game packs stay unlabelled, so a later rework never relabels the pack.
  // Otherwise take the most common labelled update: a prelude quest can sit in a pack
  // with a different update (Shadowfell Conspiracy has one U18 quest and twelve U19).
  const packFirst = new Map<string, Section>()
  const packTally = new Map<string, Map<string, { count: number; rank: number }>>()
  for (const quest of quests) {
    const id = quest.id === undefined || quest.id === null ? '' : String(quest.id)
    const pack = (quest.required_adventure_pack ?? '').trim()
    const entry = resolved.get(id)
    if (!pack || !entry) continue

    const first = packFirst.get(pack)
    if (!first || entry.rank < first.rank) packFirst.set(pack, entry)
    if (!entry.label) continue

    const tally = packTally.get(pack) ?? new Map<string, { count: number; rank: number }>()
    const current = tally.get(entry.label) ?? { count: 0, rank: entry.rank }
    tally.set(entry.label, { count: current.count + 1, rank: Math.min(current.rank, entry.rank) })
    packTally.set(pack, tally)
  }

  const packUpdates: Record<string, string> = {}
  for (const [pack, first] of packFirst) {
    if (!first.label) continue
    const tally = packTally.get(pack)
    if (!tally) continue
    const [label] = [...tally.entries()].sort(
      (left, right) => right[1].count - left[1].count || left[1].rank - right[1].rank,
    )[0]
    packUpdates[pack] = label
  }
  // U25 introduced this pack; U56 replaced its retired quests with the current ToEE set,
  // so the quest-derived badge would be the revamp. Drop this when upstream/wiki agrees.
  const PACK_UPDATE_OVERRIDES: Record<string, string> = {
    'The Temple of Elemental Evil': 'U25',
  }
  for (const [pack, update] of Object.entries(PACK_UPDATE_OVERRIDES)) {
    if (packFirst.has(pack)) packUpdates[pack] = update
  }

  // If the base-game heading is renamed or lost, its quests fall through to the U45
  // rework section and these two packs acquire a badge. Fail instead of shipping it.
  if (packUpdates['The Catacombs'] || packUpdates["Delera's Tomb"]) {
    throw new Error('Base-game section missing or unparsed — wiki layout changed')
  }

  const raidUpdates: Record<string, string> = {}
  for (const record of Object.values(questUpdates)) {
    if (record.raid) raidUpdates[normalizeRaidName(record.name)] = record.update
  }

  // A saga gets a label from its quests when they all point at one update. Sagas that
  // include a prelude quest or span several packs fall back to their adventure pack,
  // then stay unlabelled if that is ambiguous too (e.g. Honor of the Huntsilvers).
  const sagasData = JSON.parse(fs.readFileSync(SAGAS_PATH, 'utf8')) as Record<string, SagaRecord[]>
  const packUpdatesByName = new Map(
    Object.entries(packUpdates).map(([pack, label]) => [normalizeQuestName(pack), label]),
  )
  const sagaUpdates: Record<string, string> = {}
  for (const sagas of Object.values(sagasData)) {
    for (const saga of sagas) {
      const questLabels = new Set<string>()
      for (const questName of saga.quests ?? []) {
        for (const id of resolveWikiName(questName)) {
          const section = resolved.get(id)
          if (section?.label) questLabels.add(section.label)
        }
      }
      const packLabels = new Set<string>()
      let knownPacks = 0
      for (const pack of saga.adventurePacks ?? []) {
        const label = packUpdatesByName.get(normalizeQuestName(pack))
        if (label) {
          packLabels.add(label)
          knownPacks += 1
        }
      }
      const allPacksKnown = knownPacks > 0 && knownPacks === (saga.adventurePacks ?? []).length
      const label = questLabels.size === 1
        ? [...questLabels][0]
        : allPacksKnown && packLabels.size === 1
          ? [...packLabels][0]
          : null
      if (label) sagaUpdates[saga.name] = label
    }
  }

  // Layout-change guard: these are stable, long-released raids. A change here means the
  // wiki page shape changed or a name no longer resolves, not that the game moved.
  const expectedRaids: Record<string, string> = {
    'old baba\'s hut': 'U37',
    'killing time': 'U40',
    'riding the storm out': 'U35',
    'legendary lord of blades': 'U47',
    'den of vipers': 'U72',
    'terror of the demon lords': 'U81',
  }
  for (const [name, update] of Object.entries(expectedRaids)) {
    if (raidUpdates[name] !== update) {
      throw new Error(`Expected ${name} in ${update}, got ${raidUpdates[name] ?? 'nothing'} — wiki layout changed`)
    }
  }

  const output = {
    generatedAt: new Date().toISOString(),
    source: 'https://ddowiki.com/page/Quests_by_update',
    quests: questUpdates,
    packs: packUpdates,
    sagas: sagaUpdates,
  }
  fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(output, null, 2)}\n`)

  console.log(
    `Wrote ${path.relative(process.cwd(), OUTPUT_PATH)}: ` +
      `${Object.keys(questUpdates).length} quests, ${Object.keys(packUpdates).length} packs, ` +
      `${Object.keys(raidUpdates).length} raids, ${Object.keys(sagaUpdates).length} sagas`,
  )
  if (unresolved.length > 0) {
    console.warn(`${unresolved.length} update quest name(s) are absent from the API and were skipped:`)
    for (const name of unresolved.sort()) console.warn(`  ${name}`)
  }
  const raids = Object.entries(raidUpdates).sort(([a], [b]) => a.localeCompare(b))
  if (raids.length > 0) {
    console.log('Raids:')
    for (const [name, update] of raids) console.log(`  [${update}] ${name}`)
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
