import assert from 'node:assert/strict'
import test from 'node:test'

import { getCatalog, fetchServerRoster } from '../dist/ddo.js'
import { applyObservations, emptyState, resolveArea } from '../dist/detect.js'

const options = { minSamples: 2, levelMargin: 4 }
const catalog = await getCatalog()
const roster = await fetchServerRoster('Shadowdale')

/** First instanced, single-quest area whose quest matches, for the TR tests. */
function singleQuestArea(matches) {
  return [...catalog.byArea.entries()].find(([areaId, quests]) => {
    if (quests.length !== 1) return false
    if (catalog.areaIsPublic.get(areaId) !== false) return false
    if (catalog.areaIsWilderness.get(areaId) !== false) return false
    return matches(quests[0])
  })
}

test('the server roster carries names, areas and classes', () => {
  assert.ok(roster.length > 50, `only ${roster.length} online characters`)
  const withClasses = roster.filter((character) => character.name && character.classes.length > 0)
  assert.ok(withClasses.length > 0, 'no roster character had a name and classes')
  assert.ok(withClasses.some((character) => character.areaId !== null))
})

test('roster class levels sum to the total level', () => {
  // The iconic TR guard compares that sum to the reported level; a renamed or
  // dropped `classes` field would otherwise disable detection silently.
  const withClasses = roster.filter((character) => character.classes.length > 0)
  assert.ok(withClasses.length > 50, `only ${withClasses.length} characters carried classes`)
  const mismatched = withClasses.filter(
    (character) => character.classes.reduce((sum, entry) => sum + entry.level, 0) !== character.level,
  )
  assert.deepEqual(mismatched.slice(0, 5), [], 'class levels no longer sum to the total level')
})

test('catalog covers the live quest list', () => {
  assert.ok(catalog.questById.size > 600, `only ${catalog.questById.size} quests`)
  assert.ok(catalog.byArea.size > 500, `only ${catalog.byArea.size} quest areas`)
  assert.ok(catalog.areaIsWilderness.size > 500)
})

test('wilderness zones are not treated as dungeons', () => {
  // Sorrowdusk Isle is an adventure area that also exists as a quest record.
  assert.equal(resolveArea('1879061486', 15, catalog, options.levelMargin), null)
})

test('mislabeled wilderness area is force-resolved', () => {
  // Vision of an Alternate History is flagged wilderness upstream but is the
  // Terror of the Demon Lords instance.
  const resolved = resolveArea('1879303679', 30, catalog, options.levelMargin)
  assert.equal(resolved?.quest.name, 'Terror of the Demon Lords')
})

test('heroic and legendary variants split on character level', () => {
  const heroic = resolveArea('1879132475', 18, catalog, options.levelMargin)
  const legendary = resolveArea('1879132475', 32, catalog, options.levelMargin)
  assert.equal(heroic?.quest.name, 'The Master Artificer')
  assert.equal(legendary?.quest.name, 'Legendary Master Artificer')
})

test('same-band multi-quest areas stay ambiguous', () => {
  // Outer Splinterskull Fortress holds seven quests around level 3-7.
  assert.equal(resolveArea('1879057422', 15, catalog, options.levelMargin), null)
})

test('public hub areas are ignored', () => {
  // The Marketplace is a public zone and never holds a quest visit.
  assert.equal(resolveArea('1879057731', 18, catalog, options.levelMargin), null)
  // Eveningstar exists twice; the public id must not resolve even though the
  // instanced id does.
  assert.equal(resolveArea('1879146142', 18, catalog, options.levelMargin), null)
  assert.ok(resolveArea('1879147309', 18, catalog, options.levelMargin))
})

test('a two-sample visit is recorded, a single-sample one is not', () => {
  const inside = { characterId: 'c1', online: true, areaId: '1879132475', level: 19, updatedAt: null }
  const outside = { characterId: 'c1', online: true, areaId: '1879248486', level: 19, updatedAt: null }

  const t0 = new Date('2026-01-01T00:00:00Z')
  const t1 = new Date('2026-01-01T00:01:00Z')
  const t2 = new Date('2026-01-01T00:02:00Z')
  const t3 = new Date('2026-01-01T00:03:00Z')

  const first = applyObservations(emptyState(), [inside], t0, catalog, options)
  assert.equal(first.completions.length, 0)

  const second = applyObservations(first.state, [inside], t1, catalog, options)
  assert.equal(second.completions.length, 0)

  const third = applyObservations(second.state, [outside], t2, catalog, options)
  assert.equal(third.completions.length, 1)
  assert.equal(third.completions[0].exitAt.toISOString(), t1.toISOString())
  assert.equal(catalog.questById.get(third.completions[0].questId)?.name, 'The Master Artificer')
  assert.equal(third.completions[0].band, 'heroic')

  // Re-applying the same observation must not produce a second completion.
  const fourth = applyObservations(third.state, [outside], t3, catalog, options)
  assert.equal(fourth.completions.length, 0)
})

test('a run records the characters sharing its instance with class and level', () => {
  const self = {
    characterId: 'c9',
    name: 'Self',
    online: true,
    areaId: '1879132475',
    level: 19,
    classes: [{ name: 'Fighter', level: 19 }],
    updatedAt: null,
  }
  const outside = { ...self, areaId: '1879248486' }
  const buddy = {
    id: 'p2',
    name: 'Buddy',
    level: 18,
    classes: [{ name: 'Rogue', level: 18 }],
  }
  // The buddy leaves after the first sample; the union keeps them in the run.
  const first = applyObservations(emptyState(), [self], new Date('2026-01-01T00:00:00Z'), catalog, {
    ...options,
    playersByArea: new Map([[self.areaId, [buddy]]]),
  })
  const second = applyObservations(first.state, [self], new Date('2026-01-01T00:01:00Z'), catalog, options)
  const third = applyObservations(second.state, [outside], new Date('2026-01-01T00:02:00Z'), catalog, options)

  assert.equal(third.completions.length, 1)
  const players = third.completions[0].players
  assert.deepEqual(players.map((player) => player.id), ['c9', 'p2'])
  assert.deepEqual(players[0].classes, [{ name: 'Fighter', level: 19 }])
  assert.equal(players[1].level, 18)
})

test('a single upstream omission does not close a visit', () => {
  const inside = { characterId: 'c3', online: true, areaId: '1879132475', level: 19, updatedAt: null }
  const omitted = { characterId: 'c3', online: false, areaId: null, level: null, updatedAt: null, missing: true }

  const t0 = new Date('2026-01-01T00:00:00Z')
  const t1 = new Date('2026-01-01T00:01:00Z')
  const t2 = new Date('2026-01-01T00:02:00Z')
  const t3 = new Date('2026-01-01T00:03:00Z')
  const t4 = new Date('2026-01-01T00:04:00Z')

  const first = applyObservations(emptyState(), [inside], t0, catalog, options)
  const second = applyObservations(first.state, [inside], t1, catalog, options)
  const missingOnce = applyObservations(second.state, [omitted], t2, catalog, options)
  assert.equal(missingOnce.completions.length, 0)
  assert.equal(missingOnce.state.characters.c3.samples, 2)

  // A second consecutive omission is a real logout: close at the last inside sample.
  const missingTwice = applyObservations(missingOnce.state, [omitted], t3, catalog, options)
  assert.equal(missingTwice.completions.length, 1)
  assert.equal(missingTwice.completions[0].exitAt.toISOString(), t1.toISOString())

  // Reconnecting later starts a fresh visit.
  const back = applyObservations(missingTwice.state, [inside], t4, catalog, options)
  assert.equal(back.completions.length, 0)
  assert.equal(back.state.characters.c3.samples, 1)
})

test('a level drop into a low-level quest records a reincarnation', () => {
  // Pick any uniquely-mapped low-level quest area from the live catalog.
  const lowLevel = [...catalog.byArea.entries()].find(([areaId, quests]) => {
    if (quests.length !== 1) return false
    const quest = quests[0]
    if (catalog.areaIsPublic.get(areaId) !== false) return false
    if (catalog.areaIsWilderness.get(areaId) !== false) return false
    return quest.heroicCr !== null && quest.heroicCr <= 3
  })
  assert.ok(lowLevel, 'no low-level quest area in the catalog')
  const [areaId] = lowLevel

  const level20 = { characterId: 'tr1', online: true, areaId: '1879248486', level: 20, updatedAt: null }
  const level1Inside = { characterId: 'tr1', online: true, areaId, level: 1, updatedAt: null }

  const t0 = new Date('2026-01-01T00:00:00Z')
  const t1 = new Date('2026-01-01T00:01:00Z')

  const before = applyObservations(emptyState(), [level20], t0, catalog, options)
  assert.equal(before.reincarnations.length, 0)

  const after = applyObservations(before.state, [level1Inside], t1, catalog, options)
  assert.equal(after.reincarnations.length, 1)
  assert.equal(after.reincarnations[0].characterId, 'tr1')
  assert.equal(after.reincarnations[0].at.toISOString(), t1.toISOString())
  assert.equal(after.state.characters.tr1.pendingTrAt, null)

  // The dropped level is remembered, so a second low-level quest does not fire again.
  const again = applyObservations(after.state, [level1Inside], new Date('2026-01-01T00:02:00Z'), catalog, options)
  assert.equal(again.reincarnations.length, 0)
})

test('a level drop without a low-level quest does not record a reincarnation', () => {
  const level20 = { characterId: 'tr2', online: true, areaId: '1879248486', level: 20, updatedAt: null }
  const level1Hub = { characterId: 'tr2', online: true, areaId: '1879057731', level: 1, updatedAt: null }

  const t0 = new Date('2026-01-01T00:00:00Z')
  const t1 = new Date('2026-01-01T00:01:00Z')

  const before = applyObservations(emptyState(), [level20], t0, catalog, options)
  const after = applyObservations(before.state, [level1Hub], t1, catalog, options)
  assert.equal(after.reincarnations.length, 0)
  assert.ok(after.state.characters.tr2.pendingTrAt, 'the candidate should stay pending')
})

test('a level drop to 15 into a heroic quest records an iconic reincarnation', () => {
  // Replays Zenrar's iconic TR: an epic character drops to 15, then runs a low heroic
  // quest (his was level 8, which the low-level rule would never confirm).
  const heroic = singleQuestArea((quest) => quest.heroicCr !== null && quest.heroicCr >= 6 && quest.heroicCr <= 17)
  assert.ok(heroic, 'no mid-heroic quest area in the catalog')
  const [areaId] = heroic

  const epic = {
    characterId: 'tr3',
    online: true,
    areaId: '1879248486',
    level: 36,
    updatedAt: null,
    classes: [
      { name: 'Fighter', level: 20 },
      { name: 'Epic', level: 10 },
      { name: 'Legendary', level: 6 },
    ],
  }
  const level15Inside = {
    characterId: 'tr3',
    online: true,
    areaId,
    level: 15,
    updatedAt: null,
    classes: [
      { name: 'Barbarian', level: 9 },
      { name: 'Artificer', level: 3 },
      { name: 'Ranger', level: 3 },
    ],
  }

  const t0 = new Date('2026-01-01T00:00:00Z')
  const t1 = new Date('2026-01-01T00:01:00Z')
  const t2 = new Date('2026-01-01T00:02:00Z')
  const t3 = new Date('2026-01-01T00:03:00Z')

  const before = applyObservations(emptyState(), [epic], t0, catalog, options)
  assert.equal(before.reincarnations.length, 0)

  // The drop and the first in-quest sample are the same poll: candidate only.
  const dropped = applyObservations(before.state, [level15Inside], t1, catalog, options)
  assert.equal(dropped.reincarnations.length, 0)
  assert.equal(dropped.state.characters.tr3.pendingTrKind, 'iconic')

  // One more poll inside strips the one-sample glitch and confirms.
  const after = applyObservations(dropped.state, [level15Inside], t2, catalog, options)
  assert.equal(after.reincarnations.length, 1)
  assert.equal(after.reincarnations[0].characterId, 'tr3')
  assert.equal(after.reincarnations[0].at.toISOString(), t1.toISOString())
  assert.equal(after.state.characters.tr3.pendingTrAt, null)
  assert.equal(after.state.characters.tr3.pendingTrKind, null)

  // The level is remembered, so the rest of the new life does not fire again.
  const again = applyObservations(after.state, [level15Inside], t3, catalog, options)
  assert.equal(again.reincarnations.length, 0)
})

test('a level 15 read whose classes still sum to 36 does not confirm an iconic TR', () => {
  // The area resolves to a heroic quest at level 15, so only the class sum stops this.
  const epicClasses = [
    { name: 'Fighter', level: 20 },
    { name: 'Epic', level: 10 },
    { name: 'Legendary', level: 6 },
  ]
  const realClasses = [
    { name: 'Barbarian', level: 9 },
    { name: 'Artificer', level: 3 },
    { name: 'Ranger', level: 3 },
  ]
  const epic = { characterId: 'tr5', online: true, areaId: '1879248486', level: 36, updatedAt: null, classes: epicClasses }
  const flaky = { characterId: 'tr5', online: true, areaId: '1879132475', level: 15, updatedAt: null, classes: epicClasses }
  const real = { characterId: 'tr5', online: true, areaId: '1879132475', level: 15, updatedAt: null, classes: realClasses }

  const t0 = new Date('2026-01-01T00:00:00Z')
  const t1 = new Date('2026-01-01T00:01:00Z')
  const t2 = new Date('2026-01-01T00:02:00Z')
  const t3 = new Date('2026-01-01T00:03:00Z')

  const before = applyObservations(emptyState(), [epic], t0, catalog, options)
  const stuck = applyObservations(before.state, [flaky], t1, catalog, options)
  const stillStuck = applyObservations(stuck.state, [flaky], t2, catalog, options)
  assert.equal(stillStuck.reincarnations.length, 0)
  assert.ok(stillStuck.state.characters.tr5.pendingTrAt, 'the candidate should stay pending')

  // The classes match the level on a later poll, so the real drop confirms.
  const after = applyObservations(stillStuck.state, [real], t3, catalog, options)
  assert.equal(after.reincarnations.length, 1)
  assert.equal(after.reincarnations[0].at.toISOString(), t1.toISOString())
})

test('a flaky level 15 read in a legendary area does not confirm an iconic TR', () => {
  // Same drop, but the character is actually still epic and inside legendary content.
  const legendary = singleQuestArea((quest) => quest.heroicCr === null && quest.epicCr !== null)
  assert.ok(legendary, 'no legendary-only quest area in the catalog')
  const [areaId] = legendary

  // Classes match the level, so only the missing heroic CR blocks the confirmation.
  const classes = [
    { name: 'Barbarian', level: 9 },
    { name: 'Artificer', level: 3 },
    { name: 'Ranger', level: 3 },
  ]
  const epic = { characterId: 'tr4', online: true, areaId: '1879248486', level: 36, updatedAt: null }
  const flaky = { characterId: 'tr4', online: true, areaId, level: 15, updatedAt: null, classes }

  const t0 = new Date('2026-01-01T00:00:00Z')
  const t1 = new Date('2026-01-01T00:01:00Z')
  const t2 = new Date('2026-01-01T00:02:00Z')

  const before = applyObservations(emptyState(), [epic], t0, catalog, options)
  const after = applyObservations(before.state, [flaky], t1, catalog, options)
  assert.equal(after.reincarnations.length, 0)
  assert.ok(after.state.characters.tr4.pendingTrAt, 'the candidate should stay pending')

  // Even a second level-15 sample cannot confirm it: the run is not heroic.
  const stillFlaky = applyObservations(after.state, [flaky], t2, catalog, options)
  assert.equal(stillFlaky.reincarnations.length, 0)
})

test('a stale level 15 candidate does not confirm a later epic TR to 20', () => {
  // The candidate survives, but the previous level must be in the iconic window.
  const heroic = singleQuestArea((quest) => quest.heroicCr !== null && quest.heroicCr >= 6 && quest.heroicCr <= 17)
  assert.ok(heroic, 'no mid-heroic quest area in the catalog')
  const [areaId] = heroic
  const classes = [
    { name: 'Fighter', level: 12 },
    { name: 'Rogue', level: 8 },
  ]

  const epic = { characterId: 'tr8', online: true, areaId: '1879248486', level: 36, updatedAt: null }
  const stale15 = { characterId: 'tr8', online: true, areaId: '1879248486', level: 15, updatedAt: null, classes }
  const backTo36 = { characterId: 'tr8', online: true, areaId: '1879248486', level: 36, updatedAt: null }
  const epic20 = { characterId: 'tr8', online: true, areaId, level: 20, updatedAt: null, classes }

  const t0 = new Date('2026-01-01T00:00:00Z')
  const t1 = new Date('2026-01-01T00:01:00Z')
  const t2 = new Date('2026-01-01T00:02:00Z')
  const t3 = new Date('2026-01-01T00:03:00Z')

  const before = applyObservations(emptyState(), [epic], t0, catalog, options)
  const dropped = applyObservations(before.state, [stale15], t1, catalog, options)
  const older = applyObservations(dropped.state, [backTo36], t2, catalog, options)
  const after = applyObservations(older.state, [epic20], t3, catalog, options)
  assert.equal(after.reincarnations.length, 0)
  assert.equal(after.state.characters.tr8.pendingTrAt, t1.toISOString())
})

test('an iconic candidate survives a day offline and confirms on the next run', () => {
  const classes = [
    { name: 'Barbarian', level: 9 },
    { name: 'Artificer', level: 3 },
    { name: 'Ranger', level: 3 },
  ]
  const heroic = singleQuestArea((quest) => quest.heroicCr !== null && quest.heroicCr >= 6 && quest.heroicCr <= 17)
  assert.ok(heroic, 'no mid-heroic quest area in the catalog')
  const [areaId] = heroic

  const epic = { characterId: 'tr7', online: true, areaId: '1879248486', level: 36, updatedAt: null }
  const offlineAt15 = { characterId: 'tr7', online: false, areaId: null, level: 15, updatedAt: null, classes }
  const inside = { characterId: 'tr7', online: true, areaId, level: 15, updatedAt: null, classes }

  const t0 = new Date('2026-01-01T00:00:00Z')
  const t1 = new Date('2026-01-01T00:01:00Z')
  const nextDay = new Date(t1.getTime() + 25 * 60 * 60 * 1000)

  const before = applyObservations(emptyState(), [epic], t0, catalog, options)
  const dropped = applyObservations(before.state, [offlineAt15], t1, catalog, options)
  assert.equal(dropped.reincarnations.length, 0)
  assert.equal(dropped.state.characters.tr7.pendingTrKind, 'iconic')

  const after = applyObservations(dropped.state, [inside], nextDay, catalog, options)
  assert.equal(after.reincarnations.length, 1)
  assert.equal(after.reincarnations[0].at.toISOString(), t1.toISOString())
})

test('a pending candidate written before pendingTrKind existed stays low-level', () => {
  // Rollback/old-state case: a pending with no kind must never confirm as iconic.
  const classes = [
    { name: 'Barbarian', level: 9 },
    { name: 'Artificer', level: 3 },
    { name: 'Ranger', level: 3 },
  ]
  const heroic = singleQuestArea((quest) => quest.heroicCr !== null && quest.heroicCr >= 6 && quest.heroicCr <= 17)
  assert.ok(heroic, 'no mid-heroic quest area in the catalog')
  const [areaId] = heroic

  const t0 = new Date('2026-01-01T00:00:00Z')
  const t1 = new Date('2026-01-01T00:01:00Z')
  const state = emptyState()
  state.characters.tr6 = {
    areaId: '1879248486',
    since: t0.toISOString(),
    samples: 3,
    questId: null,
    level: 15,
    lastInsideAt: null,
    pendingTrAt: t0.toISOString(),
    players: [],
  }
  const inside = { characterId: 'tr6', online: true, areaId, level: 15, updatedAt: null, classes }

  const after = applyObservations(state, [inside], t1, catalog, options)
  assert.equal(after.reincarnations.length, 0)
  assert.equal(after.state.characters.tr6.pendingTrAt, t0.toISOString())
})

test('leaving the game also closes the visit', () => {
  const inside = { characterId: 'c2', online: true, areaId: '1879132475', level: 32, updatedAt: null }
  const offline = { characterId: 'c2', online: false, areaId: null, level: 32, updatedAt: null }

  const t0 = new Date('2026-01-01T00:00:00Z')
  const t1 = new Date('2026-01-01T00:01:00Z')
  const t2 = new Date('2026-01-01T00:02:00Z')

  const first = applyObservations(emptyState(), [inside], t0, catalog, options)
  const second = applyObservations(first.state, [inside], t1, catalog, options)
  const third = applyObservations(second.state, [offline], t2, catalog, options)

  assert.equal(third.completions.length, 1)
  assert.equal(catalog.questById.get(third.completions[0].questId)?.name, 'Legendary Master Artificer')
  assert.equal(third.completions[0].band, 'legendary')
})
