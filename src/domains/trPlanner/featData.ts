import { ABILITY_LABELS, CLASS_MAP, RACE_MAP, SKILL_MAP } from './ddoData'
import {
  DDO_EPIC_DESTINY_FEATS,
  DDO_EPIC_FEATS,
  DDO_LEGENDARY_FEATS,
} from './epicFeatData'
import type { AbilityId, DdoFeatDef, FeatPoolId, RaceId, RequiredFeatEntry, SkillId } from './types'

export { DDO_EPIC_DESTINY_FEATS, DDO_EPIC_FEATS, DDO_LEGENDARY_FEATS }

const ALL_CASTER_POOLS: FeatPoolId[] = ['wizard', 'artificer', 'alchemist', 'arcane_trickster']
const FTR_MNK: FeatPoolId[] = ['fighter', 'monk']
const FTR_ARTI: FeatPoolId[] = ['fighter', 'artificer']
const FTR_MNK_ARTI: FeatPoolId[] = ['fighter', 'monk', 'artificer']

const ANTI_THF = ['Two Weapon Fighting', 'Single Weapon Fighting']
const ANTI_TWF = ['Two Handed Fighting', 'Single Weapon Fighting']
const ANTI_SWF = ['Two Handed Fighting', 'Two Weapon Fighting']
const SPELL_PREREQ = ['Ability to cast spells']

export const DDO_HEROIC_FEATS: DdoFeatDef[] = [
  // ── Melee ──
  {
    id: 'power_attack',
    name: 'Power Attack',
    category: 'Melee',
    effect: 'Offensive Stance: -5 to-hit for +5 melee damage (+10 with two-handed weapons).',
    minAbilities: { str: 13 },
    bonusPools: FTR_MNK,
    wikiSlug: 'Power_Attack',
  },
  {
    id: 'cleave',
    name: 'Cleave',
    category: 'Melee',
    effect: 'Active melee AoE attack dealing +1[W] damage to enemies in front of you (5s cooldown).',
    prereqFeats: ['power_attack'],
    bonusPools: ['fighter'],
    wikiSlug: 'Cleave',
  },
  {
    id: 'great_cleave',
    name: 'Great Cleave',
    category: 'Melee',
    effect: 'Active melee AoE attack dealing +2[W] damage in a wider arc (5s cooldown).',
    minBab: 4,
    prereqFeats: ['cleave'],
    bonusPools: ['fighter'],
    wikiSlug: 'Great_Cleave',
  },
  {
    id: 'precision',
    name: 'Precision',
    category: 'Melee',
    effect: 'Offensive Stance: +5% to-hit and bypasses 25% of target Fortification.',
    minBab: 1,
    minAbilities: { dex: 13 },
    bonusPools: FTR_MNK,
    wikiSlug: 'Precision',
  },
  {
    id: 'combat_expertise',
    name: 'Combat Expertise',
    category: 'Melee',
    effect: 'Defensive Stance: +10% Armor Class; doubles spell point cost while active.',
    minAbilities: { int: 13 },
    bonusPools: FTR_MNK_ARTI,
    wikiSlug: 'Combat_Expertise',
  },
  {
    id: 'dodge',
    name: 'Dodge',
    category: 'Melee',
    effect: '+3% Dodge chance.',
    minAbilities: { dex: 13 },
    bonusPools: FTR_MNK,
    wikiSlug: 'Dodge',
  },
  {
    id: 'mobility',
    name: 'Mobility',
    category: 'Melee',
    effect: '+2% Dodge chance, +2% Max Dodge, and +2 Armor Class while tumbling.',
    prereqFeats: ['dodge'],
    bonusPools: FTR_MNK,
    wikiSlug: 'Mobility',
  },
  {
    id: 'spring_attack',
    name: 'Spring Attack',
    category: 'Melee',
    effect: 'Active leap forward with a +2[W] melee strike; +2% Dodge and removes movement attack penalty.',
    minBab: 4,
    minAbilities: { dex: 13 },
    prereqFeats: ['dodge', 'mobility'],
    bonusPools: FTR_MNK,
    wikiSlug: 'Spring_Attack',
  },
  {
    id: 'whirlwind_attack',
    name: 'Whirlwind Attack',
    category: 'Melee',
    effect: 'Active 360° melee attack dealing +3[W] damage to all nearby enemies (5s cooldown).',
    minBab: 4,
    prereqFeats: ['dodge', 'mobility'],
    bonusPools: ['fighter'],
    wikiSlug: 'Whirlwind_Attack',
  },

  // Two Handed Fighting line
  {
    id: 'thf',
    name: 'Two Handed Fighting',
    category: 'Melee',
    effect: 'Grants 60% Strikethrough chance and 2x ability modifier to damage with two-handed weapons (+2 Melee Power).',
    minAbilities: { str: 15 },
    antiPrereqs: ANTI_THF,
    bonusPools: FTR_MNK_ARTI,
    mutuallyExclusiveGroup: 'combat_style',
    wikiSlug: 'Two_Handed_Fighting',
  },
  {
    id: 'ithf',
    name: 'Improved Two Handed Fighting',
    category: 'Melee',
    effect: '+40% Strikethrough chance (100% total) and 2.5x ability modifier to two-handed damage (+2 Melee Power).',
    minBab: 6,
    minAbilities: { str: 17 },
    prereqFeats: ['thf'],
    antiPrereqs: ANTI_THF,
    bonusPools: ['fighter'],
    wikiSlug: 'Improved_Two_Handed_Fighting',
  },
  {
    id: 'gthf',
    name: 'Greater Two Handed Fighting',
    category: 'Melee',
    effect: '+40% Strikethrough chance (140% total) and 3x ability modifier to two-handed damage (+2 Melee Power).',
    minBab: 11,
    minAbilities: { str: 17 },
    prereqFeats: ['ithf'],
    antiPrereqs: ANTI_THF,
    bonusPools: ['fighter'],
    wikiSlug: 'Greater_Two_Handed_Fighting',
  },

  // Two Weapon Fighting line
  {
    id: 'twf',
    name: 'Two Weapon Fighting',
    category: 'Melee',
    effect: 'Increases off-hand attack chance from 20% to 40% and reduces dual-wielding to-hit penalties (+2 Melee Power).',
    minAbilities: { dex: 15 },
    antiPrereqs: ANTI_TWF,
    bonusPools: FTR_MNK,
    mutuallyExclusiveGroup: 'combat_style',
    wikiSlug: 'Two_Weapon_Fighting',
  },
  {
    id: 'itwf',
    name: 'Improved Two Weapon Fighting',
    category: 'Melee',
    effect: 'Increases off-hand attack chance to 60% (+2 Melee Power).',
    minBab: 6,
    minAbilities: { dex: 17 },
    prereqFeats: ['twf'],
    antiPrereqs: ANTI_TWF,
    bonusPools: ['fighter'],
    wikiSlug: 'Improved_Two_Weapon_Fighting',
  },
  {
    id: 'gtwf',
    name: 'Greater Two Weapon Fighting',
    category: 'Melee',
    effect: 'Increases off-hand attack chance to 80% (+2 Melee Power).',
    minBab: 11,
    minAbilities: { dex: 17 },
    prereqFeats: ['itwf'],
    antiPrereqs: ANTI_TWF,
    bonusPools: ['fighter'],
    wikiSlug: 'Greater_Two_Weapon_Fighting',
  },
  {
    id: 'otwf',
    name: 'Oversized Two Weapon Fighting',
    category: 'Melee',
    effect: 'Treats one-handed off-hand weapons as light weapons, reducing dual-wielding to-hit penalty by 2.',
    minAbilities: { str: 12 },
    prereqFeats: ['twf'],
    antiPrereqs: ANTI_TWF,
    bonusPools: ['fighter'],
    wikiSlug: 'Oversized_Two_Weapon_Fighting',
  },

  // Single Weapon Fighting line
  {
    id: 'swf',
    name: 'Single Weapon Fighting',
    category: 'Melee',
    effect: '+10% Combat Style melee attack speed and 1.5x ability modifier to damage with a single one-handed weapon (empty off-hand or Orb/Runearm).',
    minSkills: { balance: 2 },
    antiPrereqs: ANTI_SWF,
    bonusPools: FTR_MNK_ARTI,
    mutuallyExclusiveGroup: 'combat_style',
    wikiSlug: 'Single_Weapon_Fighting',
  },
  {
    id: 'iswf',
    name: 'Improved Single Weapon Fighting',
    category: 'Melee',
    effect: '+20% Combat Style melee attack speed (total) and +2 Melee Power while Single Weapon Fighting.',
    minBab: 6,
    minSkills: { balance: 4 },
    prereqFeats: ['swf'],
    antiPrereqs: ANTI_SWF,
    bonusPools: ['fighter'],
    wikiSlug: 'Improved_Single_Weapon_Fighting',
  },
  {
    id: 'gswf',
    name: 'Greater Single Weapon Fighting',
    category: 'Melee',
    effect: '+30% Combat Style melee attack speed (total) and +2 Melee Power while Single Weapon Fighting.',
    minBab: 11,
    minSkills: { balance: 7 },
    prereqFeats: ['iswf'],
    antiPrereqs: ANTI_SWF,
    bonusPools: ['fighter'],
    wikiSlug: 'Greater_Single_Weapon_Fighting',
  },
  {
    id: 'offhand_versatility',
    name: 'Offhand Versatility',
    category: 'Melee',
    effect: 'While Single Weapon Fighting: empty off-hand grants +0.25x stat-to-damage; Orb grants Spell Crit on weapon crit; Runearm grants +10% Doublestrike.',
    minBab: 8,
    prereqFeats: ['swf'],
    antiPrereqs: ANTI_SWF,
    bonusPools: ['fighter'],
    wikiSlug: 'Offhand_Versatility',
  },

  // Shield Mastery & Shield Feats
  {
    id: 'shield_mastery',
    name: 'Shield Mastery',
    category: 'Melee',
    effect: 'With a shield equipped: +3% Doublestrike, +3/5/10 PRR (Buckler/Small-Large/Tower), and +3 Melee Power.',
    bonusPools: ['fighter'],
    wikiSlug: 'Shield_Mastery',
  },
  {
    id: 'ism',
    name: 'Improved Shield Mastery',
    category: 'Melee',
    effect: 'Upgrades Shield Mastery to +8% Doublestrike, +5/10/15 PRR, and +3 Melee Power.',
    minBab: 8,
    prereqFeats: ['shield_mastery'],
    bonusPools: ['fighter'],
    wikiSlug: 'Improved_Shield_Mastery',
  },
  {
    id: 'gsm',
    name: 'Greater Shield Mastery',
    category: 'Melee',
    effect: 'Upgrades Shield Mastery to +13% Doublestrike, +8/15/20 PRR, and +3 Melee Power.',
    minBab: 13,
    prereqFeats: ['ism'],
    bonusPools: ['fighter'],
    wikiSlug: 'Greater_Shield_Mastery',
  },
  {
    id: 'shield_bash',
    name: 'Improved Shield Bash',
    category: 'Melee',
    effect: 'Retain shield AC while bashing and gain a 20% secondary shield bash proc chance on melee hits.',
    bonusPools: ['fighter'],
    wikiSlug: 'Improved_Shield_Bash',
  },
  {
    id: 'shield_deflection',
    name: 'Shield Deflection',
    category: 'Defense',
    effect: 'While actively blocking with a shield, gain +20%/25%/30%/40% competence bonus to absorb Acid, Cold, Electric, and Fire damage.',
    minBab: 8,
    bonusPools: ['fighter'],
    wikiSlug: 'Shield_Deflection',
  },
  {
    id: 'shield_proficiency',
    name: 'Shield Proficiency (General)',
    category: 'Defense',
    effect: 'Grants proficiency with Bucklers, Small Shields, and Large Shields (removes attack/skill penalties).',
    bonusPools: ['fighter'],
    wikiSlug: 'Shield_Proficiency_(General)',
  },

  // Natural Fighting, Tactical & Weapon Specialty
  {
    id: 'natural_fighting',
    name: 'Natural Fighting',
    category: 'Melee',
    effect: 'In Druid animal form: +6% Doublestrike and +10% Strikethrough (Bear) or +6% Doublestrike & +2 Melee Power (Wolf) per stack (up to 3x).',
    minClassLevels: [{ classId: 'druid', level: 2 }, { classId: 'blightcaster', level: 2 }],
    repeatable: true,
    maxRepeats: 3,
    wikiSlug: 'Natural_Fighting',
  },
  {
    id: 'knights_training',
    name: "Knight's Training",
    category: 'Melee',
    effect: 'Upgrades critical profile of Longswords, Battleaxes, Warhammers, Morningstars, and Heavy Maces to 19–20/x3.',
    minBab: 4,
    bonusPools: ['fighter'],
    wikiSlug: "Knight's_Training",
  },
  {
    id: 'swords_to_plowshares',
    name: 'Swords to Plowshares',
    category: 'Melee',
    effect: '+1 competence bonus to critical threat range with Sickles, Kamas, Handwraps, Quarterstaves, and Clubs.',
    minBab: 4,
    bonusPools: FTR_MNK,
    wikiSlug: 'Swords_to_Plowshares',
  },
  {
    id: 'stunning_blow',
    name: 'Stunning Blow',
    category: 'Melee',
    effect: 'Active melee attack that stuns the target for 6 seconds (Fortitude DC 10 + STR mod + stun bonuses; 15s cooldown).',
    bonusPools: ['fighter'],
    wikiSlug: 'Stunning_Blow',
  },
  {
    id: 'stunning_fist',
    name: 'Stunning Fist',
    category: 'Melee',
    effect: 'Active unarmed strike that stuns the target for 6 seconds (Fortitude DC 10 + half char lv + WIS mod + stun bonuses; 6s cooldown).',
    minClassLevels: [{ classId: 'monk', level: 1 }, { classId: 'dragon_disciple', level: 1 }],
    bonusPools: ['monk'],
    wikiSlug: 'Stunning_Fist',
  },
  {
    id: 'improved_trip',
    name: 'Improved Trip',
    category: 'Melee',
    effect: 'Active melee trip with +4 DC over standard Trip, knocking enemies prone (Balance DC 14 + STR mod + trip bonuses; 10s cooldown).',
    prereqFeats: ['combat_expertise'],
    bonusPools: FTR_MNK,
    wikiSlug: 'Improved_Trip',
  },
  {
    id: 'improved_sunder',
    name: 'Improved Sunder',
    category: 'Melee',
    effect: 'Active melee strike reducing target AC by 5 and Fortification by 10% (stacks up to 5x) and Fortitude saves by 3.',
    prereqFeats: ['power_attack'],
    bonusPools: FTR_MNK,
    wikiSlug: 'Improved_Sunder',
  },
  {
    id: 'hamstring',
    name: 'Hamstring',
    category: 'Melee',
    effect: 'Active melee strike that slows the target movement speed by 50% for 12 seconds.',
    bonusPools: ['fighter'],
    wikiSlug: 'Hamstring',
  },
  {
    id: 'improved_feint',
    name: 'Improved Feint',
    category: 'Melee',
    effect: 'Active Bluff-based melee AoE that makes nearby enemies vulnerable to Sneak Attack for 6 seconds.',
    bonusPools: ['fighter'],
    wikiSlug: 'Improved_Feint',
  },
  {
    id: 'sap',
    name: 'Sap',
    category: 'Melee',
    effect: 'Active melee strike that mesmerizes a humanoid/living target for 18 seconds (breaks on damage).',
    bonusPools: ['fighter'],
    wikiSlug: 'Sap',
  },
  {
    id: 'slicing_blow',
    name: 'Slicing Blow',
    category: 'Melee',
    effect: 'Active melee strike inflicting a stacking Bleed DoT on the target.',
    bonusPools: ['fighter'],
    wikiSlug: 'Slicing_Blow',
  },
  {
    id: 'weapon_finesse',
    name: 'Weapon Finesse',
    category: 'Melee',
    effect: 'Allows using Dexterity instead of Strength for melee to-hit rolls with light weapons, rapiers, and unarmed strikes.',
    minBab: 1,
    minAbilities: { dex: 13 },
    bonusPools: FTR_MNK,
    wikiSlug: 'Weapon_Finesse',
  },
  {
    id: 'power_critical',
    name: 'Power Critical',
    category: 'Melee',
    effect: '+2 bonus to confirm critical hits and +2 bonus to critical hit damage (before multipliers).',
    minBab: 4,
    bonusPools: ['fighter'],
    wikiSlug: 'Power_Critical',
  },
  {
    id: 'whirling_steel_strike',
    name: 'Whirling Steel Strike',
    category: 'Melee',
    effect: 'Treats Longswords as centering Monk weapons (requires Longsword proficiency).',
    minClassLevels: [{ classId: 'monk', level: 1 }, { classId: 'dragon_disciple', level: 1 }, { classId: 'sacred_fist', level: 1 }],
    prereqFeats: ['wf_slashing'],
    otherPrereqs: ['Proficiency with Longswords'],
    bonusPools: ['monk'],
    wikiSlug: 'Whirling_Steel_Strike',
  },

  // Weapon Focus, Specialization & Improved Critical
  { id: 'wf_slashing', name: 'Weapon Focus: Slashing', category: 'Melee', effect: '+1 to-hit with Slashing weapons and +2 Melee Power.', minBab: 1, bonusPools: FTR_ARTI, wikiSlug: 'Weapon_Focus' },
  { id: 'wf_piercing', name: 'Weapon Focus: Piercing', category: 'Melee', effect: '+1 to-hit with Piercing weapons and +2 Melee Power.', minBab: 1, bonusPools: ['fighter'], wikiSlug: 'Weapon_Focus' },
  { id: 'wf_bludgeoning', name: 'Weapon Focus: Bludgeoning', category: 'Melee', effect: '+1 to-hit with Bludgeoning weapons and +2 Melee Power.', minBab: 1, bonusPools: FTR_ARTI, wikiSlug: 'Weapon_Focus' },
  { id: 'wf_ranged', name: 'Weapon Focus: Ranged', category: 'Ranged', effect: '+1 to-hit with Ranged weapons and +2 Ranged Power.', minBab: 1, bonusPools: FTR_ARTI, wikiSlug: 'Weapon_Focus' },
  { id: 'wf_thrown', name: 'Weapon Focus: Thrown', category: 'Ranged', effect: '+1 to-hit with Thrown weapons and +2 Ranged Power.', minBab: 1, bonusPools: ['fighter'], wikiSlug: 'Weapon_Focus' },
  { id: 'ws_slashing', name: 'Weapon Specialization: Slashing', category: 'Melee', effect: '+2 damage with Slashing weapons and +2 Melee Power.', minClassLevels: [{ classId: 'fighter', level: 4 }, { classId: 'dragon_lord', level: 4 }], prereqFeats: ['wf_slashing'], bonusPools: ['fighter'], wikiSlug: 'Weapon_Specialization' },
  { id: 'ws_piercing', name: 'Weapon Specialization: Piercing', category: 'Melee', effect: '+2 damage with Piercing weapons and +2 Melee Power.', minClassLevels: [{ classId: 'fighter', level: 4 }, { classId: 'dragon_lord', level: 4 }], prereqFeats: ['wf_piercing'], bonusPools: ['fighter'], wikiSlug: 'Weapon_Specialization' },
  { id: 'ws_bludgeoning', name: 'Weapon Specialization: Bludgeoning', category: 'Melee', effect: '+2 damage with Bludgeoning weapons and +2 Melee Power.', minClassLevels: [{ classId: 'fighter', level: 4 }, { classId: 'dragon_lord', level: 4 }], prereqFeats: ['wf_bludgeoning'], bonusPools: ['fighter'], wikiSlug: 'Weapon_Specialization' },
  { id: 'ws_ranged', name: 'Weapon Specialization: Ranged', category: 'Ranged', effect: '+2 damage with Ranged weapons and +2 Ranged Power.', minClassLevels: [{ classId: 'fighter', level: 4 }, { classId: 'dragon_lord', level: 4 }], prereqFeats: ['wf_ranged'], bonusPools: ['fighter'], wikiSlug: 'Weapon_Specialization' },
  { id: 'gwf_slashing', name: 'Greater Weapon Focus: Slashing', category: 'Melee', effect: '+1 additional to-hit with Slashing weapons and +2 Melee Power.', minClassLevels: [{ classId: 'fighter', level: 8 }, { classId: 'dragon_lord', level: 8 }], prereqFeats: ['wf_slashing'], bonusPools: ['fighter'], wikiSlug: 'Greater_Weapon_Focus' },
  { id: 'gws_slashing', name: 'Greater Weapon Specialization: Slashing', category: 'Melee', effect: '+2 additional damage with Slashing weapons and +2 Melee Power.', minClassLevels: [{ classId: 'fighter', level: 12 }, { classId: 'dragon_lord', level: 12 }], prereqFeats: ['ws_slashing', 'gwf_slashing'], bonusPools: ['fighter'], wikiSlug: 'Greater_Weapon_Specialization' },
  { id: 'ic_slashing', name: 'Improved Critical: Slashing', category: 'Melee', effect: 'Increases critical threat range of Slashing weapons (+1 to +3 depending on weapon type).', minBab: 8, bonusPools: FTR_ARTI, wikiSlug: 'Improved_Critical' },
  { id: 'ic_piercing', name: 'Improved Critical: Piercing', category: 'Melee', effect: 'Increases critical threat range of Piercing weapons (+1 to +3 depending on weapon type).', minBab: 8, bonusPools: FTR_ARTI, wikiSlug: 'Improved_Critical' },
  { id: 'ic_bludgeoning', name: 'Improved Critical: Bludgeoning', category: 'Melee', effect: 'Increases critical threat range of Bludgeoning weapons (+1 to +2 depending on weapon type).', minBab: 8, bonusPools: FTR_ARTI, wikiSlug: 'Improved_Critical' },
  { id: 'ic_ranged', name: 'Improved Critical: Ranged', category: 'Ranged', effect: 'Increases critical threat range of Bows and Crossbows (+1 to +2 depending on weapon type).', minBab: 8, bonusPools: FTR_ARTI, wikiSlug: 'Improved_Critical' },
  { id: 'ic_thrown', name: 'Improved Critical: Thrown', category: 'Ranged', effect: 'Increases critical threat range of Thrown weapons (+1 to +2 depending on weapon type).', minBab: 8, bonusPools: FTR_ARTI, wikiSlug: 'Improved_Critical' },
  { id: 'ewp_bastard_sword', name: 'Exotic Weapon: Bastard Sword', category: 'Melee', effect: 'Grants proficiency with Bastard Swords (allows Strikethrough with a shield/off-hand if you have THF).', minBab: 1, bonusPools: FTR_ARTI, wikiSlug: 'Proficiency:_Bastard_Sword' },
  { id: 'ewp_dwarven_axe', name: 'Exotic Weapon: Dwarven Waraxe', category: 'Melee', effect: 'Grants proficiency with Dwarven Waraxes (allows Strikethrough with a shield/off-hand if you have THF).', minBab: 1, bonusPools: FTR_ARTI, wikiSlug: 'Proficiency:_Dwarven_Waraxe' },
  { id: 'ewp_khopesh', name: 'Exotic Weapon: Khopesh', category: 'Melee', effect: 'Grants proficiency with Khopeshes (19–20/x3 one-handed slashing weapon).', minBab: 1, bonusPools: ['fighter'], wikiSlug: 'Proficiency:_Khopesh' },

  // ── Ranged ──
  { id: 'pbs', name: 'Point Blank Shot', category: 'Ranged', effect: '+1[W] weapon damage and +1 to-hit with ranged attacks against targets within 15 meters.', bonusPools: FTR_ARTI, wikiSlug: 'Point_Blank_Shot' },
  { id: 'rapid_shot', name: 'Rapid Shot', category: 'Ranged', effect: 'Increases ranged attack speed by ~20% with bows, crossbows, and thrown weapons.', minAbilities: { dex: 13 }, prereqFeats: ['pbs'], bonusPools: FTR_ARTI, wikiSlug: 'Rapid_Shot' },
  { id: 'precise_shot', name: 'Precise Shot', category: 'Ranged', effect: 'Your ranged attacks pass through allies and non-targeted enemies to hit your selected target.', prereqFeats: ['pbs'], bonusPools: FTR_ARTI, wikiSlug: 'Precise_Shot' },
  { id: 'ips', name: 'Improved Precise Shot', category: 'Ranged', effect: 'Stance: Ranged attacks pierce through and damage all enemies in a line (-20% ranged damage while active).', minBab: 11, minAbilities: { dex: 19 }, prereqFeats: ['pbs', 'precise_shot'], bonusPools: FTR_ARTI, wikiSlug: 'Improved_Precise_Shot' },
  { id: 'manyshot', name: 'Manyshot', category: 'Ranged', effect: 'Active Bow attack firing a volley of arrows with high Doubleshot (2 charges, 12s recharge).', minBab: 6, minAbilities: { dex: 17 }, prereqFeats: ['pbs', 'rapid_shot'], bonusPools: ['fighter'], wikiSlug: 'Manyshot' },
  { id: 'multitude_of_missiles', name: 'Multitude of Missiles', category: 'Ranged', effect: 'Active Thrown buff granting +100% Doubleshot and +Ranged Power based on DEX/INT for 20 seconds.', minBab: 6, prereqFeats: ['pbs'], bonusPools: ['fighter', 'alchemist'], wikiSlug: 'Multitude_of_Missiles' },
  { id: 'shot_on_the_run', name: 'Shot on the Run', category: 'Ranged', effect: '+3 Ranged Power and removes the -4 to-hit penalty while moving and shooting.', minBab: 4, prereqFeats: ['pbs', 'dodge', 'mobility'], bonusPools: FTR_ARTI, wikiSlug: 'Shot_on_the_Run' },
  { id: 'bow_strength', name: 'Bow Strength', category: 'Ranged', effect: 'Adds your Strength modifier to damage with Longbows and Shortbows (auto-granted at Ranger 1).', minBab: 4, prereqFeats: ['pbs', 'wf_ranged'], bonusPools: ['fighter'], wikiSlug: 'Bow_Strength' },
  { id: 'rapid_reload', name: 'Rapid Reload', category: 'Ranged', effect: 'Reduces crossbow reload time significantly (essential for Repeating and Great Crossbows).', bonusPools: ['fighter'], wikiSlug: 'Rapid_Reload' },
  { id: 'quick_draw', name: 'Quick Draw', category: 'Ranged', effect: 'Speeds up weapon switching and reduces thrown weapon / action boost animation delays.', minBab: 1, bonusPools: ['fighter'], wikiSlug: 'Quick_Draw' },
  { id: 'zen_archery', name: 'Zen Archery', category: 'Ranged', effect: 'Use Wisdom instead of Dexterity for bow to-hit rolls, and treats Longbows/Shortbows as centering Monk weapons.', minBab: 1, minAbilities: { wis: 13 }, bonusPools: FTR_MNK, wikiSlug: 'Zen_Archery' },
  { id: 'brutal_throw', name: 'Brutal Throw', category: 'Ranged', effect: 'Allows using Strength instead of Dexterity for to-hit rolls with thrown weapons.', minBab: 1, minAbilities: { str: 13 }, bonusPools: ['fighter'], wikiSlug: 'Brutal_Throw' },
  { id: 'shuriken_expertise', name: 'Shuriken Expertise', category: 'Ranged', effect: 'Grants a DEX% chance to throw an extra shuriken on every shuriken attack.', minAbilities: { dex: 13 }, bonusPools: ['monk'], wikiSlug: 'Shuriken_Expertise' },
  { id: 'ten_thousand_stars', name: 'Ten Thousand Stars', category: 'Ranged', effect: 'Active Ki buff adding your Wisdom modifier as Doubleshot and +Ranged Power with shurikens for 30s.', minClassLevels: [{ classId: 'monk', level: 6 }], minAbilities: { dex: 13 }, bonusPools: ['monk'], wikiSlug: 'Ten_Thousand_Stars' },

  // ── Spellcasting ──
  { id: 'quicken', name: 'Quicken Spell', category: 'Spellcasting', effect: 'Metamagic (+10 SP): Spells cast twice as fast and cannot be interrupted by Concentration checks.', otherPrereqs: SPELL_PREREQ, bonusPools: ALL_CASTER_POOLS, wikiSlug: 'Quicken_Spell' },
  { id: 'maximize', name: 'Maximize Spell', category: 'Spellcasting', effect: 'Metamagic (+25 SP): +150 Spell Power to affected damaging and healing spells.', otherPrereqs: SPELL_PREREQ, bonusPools: ALL_CASTER_POOLS, wikiSlug: 'Maximize_Spell' },
  { id: 'empower', name: 'Empower Spell', category: 'Spellcasting', effect: 'Metamagic (+15 SP): +75 Spell Power to affected damaging and healing spells.', otherPrereqs: SPELL_PREREQ, bonusPools: ALL_CASTER_POOLS, wikiSlug: 'Empower_Spell' },
  { id: 'empower_healing', name: 'Empower Healing Spell', category: 'Spellcasting', effect: 'Metamagic (+10 SP): +75 Positive Spell Power to healing spells (stacks with Empower & Maximize).', otherPrereqs: SPELL_PREREQ, bonusPools: ['artificer', 'alchemist'], wikiSlug: 'Empower_Healing_Spell' },
  { id: 'extend', name: 'Extend Spell', category: 'Spellcasting', effect: 'Metamagic (+10 SP): Doubles the duration of eligible buff and AoE spells.', otherPrereqs: SPELL_PREREQ, bonusPools: ALL_CASTER_POOLS, wikiSlug: 'Extend_Spell' },
  { id: 'heighten', name: 'Heighten Spell', category: 'Spellcasting', effect: 'Metamagic (+5 SP per level raised): Raises a spell DC to match your highest castable spell level.', otherPrereqs: SPELL_PREREQ, bonusPools: ALL_CASTER_POOLS, wikiSlug: 'Heighten_Spell' },
  { id: 'enlarge', name: 'Enlarge Spell', category: 'Spellcasting', effect: 'Metamagic (+10 SP): Doubles the casting range of eligible spells.', otherPrereqs: SPELL_PREREQ, bonusPools: ALL_CASTER_POOLS, wikiSlug: 'Enlarge_Spell' },
  { id: 'eschew_materials', name: 'Eschew Materials', category: 'Spellcasting', effect: 'Metamagic (+2 SP): Cast spells without consuming inexpensive material components.', otherPrereqs: SPELL_PREREQ, bonusPools: ALL_CASTER_POOLS, wikiSlug: 'Eschew_Materials' },
  { id: 'accelerate_spell', name: 'Accelerate Spell', category: 'Spellcasting', effect: 'Metamagic (+10 SP): Doubles the projectile speed of Alchemist potions/spells and eligible thrown spells.', minClassLevels: [{ classId: 'alchemist', level: 8 }, { classId: 'artificer', level: 8 }, { classId: 'dark_hunter', level: 9 }], bonusPools: ['alchemist', 'artificer'], wikiSlug: 'Accelerate_Spell' },
  { id: 'mental_toughness', name: 'Mental Toughness', category: 'Spellcasting', effect: '+10 Spell Points at Lv 1 plus +5 SP per character level, and +1% Spell Critical Chance.', otherPrereqs: SPELL_PREREQ, bonusPools: ['wizard'], wikiSlug: 'Mental_Toughness' },
  { id: 'imp_mental_toughness', name: 'Improved Mental Toughness', category: 'Spellcasting', effect: '+10 Spell Points at Lv 1 plus +5 SP per character level, and +1% Spell Critical Chance (stacks).', prereqFeats: ['mental_toughness'], otherPrereqs: ['Ability to cast Lv 3 spells'], bonusPools: ['wizard'], wikiSlug: 'Improved_Mental_Toughness' },
  { id: 'sf_evocation', name: 'Spell Focus: Evocation', category: 'Spellcasting', effect: '+1 DC to all Evocation spells.', otherPrereqs: SPELL_PREREQ, bonusPools: ['wizard', 'alchemist', 'arcane_trickster'], wikiSlug: 'Spell_Focus' },
  { id: 'gsf_evocation', name: 'Greater Spell Focus: Evocation', category: 'Spellcasting', effect: '+1 additional DC to all Evocation spells (+2 total).', prereqFeats: ['sf_evocation'], bonusPools: ['wizard', 'alchemist', 'arcane_trickster'], wikiSlug: 'Greater_Spell_Focus' },
  { id: 'sf_conjuration', name: 'Spell Focus: Conjuration', category: 'Spellcasting', effect: '+1 DC to all Conjuration spells.', otherPrereqs: SPELL_PREREQ, bonusPools: ['wizard', 'alchemist', 'arcane_trickster'], wikiSlug: 'Spell_Focus' },
  { id: 'gsf_conjuration', name: 'Greater Spell Focus: Conjuration', category: 'Spellcasting', effect: '+1 additional DC to all Conjuration spells (+2 total).', prereqFeats: ['sf_conjuration'], bonusPools: ['wizard', 'alchemist', 'arcane_trickster'], wikiSlug: 'Greater_Spell_Focus' },
  { id: 'sf_enchantment', name: 'Spell Focus: Enchantment', category: 'Spellcasting', effect: '+1 DC to all Enchantment spells.', otherPrereqs: SPELL_PREREQ, bonusPools: ['wizard', 'alchemist', 'arcane_trickster'], wikiSlug: 'Spell_Focus' },
  { id: 'gsf_enchantment', name: 'Greater Spell Focus: Enchantment', category: 'Spellcasting', effect: '+1 additional DC to all Enchantment spells (+2 total).', prereqFeats: ['sf_enchantment'], bonusPools: ['wizard', 'alchemist', 'arcane_trickster'], wikiSlug: 'Greater_Spell_Focus' },
  { id: 'sf_necromancy', name: 'Spell Focus: Necromancy', category: 'Spellcasting', effect: '+1 DC to all Necromancy spells.', otherPrereqs: SPELL_PREREQ, bonusPools: ['wizard', 'alchemist', 'arcane_trickster'], wikiSlug: 'Spell_Focus' },
  { id: 'gsf_necromancy', name: 'Greater Spell Focus: Necromancy', category: 'Spellcasting', effect: '+1 additional DC to all Necromancy spells (+2 total).', prereqFeats: ['sf_necromancy'], bonusPools: ['wizard', 'alchemist', 'arcane_trickster'], wikiSlug: 'Greater_Spell_Focus' },
  { id: 'sf_abjuration', name: 'Spell Focus: Abjuration', category: 'Spellcasting', effect: '+1 DC to all Abjuration spells.', otherPrereqs: SPELL_PREREQ, bonusPools: ['wizard', 'alchemist', 'arcane_trickster'], wikiSlug: 'Spell_Focus' },
  { id: 'gsf_abjuration', name: 'Greater Spell Focus: Abjuration', category: 'Spellcasting', effect: '+1 additional DC to all Abjuration spells (+2 total).', prereqFeats: ['sf_abjuration'], bonusPools: ['wizard', 'alchemist', 'arcane_trickster'], wikiSlug: 'Greater_Spell_Focus' },
  { id: 'sf_illusion', name: 'Spell Focus: Illusion', category: 'Spellcasting', effect: '+1 DC to all Illusion spells.', otherPrereqs: SPELL_PREREQ, bonusPools: ['wizard', 'alchemist', 'arcane_trickster'], wikiSlug: 'Spell_Focus' },
  { id: 'gsf_illusion', name: 'Greater Spell Focus: Illusion', category: 'Spellcasting', effect: '+1 additional DC to all Illusion spells (+2 total).', prereqFeats: ['sf_illusion'], bonusPools: ['wizard', 'alchemist', 'arcane_trickster'], wikiSlug: 'Greater_Spell_Focus' },
  { id: 'sf_transmutation', name: 'Spell Focus: Transmutation', category: 'Spellcasting', effect: '+1 DC to all Transmutation spells.', otherPrereqs: SPELL_PREREQ, bonusPools: ['wizard', 'alchemist', 'arcane_trickster'], wikiSlug: 'Spell_Focus' },
  { id: 'gsf_transmutation', name: 'Greater Spell Focus: Transmutation', category: 'Spellcasting', effect: '+1 additional DC to all Transmutation spells (+2 total).', prereqFeats: ['sf_transmutation'], bonusPools: ['wizard', 'alchemist', 'arcane_trickster'], wikiSlug: 'Greater_Spell_Focus' },
  { id: 'spell_pen', name: 'Spell Penetration', category: 'Spellcasting', effect: '+2 bonus to caster level checks to overcome enemy Spell Resistance.', otherPrereqs: SPELL_PREREQ, bonusPools: ['wizard', 'arcane_trickster'], wikiSlug: 'Spell_Penetration' },
  { id: 'g_spell_pen', name: 'Greater Spell Penetration', category: 'Spellcasting', effect: '+2 additional Spell Penetration (+4 total).', prereqFeats: ['spell_pen'], bonusPools: ['wizard', 'arcane_trickster'], wikiSlug: 'Greater_Spell_Penetration' },
  { id: 'augment_summoning', name: 'Augment Summoning', category: 'Spellcasting', effect: 'Summoned creatures, hirelings, and charmed pets gain +4 to all ability scores, increased HP, and Fortification.', bonusPools: ['wizard', 'artificer'], wikiSlug: 'Augment_Summoning' },
  { id: 'insightful_reflexes', name: 'Insightful Reflexes', category: 'Spellcasting', effect: 'Uses your Intelligence modifier instead of Dexterity for Reflex saving throws.', wikiSlug: 'Insightful_Reflexes' },
  { id: 'force_of_personality', name: 'Force of Personality', category: 'Spellcasting', effect: 'Uses your Charisma modifier instead of Wisdom for Will saving throws.', wikiSlug: 'Force_of_Personality' },
  { id: 'combat_casting', name: 'Combat Casting', category: 'Spellcasting', effect: '+4 bonus to Concentration checks while casting defensively.', otherPrereqs: SPELL_PREREQ, wikiSlug: 'Combat_Casting' },
  { id: 'mobile_spellcasting', name: 'Mobile Spellcasting', category: 'Spellcasting', effect: 'Move at full normal speed while casting spells instead of being slowed.', minAbilities: { dex: 13 }, prereqFeats: ['combat_casting'], wikiSlug: 'Mobile_Spellcasting' },

  // ── Dragonmarks (mutually exclusive, race-gated) ──
  { id: 'dm_warding', name: 'Least Dragonmark of Warding', category: 'Dragonmark', effect: '+2 Search & Disable Device; grants Arcane Lock SLA and unlocks Radiant Forcefield / Glyph of Warding in Dwarf tree.', allowedRaces: ['dwarf'], mutuallyExclusiveGroup: 'dragonmark', wikiSlug: 'Least_Dragonmark_of_Warding' },
  { id: 'dm_shadow', name: 'Least Dragonmark of Shadow', category: 'Dragonmark', effect: '+2 Hide & Move Silently; grants Invisibility SLA and unlocks Displacement / Shadow Walk in Elf tree.', allowedRaces: ['elf'], mutuallyExclusiveGroup: 'dragonmark', wikiSlug: 'Least_Dragonmark_of_Shadow' },
  { id: 'dm_scribing', name: 'Least Dragonmark of Scribing', category: 'Dragonmark', effect: '+2 Search & UMD; grants Detect Secret Doors SLA and unlocks Arcane Lock / Symbol of Persuasion in Gnome tree.', allowedRaces: ['gnome'], mutuallyExclusiveGroup: 'dragonmark', wikiSlug: 'Least_Dragonmark_of_Scribing' },
  { id: 'dm_storm', name: 'Least Dragonmark of Storm', category: 'Dragonmark', effect: '+2 Balance; grants Electric Loop SLA and unlocks Gust of Wind / Call Lightning Storm in Half-Elf tree.', allowedRaces: ['half_elf'], mutuallyExclusiveGroup: 'dragonmark', wikiSlug: 'Least_Dragonmark_of_Storm' },
  { id: 'dm_finding', name: 'Least Dragonmark of Finding', category: 'Dragonmark', effect: '+2 Search & Spot; grants Knock SLA and unlocks Locate Object / Treasure Finding in racial tree.', allowedRaces: ['half_orc', 'human'], mutuallyExclusiveGroup: 'dragonmark', wikiSlug: 'Least_Dragonmark_of_Finding' },
  { id: 'dm_healing', name: 'Least Dragonmark of Healing', category: 'Dragonmark', effect: '+2 Heal; grants Cure Light Wounds SLA and unlocks Cure Serious Wounds / Heal SLAs in Halfling tree.', allowedRaces: ['halfling'], mutuallyExclusiveGroup: 'dragonmark', wikiSlug: 'Least_Dragonmark_of_Healing' },
  { id: 'dm_making', name: 'Least Dragonmark of Making', category: 'Dragonmark', effect: '+2 Repair; grants Repair Light Damage SLA and unlocks Repair Serious / Reconstruct SLAs in Human tree.', allowedRaces: ['human'], bonusPools: ['artificer'], mutuallyExclusiveGroup: 'dragonmark', wikiSlug: 'Least_Dragonmark_of_Making' },
  { id: 'dm_passage', name: 'Least Dragonmark of Passage', category: 'Dragonmark', effect: '+2 Jump; grants Expeditious Retreat SLA and unlocks Dimension Door / Teleport SLAs in Human tree.', allowedRaces: ['human'], mutuallyExclusiveGroup: 'dragonmark', wikiSlug: 'Least_Dragonmark_of_Passage' },
  { id: 'dm_sentinel', name: 'Least Dragonmark of Sentinel', category: 'Dragonmark', effect: '+2 Intimidate; grants Shield of Faith SLA and unlocks Protection from Energy / Globe of Invulnerability in Human tree.', allowedRaces: ['human'], mutuallyExclusiveGroup: 'dragonmark', wikiSlug: 'Least_Dragonmark_of_Sentinel' },

  // ── Active Past Life Feats (Lv 3+) ──
  { id: 'pl_acolyte_divine', name: 'Past Life: Acolyte of Divine Secrets', category: 'Past Life', effect: '+2 Spellcraft and +10% Light/Alignment Spell Power; grants Eldritch Blast clickie.', minCharacterLevel: 3, otherPrereqs: ['1 Warlock Past Life'], wikiSlug: 'Past_Life:_Acolyte_of_Divine_Secrets' },
  { id: 'pl_arcane_initiate', name: 'Past Life: Arcane Initiate', category: 'Past Life', effect: '+1 to all Spell DCs and 10 charges of Magic Missile SLA (1d4+1 per 2 levels, up to 10 missiles).', minCharacterLevel: 3, otherPrereqs: ['1 Wizard Past Life'], wikiSlug: 'Past_Life:_Arcane_Initiate' },
  { id: 'pl_arcane_prodigy', name: 'Past Life: Arcane Prodigy', category: 'Past Life', effect: '+10 SP/level (scaled) and grants 10 charges of elemental bolt SLA (Fire/Cold/Electric/Acid).', minCharacterLevel: 3, otherPrereqs: ['1 Sorcerer Past Life'], wikiSlug: 'Past_Life:_Arcane_Prodigy' },
  { id: 'pl_bardic_dilettante', name: 'Past Life: Bardic Dilettante', category: 'Past Life', effect: '+1 to all Charisma-based skills, +1 Enchantment DC, and grants Inspire Courage clickie (3/rest).', minCharacterLevel: 3, otherPrereqs: ['1 Bard Past Life'], wikiSlug: 'Past_Life:_Bardic_Dilettante' },
  { id: 'pl_berserkers_fury', name: "Past Life: Berserker's Fury", category: 'Past Life', effect: '+2 Intimidate and grants a Barbarian Rage clickie (+4 STR/CON, +2 Will, -2 AC) 1/rest.', minCharacterLevel: 3, otherPrereqs: ['1 Barbarian Past Life'], wikiSlug: "Past_Life:_Berserker's_Fury" },
  { id: 'pl_delver_forbidden', name: 'Past Life: Delver of the Forbidden', category: 'Past Life', effect: '+2 Concentration & +10% Positive/Negative Spell Power; grants Inflict/Cure clickie.', minCharacterLevel: 3, otherPrereqs: ['1 Favored Soul / Cleric Past Life'], wikiSlug: 'Past_Life:_Delver_of_the_Forbidden' },
  { id: 'pl_disciple_fist', name: 'Past Life: Disciple of the Fist', category: 'Past Life', effect: '+2 Concentration and upgrades unarmed strike die step; grants Evasion-style / Monk active bonus.', minCharacterLevel: 3, otherPrereqs: ['1 Monk Past Life'], wikiSlug: 'Past_Life:_Disciple_of_the_Fist' },
  { id: 'pl_harbinger_nature', name: "Past Life: Harbinger of Nature's Wrath", category: 'Past Life', effect: '+2 Spot and grants Flame Blade SLA (2/rest) plus +2 to all ability scores for summoned allies.', minCharacterLevel: 3, otherPrereqs: ['1 Druid Past Life'], wikiSlug: "Past_Life:_Harbinger_of_Nature's_Wrath" },
  { id: 'pl_initiate_faith', name: 'Past Life: Initiate of the Faith', category: 'Past Life', effect: '+2 Heal and grants 5 charges of a scaling Divine Healing SLA (1d4+1 per 2 levels).', minCharacterLevel: 3, otherPrereqs: ['1 Cleric Past Life'], wikiSlug: 'Past_Life:_Initiate_of_the_Faith' },
  { id: 'pl_mixer_magics', name: 'Past Life: Mixer of Magics', category: 'Past Life', effect: '+2 Spellcraft & +1 Transmutation DC; grants Elemental Vial SLA.', minCharacterLevel: 3, otherPrereqs: ['1 Alchemist Past Life'], wikiSlug: 'Past_Life:_Mixer_of_Magics' },
  { id: 'pl_sneak_shadows', name: 'Past Life: Sneak of Shadows', category: 'Past Life', effect: '+1 to all skills and grants a 1-minute Sneak Attack buff (+10 to-hit, +1d6 + 1/2 lv sneak damage, 3/rest).', minCharacterLevel: 3, otherPrereqs: ['1 Rogue Past Life'], wikiSlug: 'Past_Life:_Sneak_of_Shadows' },
  { id: 'pl_soldier_faith', name: 'Past Life: Soldier of the Faith', category: 'Past Life', effect: '+2 Heal and grants Divine Favor clickie (+1 to-hit/damage per 3 levels, max +3, 3/rest).', minCharacterLevel: 3, otherPrereqs: ['1 Paladin Past Life'], wikiSlug: 'Past_Life:_Soldier_of_the_Faith' },
  { id: 'pl_student_artifice', name: 'Past Life: Student of Artifice', category: 'Past Life', effect: '+2 UMD and grants Enchant Weapons SLA (+1 enhancement bonus to equipped weapon, 3/rest).', minCharacterLevel: 3, otherPrereqs: ['1 Artificer Past Life'], wikiSlug: 'Past_Life:_Student_of_Artifice' },
  { id: 'pl_student_sword', name: 'Past Life: Student of the Sword', category: 'Past Life', effect: '+2 Intimidate and grants a +4 to-hit combat clickie for 1 minute (3/rest).', minCharacterLevel: 3, otherPrereqs: ['1 Fighter Past Life'], wikiSlug: 'Past_Life:_Student_of_the_Sword' },
  { id: 'pl_warrior_wild', name: 'Past Life: Warrior of the Wild', category: 'Past Life', effect: '+2 Spot and grants Barkskin SLA (+2 to +5 Natural Armor AC, 3/rest).', minCharacterLevel: 3, otherPrereqs: ['1 Ranger Past Life'], wikiSlug: 'Past_Life:_Warrior_of_the_Wild' },

  // ── Defense / Utility / Class ──
  { id: 'toughness', name: 'Toughness', category: 'Defense', effect: '+3 HP at Lv 1 plus +1 HP per character level (repeatable up to 3x).', bonusPools: ['fighter', 'monk', 'epic_destiny'], repeatable: true, maxRepeats: 3, wikiSlug: 'Toughness' },
  { id: 'diehard', name: 'Diehard', category: 'Defense', effect: 'Automatically stabilize when incapacitated below 0 HP instead of bleeding out.', bonusPools: ['monk'], wikiSlug: 'Diehard' },
  { id: 'deflect_arrows', name: 'Deflect Arrows', category: 'Defense', effect: 'Automatically deflects one incoming ranged missile every 6 seconds.', minClassLevels: [{ classId: 'monk', level: 1 }, { classId: 'dragon_disciple', level: 1 }], minAbilities: { dex: 13 }, bonusPools: ['monk'], wikiSlug: 'Deflect_Arrows' },
  { id: 'heavy_armor', name: 'Heavy Armor Proficiency', category: 'Defense', effect: 'Grants proficiency with Heavy Armor (removes attack/skill penalties and enables full PRR scaling).', otherPrereqs: ['Medium Armor Proficiency'], bonusPools: ['fighter'], wikiSlug: 'Heavy_Armor_Proficiency' },
  { id: 'medium_armor', name: 'Medium Armor Proficiency', category: 'Defense', effect: 'Grants proficiency with Medium Armor (removes attack/skill penalties).', otherPrereqs: ['Light Armor Proficiency'], bonusPools: ['fighter'], wikiSlug: 'Medium_Armor_Proficiency' },
  { id: 'tower_shield', name: 'Tower Shield Proficiency', category: 'Defense', effect: 'Grants proficiency with Tower Shields (high AC and PRR; -2 to-hit penalty still applies).', otherPrereqs: ['Shield Proficiency (General)'], bonusPools: ['fighter'], wikiSlug: 'Tower_Shield_Proficiency' },
  { id: 'resilience', name: 'Resilience', category: 'Defense', effect: 'Defensive Stance: +4 to all saving throws; doubles spell cooldowns while active.', minBab: 1, minAbilities: { con: 13 }, bonusPools: FTR_MNK, wikiSlug: 'Resilience' },
  { id: 'iron_will', name: 'Iron Will', category: 'Defense', effect: '+2 bonus to Will saving throws.', bonusPools: ['monk'], wikiSlug: 'Iron_Will' },
  { id: 'lightning_reflexes', name: 'Lightning Reflexes', category: 'Defense', effect: '+2 bonus to Reflex saving throws.', bonusPools: ['monk'], wikiSlug: 'Lightning_Reflexes' },
  { id: 'great_fortitude', name: 'Great Fortitude', category: 'Defense', effect: '+2 bonus to Fortitude saving throws.', bonusPools: ['monk'], wikiSlug: 'Great_Fortitude' },
  { id: 'luck_of_heroes', name: 'Luck of Heroes', category: 'Defense', effect: '+1 bonus to all saving throws and +1 Armor Class.', wikiSlug: 'Luck_of_Heroes' },
  { id: 'bullheaded', name: 'Bullheaded', category: 'Defense', effect: '+1 Will save and +2 Intimidate.', wikiSlug: 'Bullheaded' },
  { id: 'discipline', name: 'Discipline', category: 'Defense', effect: '+1 Will save and +2 Concentration.', bonusPools: ['monk'], wikiSlug: 'Discipline' },
  {
    id: 'construct_essence',
    name: 'Construct Essence',
    category: 'Class',
    effect: 'Become a half-construct: healed by Repair spells (50% base), +10% Fortification, but Positive healing reduced to 75%.',
    minClassLevels: [{ classId: 'artificer', level: 3 }],
    excludedRaces: ['warforged', 'bladeforged'],
    bonusPools: ['artificer'],
    wikiSlug: 'Construct_Essence',
  },
  {
    id: 'imp_construct_essence',
    name: 'Improved Construct Essence',
    category: 'Class',
    effect: 'Increases Repair healing to 100% and grants immunity to Sleep, Exhaustion, Fatigue, and Nausea (Positive healing stays 75%).',
    minClassLevels: [{ classId: 'artificer', level: 12 }],
    prereqFeats: ['construct_essence'],
    excludedRaces: ['warforged', 'bladeforged'],
    bonusPools: ['artificer'],
    wikiSlug: 'Improved_Construct_Essence',
  },
  {
    id: 'adamantine_body',
    name: 'Adamantine Body',
    category: 'Defense',
    effect: 'Warforged Heavy Armor plating: +8 Armor AC, DR 2/adamantine, Max Dex +1, 35% arcane spell failure.',
    allowedRaces: ['warforged', 'bladeforged'],
    antiPrereqs: ['Mithral Body'],
    mutuallyExclusiveGroup: 'warforged_body',
    bonusPools: ['artificer'],
    wikiSlug: 'Adamantine_Body',
  },
  {
    id: 'mithral_body',
    name: 'Mithral Body',
    category: 'Defense',
    effect: 'Warforged Light Armor plating: +5 Armor AC, Max Dex +5, 15% arcane spell failure (compatible with Evasion).',
    allowedRaces: ['warforged', 'bladeforged'],
    antiPrereqs: ['Adamantine Body'],
    mutuallyExclusiveGroup: 'warforged_body',
    bonusPools: ['artificer'],
    wikiSlug: 'Mithral_Body',
  },
  { id: 'extra_turning', name: 'Extra Turning', category: 'Class', effect: '+4 uses of Turn Undead per rest.', otherPrereqs: ['Turn Undead class feature'], wikiSlug: 'Extra_Turning' },
  { id: 'completionist', name: 'Completionist', category: 'Utility', effect: '+2 to all ability scores and +2 to all skills (auto-granted in modern DDO once all heroic past lives are earned).', minCharacterLevel: 3, otherPrereqs: ['1 Past Life in every Heroic class'], wikiSlug: 'Completionist' },
  { id: 'nimble_fingers', name: 'Nimble Fingers', category: 'Utility', effect: '+2 bonus to Disable Device and Open Lock.', wikiSlug: 'Nimble_Fingers' },
  { id: 'magical_training', name: 'Magical Training', category: 'Utility', effect: '+80 Spell Points, +5% Spell Critical Chance, and Echoes of Power (regenerates up to 12 SP).', wikiSlug: 'Magical_Training' },
  { id: 'sf_intimidate', name: 'Skill Focus: Intimidate', category: 'Utility', effect: '+3 bonus to Intimidate.', bonusPools: ['artificer'], wikiSlug: 'Skill_Focus' },
  { id: 'sf_umd', name: 'Skill Focus: UMD', category: 'Utility', effect: '+3 bonus to Use Magic Device.', bonusPools: ['artificer'], wikiSlug: 'Skill_Focus' },
  { id: 'sf_search', name: 'Skill Focus: Search', category: 'Utility', effect: '+3 bonus to Search.', bonusPools: ['artificer'], wikiSlug: 'Skill_Focus' },
  { id: 'sf_disable_device', name: 'Skill Focus: Disable Device', category: 'Utility', effect: '+3 bonus to Disable Device.', bonusPools: ['artificer'], wikiSlug: 'Skill_Focus' },
  { id: 'sf_concentration', name: 'Skill Focus: Concentration', category: 'Utility', effect: '+3 bonus to Concentration.', bonusPools: ['artificer'], wikiSlug: 'Skill_Focus' },
  { id: 'sf_perform', name: 'Skill Focus: Perform', category: 'Utility', effect: '+3 bonus to Perform.', bonusPools: ['artificer'], wikiSlug: 'Skill_Focus' },
  { id: 'sf_heal', name: 'Skill Focus: Heal', category: 'Utility', effect: '+3 bonus to Heal.', bonusPools: ['artificer'], wikiSlug: 'Skill_Focus' },
  { id: 'sf_balance', name: 'Skill Focus: Balance', category: 'Utility', effect: '+3 bonus to Balance.', bonusPools: ['artificer'], wikiSlug: 'Skill_Focus' },
]

export const DDO_ALL_FEATS: DdoFeatDef[] = [
  ...DDO_HEROIC_FEATS,
  ...DDO_EPIC_FEATS,
  ...DDO_EPIC_DESTINY_FEATS,
  ...DDO_LEGENDARY_FEATS,
]

export function getAllFeatsMap(customFeats: DdoFeatDef[] = []): Map<string, DdoFeatDef> {
  const map = new Map<string, DdoFeatDef>()
  for (const f of DDO_ALL_FEATS) map.set(f.id, f)
  for (const f of customFeats) map.set(f.id, f)
  return map
}

export function getFeatPrereqLines(
  def: DdoFeatDef,
  featMap: Map<string, DdoFeatDef>,
): string[] {
  const parts: string[] = []
  if (def.minBab) parts.push(`BAB +${def.minBab}`)
  if (def.minCharacterLevel) parts.push(`Character Lv ${def.minCharacterLevel}+`)
  if (def.allowedRaces && def.allowedRaces.length > 0) {
    parts.push(`Race: ${def.allowedRaces.map((r) => RACE_MAP[r].name).join(' / ')}`)
  }
  if (def.minAbilities) {
    for (const [ab, val] of Object.entries(def.minAbilities)) {
      if (val !== undefined) parts.push(`${ABILITY_LABELS[ab as AbilityId]} ${val}`)
    }
  }
  if (def.minSkills) {
    for (const [sid, val] of Object.entries(def.minSkills)) {
      if (val !== undefined) parts.push(`${SKILL_MAP[sid as SkillId].name} ${val}`)
    }
  }
  if (def.minClassLevels && def.minClassLevels.length > 0) {
    parts.push(
      def.minClassLevels
        .map((r) => `${CLASS_MAP[r.classId].name} ${r.level}`)
        .join(' or '),
    )
  }
  if (def.prereqFeats && def.prereqFeats.length > 0) {
    parts.push(`Feats: ${def.prereqFeats.map((id) => featMap.get(id)?.name ?? id).join(', ')}`)
  }
  if (def.prereqAnyFeats && def.prereqAnyFeats.length > 0) {
    const names = def.prereqAnyFeats.map((id) => featMap.get(id)?.name ?? id)
    const races = def.prereqOrRaces?.map((r) => RACE_MAP[r].name) ?? []
    parts.push(`One of: ${[...races, ...names].join(' or ')}`)
  }
  if (def.otherPrereqs && def.otherPrereqs.length > 0) {
    for (const item of def.otherPrereqs) parts.push(item)
  }
  return parts
}

export function getFeatAntiPrereqLines(def: DdoFeatDef): string[] {
  const lines: string[] = []
  if (def.excludedRaces && def.excludedRaces.length > 0) {
    lines.push(
      `Cannot be ${def.excludedRaces.map((r) => RACE_MAP[r].name).join(' or ')}`,
    )
  }
  if (def.mutuallyExclusiveGroup === 'dragonmark') {
    lines.push('Cannot have any other Dragonmark feat (max 1 per character)')
  }
  if (def.antiPrereqs && def.antiPrereqs.length > 0) {
    for (const item of def.antiPrereqs) {
      lines.push(`Cannot be combined with ${item}`)
    }
  }
  return lines
}

/**
 * Returns all transitive ancestor prerequisite feat IDs for `featId` in dependency order
 * (root prerequisite first, e.g. `gsm` -> `['shield_mastery', 'ism']`).
 */
export function getPrerequisiteChain(
  featId: string,
  featMap: Map<string, DdoFeatDef>,
): string[] {
  const ordered: string[] = []
  const visited = new Set<string>()
  const visiting = new Set<string>()

  const visit = (id: string) => {
    if (visited.has(id) || visiting.has(id)) return
    visiting.add(id)
    const def = featMap.get(id)
    if (def?.prereqFeats) {
      for (const prereq of def.prereqFeats) {
        visit(prereq)
        if (!visited.has(prereq)) {
          visited.add(prereq)
          ordered.push(prereq)
        }
      }
    }
    visiting.delete(id)
  }

  visit(featId)
  return ordered
}

export function getMissingPrerequisites(
  selectedFeatIds: string[],
  featMap: Map<string, DdoFeatDef>,
): string[] {
  const selected = new Set(selectedFeatIds)
  const missing = new Set<string>()

  const visit = (id: string, stack: Set<string>) => {
    if (stack.has(id)) return
    const def = featMap.get(id)
    if (!def?.prereqFeats) return
    stack.add(id)
    for (const prereq of def.prereqFeats) {
      if (!selected.has(prereq)) missing.add(prereq)
      visit(prereq, stack)
    }
    stack.delete(id)
  }

  for (const id of selectedFeatIds) {
    visit(id, new Set())
  }
  return Array.from(missing)
}

/**
 * Returns the row indices in `requiredFeats` that would transitively lose a satisfied
 * prerequisite (all-of or any-of) if the entry at `removeIndex` were deleted.
 */
export function getDependentFeatIndicesOnRemove(
  removeIndex: number,
  requiredFeats: RequiredFeatEntry[],
  autoGrantedIds: Set<string>,
  raceId: RaceId,
  featMap: Map<string, DdoFeatDef>,
): Set<number> {
  const brokenIndices = new Set<number>()
  const removedId = requiredFeats[removeIndex]?.featId
  if (!removedId) return brokenIndices

  // If another copy or auto-grant still provides this feat, removing this row breaks nothing.
  if (
    autoGrantedIds.has(removedId) ||
    requiredFeats.some((f, i) => i !== removeIndex && f.featId === removedId)
  ) {
    return brokenIndices
  }

  const lostFeatIds = new Set<string>([removedId])
  let changed = true
  while (changed) {
    changed = false
    const activeIds = new Set<string>(autoGrantedIds)
    for (let i = 0; i < requiredFeats.length; i++) {
      if (i === removeIndex || brokenIndices.has(i)) continue
      activeIds.add(requiredFeats[i].featId)
    }

    for (let i = 0; i < requiredFeats.length; i++) {
      if (i === removeIndex || brokenIndices.has(i)) continue
      const def = featMap.get(requiredFeats[i].featId)
      if (!def) continue

      const allOfBroken = Boolean(
        def.prereqFeats?.some((p) => !activeIds.has(p) && lostFeatIds.has(p)),
      )
      const anyOfBroken = Boolean(
        def.prereqAnyFeats &&
          def.prereqAnyFeats.length > 0 &&
          !def.prereqOrRaces?.includes(raceId) &&
          !def.prereqAnyFeats.some((p) => activeIds.has(p)) &&
          def.prereqAnyFeats.some((p) => lostFeatIds.has(p)),
      )

      if (allOfBroken || anyOfBroken) {
        brokenIndices.add(i)
        changed = true
        const stillProvided =
          autoGrantedIds.has(def.id) ||
          requiredFeats.some(
            (f, j) => j !== removeIndex && !brokenIndices.has(j) && f.featId === def.id,
          )
        if (!stillProvided) {
          lostFeatIds.add(def.id)
        }
      }
    }
  }

  return brokenIndices
}
