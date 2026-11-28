import { bandForLevel, type QuestBand } from './bands.js'
import type { Catalog, CharacterClass, CharacterObservation, QuestRecord } from './ddo.js'

/**
 * Areas that the upstream API labels as wilderness but are actually instanced
 * quest areas. Keep in sync with PATCHED_AREAS in src/api/ddoAudit/areas.ts.
 */
export const FORCED_QUEST_AREAS = new Set<string>([
  '1879303679', // Vision of an Alternate History -> Terror of the Demon Lords
])

export interface ResolvedArea {
  quest: QuestRecord
}

export function levelDistance(quest: QuestRecord, level: number): number {
  const cr = level >= 21 ? (quest.epicCr ?? quest.heroicCr) : (quest.heroicCr ?? quest.epicCr)
  return cr === null ? Number.POSITIVE_INFINITY : Math.abs(cr - level)
}

/**
 * Maps an area to the quest being run there.
 * Returns null for hubs, wilderness, and areas that hold several similarly-leveled
 * quests (those need a human, see the ambiguous-area list in the README).
 */
export function resolveArea(
  areaId: string | null,
  level: number | null,
  catalog: Catalog,
  levelMargin: number,
): ResolvedArea | null {
  if (!areaId) return null

  const quests = catalog.byArea.get(areaId)
  if (!quests || quests.length === 0) return null

  // Default-deny: an area missing from the /areas feed is treated as unusable
  // rather than assumed to be a dungeon. Public hubs never run quests either.
  if (!FORCED_QUEST_AREAS.has(areaId)) {
    if (catalog.areaIsPublic.get(areaId) !== false) return null
    if (catalog.areaIsWilderness.get(areaId) !== false) return null
  }

  if (quests.length === 1) return { quest: quests[0] }
  if (level === null) return null

  const scored = quests
    .map((quest) => ({ quest, distance: levelDistance(quest, level) }))
    .sort((left, right) => left.distance - right.distance)

  // Two candidates at (nearly) the same level band cannot be told apart by level.
  // Written this way so candidates with no CR at all (Infinity) fail closed.
  if (!Number.isFinite(scored[0].distance)) return null
  if (!(scored[1].distance - scored[0].distance >= levelMargin)) return null

  return { quest: scored[0].quest }
}

export interface CharacterState {
  areaId: string | null
  since: string
  samples: number
  questId: string | null
  level: number | null
  lastInsideAt: string | null
  /** Consecutive polls where upstream omitted this character. */
  misses?: number
  /**
   * Everyone seen in the same area during this visit, including the character
   * themselves, with the class and level they had at that moment.
   */
  players?: PlayerSnapshot[]
  /**
   * Set when the character level drops hard: 20+ -> 5- (heroic/racial) or 20+ -> 15
   * (iconic). Cleared when a quest that fits the new life confirms it, or when it
   * expires (24h, 72h for iconic).
   */
  pendingTrAt?: string | null
  /** Which drop `pendingTrAt` came from; absent on states written before iconic support. */
  pendingTrKind?: PendingTrKind | null
}

export type PendingTrKind = 'low' | 'iconic'

export interface PlayerSnapshot {
  id: string
  name: string
  level: number | null
  classes: CharacterClass[]
}

/** A raid group is the largest party DDO allows; anything past it is another group. */
export const MAX_RUN_PARTY = 12

/** Union of two samples, keeping first-seen order; a later snapshot replaces an earlier one. */
export function mergePlayers(
  previous: PlayerSnapshot[] | undefined,
  next: PlayerSnapshot[] | undefined,
): PlayerSnapshot[] {
  const merged = new Map<string, PlayerSnapshot>()
  for (const player of [...(previous ?? []), ...(next ?? [])]) {
    // Bounds both the poller state document and the public payload when an idle
    // character sits inside a busy instance.
    if (!merged.has(player.id) && merged.size >= MAX_RUN_PARTY) continue
    merged.set(player.id, player)
  }
  return [...merged.values()]
}

export interface Reincarnation {
  characterId: string
  at: Date
}

export interface PollerState {
  lastPollAt: string | null
  characters: Record<string, CharacterState>
}

export interface Completion {
  characterId: string
  questId: string
  /** Which version of the quest the run belongs to. */
  band: QuestBand
  exitAt: Date
  /** First sample inside the quest; the run's duration is exitAt - enteredAt. */
  enteredAt: Date
  level: number | null
  /** Who shared the instance, including the character, as seen during the run. */
  players: PlayerSnapshot[]
}

export function emptyState(): PollerState {
  return { lastPollAt: null, characters: {} }
}

/**
 * Records one poll sample per character and emits a completion for every visit
 * that ended on this tick.
 *
 * A visit counts when the character was seen in a resolvable quest area for at
 * least `minSamples` consecutive polls. The exit timestamp is the last sample
 * where they were still inside, so it is never later than reality by more than
 * one poll interval.
 */
export function applyObservations(
  state: PollerState,
  observations: CharacterObservation[],
  now: Date,
  catalog: Catalog,
  options: {
    minSamples: number
    levelMargin: number
    playersByArea?: Map<string, PlayerSnapshot[]>
    /** Roster snapshots by character id, used only when the per-character feed has no area. */
    rosterById?: Map<string, PlayerSnapshot & { areaId: string | null }>
  },
): { state: PollerState; completions: Completion[]; reincarnations: Reincarnation[] } {
  const characters: Record<string, CharacterState> = { ...state.characters }
  const completions: Completion[] = []
  const reincarnations: Reincarnation[] = []

  for (const observed of observations) {
    // The per-character feed can omit a tracked character for a whole short run
    // while the server roster (the data behind "In the same location") still has
    // them. Fill only a missing area: a non-null one is never overridden because
    // we cannot tell which source is fresher.
    const fallback = observed.areaId ? undefined : options.rosterById?.get(observed.characterId)
    const observation =
      fallback?.areaId
        ? {
            ...observed,
            name: observed.name || fallback.name,
            online: true,
            areaId: fallback.areaId,
            level: observed.level ?? fallback.level,
            classes: observed.classes.length > 0 ? observed.classes : fallback.classes,
            missing: false,
          }
        : observed

    const previous = characters[observation.characterId] ?? null

    // One omission is not a logout: hold the state so a transient upstream gap
    // cannot close a visit early (which would also swallow the real exit).
    if (observation.missing && previous && (previous.misses ?? 0) < 1) {
      characters[observation.characterId] = { ...previous, misses: (previous.misses ?? 0) + 1 }
      continue
    }

    const areaId = observation.online ? observation.areaId : null
    const resolved = resolveArea(areaId, observation.level, catalog, options.levelMargin)

    // Only quest instances are recorded: a hub or wilderness area holds every player in
    // it, which would put strangers into the poller state for no reason.
    const samplePlayers =
      resolved && areaId
        ? mergePlayers(
            [
              {
                id: observation.characterId,
                name: observation.name ?? '',
                level: observation.level,
                classes: observation.classes ?? [],
              },
            ],
            options.playersByArea?.get(areaId),
          )
        : []

    // A hard level drop is a reincarnation candidate: 20+ down to 5 or less is a
    // heroic/racial TR, 20+ down to exactly 15 is an iconic one. It only becomes a
    // reincarnation when the character turns up in a quest that fits the new life.
    const previousLevel = previous?.level ?? null
    const droppedToLowLevel =
      previousLevel !== null &&
      previousLevel >= 20 &&
      observation.level !== null &&
      observation.level >= 1 &&
      observation.level <= 5
    const droppedToIconic =
      previousLevel !== null && previousLevel >= 20 && observation.level === 15

    // A candidate that is never confirmed expires, so it cannot fire days later. An
    // iconic one gets three days: TR at night and play the next session is normal, and
    // the drop is already stored as the new level, so a short window loses the event.
    const previousKind = previous?.pendingTrKind ?? null
    const pendingMaxAgeMs = (previousKind === 'iconic' ? 72 : 24) * 60 * 60 * 1000
    const stalePending =
      previous?.pendingTrAt != null &&
      now.getTime() - new Date(previous.pendingTrAt).getTime() > pendingMaxAgeMs
    const carriedPending = stalePending ? null : (previous?.pendingTrAt ?? null)
    const carriedKind = stalePending ? null : previousKind
    const pendingTrAt = droppedToLowLevel || droppedToIconic ? now.toISOString() : carriedPending
    const pendingTrKind: PendingTrKind | null = droppedToLowLevel
      ? 'low'
      : droppedToIconic
        ? 'iconic'
        : carriedKind

    // Low-level confirmations need a level 1-3 quest; an iconic life starts at 15, so a
    // heroic quest proves that life is playable. The level window, the class-level sum
    // and one extra poll rule out a single bad field. The previous level must also be
    // in the window, so a real epic TR (36 -> 20) after a stale 15 sample does not
    // confirm. A fully coherent but stale record can still move a boundary; a manual
    // reset may rewind an auto-detected one for that reason.
    const heroicCr = resolved?.quest.heroicCr ?? null
    const classLevelSum = (observation.classes ?? []).reduce((sum, entry) => sum + entry.level, 0)
    const confirmsTr =
      pendingTrAt !== null &&
      heroicCr !== null &&
      observation.level !== null &&
      (pendingTrKind === 'iconic'
        ? previous?.pendingTrKind === 'iconic' &&
          previous?.pendingTrAt === pendingTrAt &&
          previousLevel !== null &&
          previousLevel >= 15 &&
          previousLevel <= 20 &&
          observation.level >= 15 &&
          observation.level <= 20 &&
          classLevelSum === observation.level
        : observation.level >= 1 && observation.level <= 5 && heroicCr <= 3)
    if (confirmsTr && pendingTrAt) {
      reincarnations.push({ characterId: observation.characterId, at: new Date(pendingTrAt) })
    }

    const nextPendingTrAt = confirmsTr ? null : pendingTrAt
    const nextPendingTrKind = confirmsTr ? null : pendingTrKind

    if (previous && previous.areaId === areaId) {
      characters[observation.characterId] = {
        ...previous,
        samples: previous.samples + 1,
        misses: 0,
        level: observation.level ?? previous.level,
        pendingTrAt: nextPendingTrAt,
        pendingTrKind: nextPendingTrKind,
        players: mergePlayers(previous.players, samplePlayers),
        questId: previous.questId ?? resolved?.quest.id ?? null,
        // Keep the clock running while we still hold a quest for this visit, even
        // if a level change makes the area ambiguous mid-run.
        lastInsideAt:
          resolved || previous.questId ? now.toISOString() : previous.lastInsideAt,
      }
      continue
    }

    if (previous?.questId && previous.samples >= options.minSamples && previous.lastInsideAt) {
      const quest = catalog.questById.get(previous.questId)
      completions.push({
        characterId: observation.characterId,
        questId: previous.questId,
        band: quest ? bandForLevel(quest, previous.level) : 'heroic',
        exitAt: new Date(previous.lastInsideAt),
        enteredAt: new Date(previous.since),
        level: previous.level,
        players: previous.players ?? [],
      })
    }

    characters[observation.characterId] = {
      areaId,
      since: now.toISOString(),
      samples: 1,
      questId: resolved?.quest.id ?? null,
      // Keep the last known level when a poll reports none, so a TR is not missed.
      level: observation.level ?? previous?.level ?? null,
      lastInsideAt: resolved ? now.toISOString() : null,
      misses: 0,
      players: samplePlayers,
      pendingTrAt: nextPendingTrAt,
      pendingTrKind: nextPendingTrKind,
    }
  }

  return { state: { lastPollAt: now.toISOString(), characters }, completions, reincarnations }
}
