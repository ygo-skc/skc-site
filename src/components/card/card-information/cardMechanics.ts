// the suggestion engine's breakdown of a card's text (/api/v1/analysis/card/{id}/mechanics) - in beta, so every list is read defensively

export type MechanicsMode = { text: string; tags: string[] }

export type MechanicsEffect = {
	text: string
	tags: string[]
	// 'hard-opt' / 'soft-opt' / 'shared-1' / 'each-hopt'
	frequency?: string
	// what the effect stops (Ash Blossom: search, mill...)
	counters?: string[]
	// "activate 1 of these effects" options
	modes?: MechanicsMode[]
	choice?: string
}

export type CardMechanics = {
	id: string
	name: string
	type: string
	// Fusion / Synchro / Xyz / Link material line
	materials?: string
	summonConditions?: MechanicsMode[]
	effects?: MechanicsEffect[]
	// a Normal monster - flavour text, no effects
	flavor?: boolean
	// the engine's own notes on how it read the card - not shown
	flags?: string[]
	// card-wide, as the engine sums them up: the tags every effect brings, those including the "choose 1" options, what it stops and what
	// limits its summoning
	doesAll?: string[]
	doesAny?: string[]
	counters?: string[]
	gates?: string[]
}

const TAG_LABELS: Record<string, string> = {
	'quick-effect': 'Quick Effect',
	trigger: 'Trigger',
	'if-trigger': '“If” trigger',
	continuous: 'Continuous',
	'phase-locked': 'Set phase only',
	'hand-effect': 'From the hand',
	'gy-effect': 'From the GY',
	'gy-activation': 'Activates in the GY',
	lingering: 'Lasts the turn',
	'discard-for-cost': 'Discard as cost',
	'banish-for-cost': 'Banish as cost',
	'tribute-away': 'Tributes',
	'negate-effect': 'Negates effects',
	'negate-activation': 'Negates activations',
	'continuous-negation': 'Keeps effects negated',
	'activation-lock': 'Can’t be chained to',
	destroys: 'Destroys',
	banishes: 'Banishes',
	'mass-removal': 'Board wipe',
	spin: 'Shuffles into the Deck',
	'control-change': 'Takes control',
	'send-to-gy': 'Sends to the GY',
	targets: 'Targets',
	'special-summons': 'Special Summons',
	'ss-from-deck': 'Summons from the Deck',
	'ss-from-hand': 'Summons from the hand',
	'ss-from-gy': 'Summons from the GY',
	'ss-from-ed': 'Summons from the Extra Deck',
	'ss-from-banished': 'Summons from banishment',
	'ss-self': 'Summons itself',
	'token-generation': 'Makes Tokens',
	'token-stats': 'Token stats',
	'floats-on-destruction': 'Floats when destroyed',
	'self-return': 'Returns itself',
	search: 'Searches',
	draw: 'Draws',
	excavate: 'Excavates',
	recycle: 'Recycles',
	mill: 'Mills',
	burying: 'Bottom of the Deck',
	'ss-lock': 'Summon lock',
	'attack-restriction': 'Attack restriction',
	'multi-attack': 'Attacks again',
	'atk-modification': 'Changes ATK',
	'no-normal-summon': 'Can’t be Normal Summoned',
	'summoning-condition': 'Summoning condition',
}

// the tagger's frequencies (skc-ai effect-tagger), read beside one picked effect - shared-1: using one of the listed effects uses up
// the others that turn; each-hopt: each listed effect once a turn, the same rule as hard-opt worded once for the list
const FREQUENCY_LABELS: Record<string, string> = {
	'hard-opt': 'Hard once per turn',
	'soft-opt': 'Once per turn',
	'shared-1': 'Shared once per turn',
	'each-hopt': 'Hard once per turn',
}

export const EXTRA_DECK_TYPES = new Set(['Fusion', 'Synchro', 'Xyz', 'Link'])

// the engine's short forms, spelled out when a tag the site has no name for yet is read as words
const ABBREVIATIONS: Record<string, string> = {
	ss: 'Special Summons',
	gy: 'GY',
	ed: 'Extra Deck',
	atk: 'ATK',
	def: 'DEF',
	lp: 'LP',
	opt: 'once per turn',
	hopt: 'hard once per turn',
	alt: 'alternate',
}

// a tag the site has no name for yet reads as its slug in words ('banish-from-gy' -> 'Banish from GY'), so a new one from the engine
// never shows raw
export const tagLabel = (tag: string) => {
	if (TAG_LABELS[tag] !== undefined) return TAG_LABELS[tag]
	const words = tag
		.split(/[-_]/)
		.filter((word) => word.length !== 0)
		.map((word) => ABBREVIATIONS[word] ?? word)
		.join(' ')
	return words.charAt(0).toUpperCase() + words.slice(1)
}

export const frequencyLabel = (frequency: string) => FREQUENCY_LABELS[frequency] ?? tagLabel(frequency)

export const hasNoEffects = (mechanics: CardMechanics) => mechanics.flavor === true || (mechanics.effects ?? []).length === 0

// '"Dark Magician" + "Flame Swordsman"' -> each material, a lone quoted name without its quotes ('1 Level 6 or higher "HERO" monster' keeps
// them). splits only on a spaced +, so "2+ Effect Monsters" stays whole
export const splitMaterials = (materials: string) =>
	materials
		.split(/\s+\+\s+/)
		.map((material) => material.trim().replace(/^"([^"]+)"$/, '$1'))
		.filter((material) => material.length !== 0)

// "head ● one ● two" - the head, then the bulleted items
export const splitBullets = (text: string) => {
	const [head, ...items] = text.split(/\s*●\s*/)
	return { head, items }
}
