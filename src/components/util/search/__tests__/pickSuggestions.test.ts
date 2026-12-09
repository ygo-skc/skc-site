import { pickArchetypes, pickSuggestions, PICK_LIMIT } from '../pickSuggestions'
import { RecentSuggestions } from '../useRecentSuggestions'
import { RecentlyViewedItem } from '../../../../helper/RecentlyViewed'

const deets = (cardID: string) => ({ cardID, cardName: `Card ${cardID}` } as YGOCard.Deets)
const ref = (cardID: string, occurrences = 1): YGOCard.Reference => ({ card: deets(cardID), occurrences })
const viewed = (id: string): RecentlyViewedItem => ({ kind: 'card', id, name: id, card: deets(id), viewedAt: '2026-12-09T00:00:00Z' })

function answer({
	namedMaterials = [],
	namedReferences = [],
	materialFor = [],
	referencedBy = [],
}: Partial<Record<'namedMaterials' | 'namedReferences' | 'materialFor' | 'referencedBy', YGOCard.Reference[]>>): RecentSuggestions {
	const extra = { unknownResources: [], falsePositives: [] }
	return {
		suggestions: { namedMaterials, namedReferences, relevantArchetypes: null, materialArchetypes: [], referencedArchetypes: [], ...extra },
		support: { materialFor, referencedBy, ...extra },
	}
}

const ids = (picks: ReturnType<typeof pickSuggestions>) => picks.map((pick) => pick.card.cardID)

test('verify nothing is picked before an answer arrives', () => {
	expect(pickSuggestions(undefined, [])).toEqual([])
})

test('verify a material tie counts double a name', () => {
	// one card names A twice (2), B is a material once (2 x 1), C is named once (1)
	const picks = pickSuggestions(answer({ referencedBy: [ref('C'), ref('A', 2)], materialFor: [ref('B')] }), [])
	expect(ids(picks)).toEqual(['B', 'A', 'C'])
})

test('verify a card tied several ways adds its ties up and gives its strongest as the reason', () => {
	const picks = pickSuggestions(answer({ namedMaterials: [ref('A')], referencedBy: [ref('B', 3), ref('A', 2)] }), [])

	// A: material (2) + names (2) = 4, B: names (3)
	expect(ids(picks)).toEqual(['A', 'B'])
	expect(picks[0].reason).toBe('Material for cards you viewed')
	expect(picks[1].reason).toBe('Names cards you viewed')
})

test('verify a tie goes to the card with more kinds of link', () => {
	// both score 2 - Double is named once and names once
	const picks = pickSuggestions(answer({ namedReferences: [ref('Single', 2), ref('Double')], referencedBy: [ref('Double')] }), [])
	expect(ids(picks)).toEqual(['Double', 'Single'])
})

test('verify a tie after that goes to what the reader’s cards need before what supports them', () => {
	const picks = pickSuggestions(answer({ referencedBy: [ref('Support', 2), ref('Other')], namedReferences: [ref('Needed', 2)] }), [])
	expect(ids(picks)).toEqual(['Needed', 'Support', 'Other'])
})

test('verify cards already in the history are left out', () => {
	const picks = pickSuggestions(answer({ referencedBy: [ref('Seen', 5), ref('New')] }), [viewed('Seen')])
	expect(ids(picks)).toEqual(['New'])
})

test('verify only the best 20 are picked', () => {
	const many = Array.from({ length: 30 }, (_, i) => ref(`${i}`, i))
	const picks = pickSuggestions(answer({ referencedBy: many }), [])
	expect(picks).toHaveLength(PICK_LIMIT)
	expect(picks[0].card.cardID).toBe('29')
	expect(picks[PICK_LIMIT - 1].card.cardID).toBe('10')
})

test('verify a missing answer or list is skipped', () => {
	expect(ids(pickSuggestions({ support: { referencedBy: null, materialFor: [ref('A')], unknownResources: [], falsePositives: [] } }, []))).toEqual(['A'])
})

test('verify one kind of tie takes at most half the picks while others have cards', () => {
	const fusions = Array.from({ length: 15 }, (_, i) => ref(`fusion-${i}`))
	const support = Array.from({ length: 15 }, (_, i) => ref(`support-${i}`))
	const picks = pickSuggestions(answer({ materialFor: fusions, referencedBy: support }), [])

	expect(picks).toHaveLength(PICK_LIMIT)
	expect(picks.filter((pick) => pick.reason === 'Uses cards you viewed as material')).toHaveLength(PICK_LIMIT / 2)
	// still in rank order - the fusions (2 each) ahead of the support (1 each)
	expect(ids(picks).slice(0, 11)).toEqual([...Array.from({ length: 10 }, (_, i) => `fusion-${i}`), 'support-0'])
})

test('verify a kind fills the rest of the picks when the others run short', () => {
	const fusions = Array.from({ length: 25 }, (_, i) => ref(`fusion-${i}`))
	const picks = pickSuggestions(answer({ materialFor: fusions, referencedBy: [ref('support')] }), [])

	expect(picks).toHaveLength(PICK_LIMIT)
	expect(ids(picks)).toEqual([...Array.from({ length: 19 }, (_, i) => `fusion-${i}`), 'support'])
})

describe('pickArchetypes', () => {
	const withArchetypes = (relevantArchetypes: string[] | null, referencedArchetypes: string[], materialArchetypes: string[] = []): RecentSuggestions => ({
		suggestions: { namedMaterials: [], namedReferences: [], relevantArchetypes, materialArchetypes, referencedArchetypes, unknownResources: [], falsePositives: [] },
	})

	test('verify nothing is picked without the suggestions answer', () => {
		expect(pickArchetypes(undefined)).toEqual([])
		expect(pickArchetypes({ support: { referencedBy: [], materialFor: [], unknownResources: [], falsePositives: [] } })).toEqual([])
	})

	test('verify archetypes tied in more ways come first, then A-Z, each with the ways as its reason', () => {
		expect(pickArchetypes(withArchetypes(['Magician', 'Dark Magician', 'Blue-Eyes'], ['Dark Magician', 'Archfiend'], ['Dark Magician']))).toEqual([
			{ archetype: 'Dark Magician', reason: 'Cards you viewed are in it, name it and use it as material' },
			{ archetype: 'Archfiend', reason: 'Cards you viewed name it' },
			{ archetype: 'Blue-Eyes', reason: 'Cards you viewed are in it' },
			{ archetype: 'Magician', reason: 'Cards you viewed are in it' },
		])
	})

	test('verify a missing list is skipped and only the first 20 are picked', () => {
		const many = Array.from({ length: 25 }, (_, i) => `Archetype ${String(i).padStart(2, '0')}`)
		const picks = pickArchetypes(withArchetypes(null, many))
		expect(picks).toHaveLength(PICK_LIMIT)
		expect(picks[0]).toEqual({ archetype: 'Archetype 00', reason: 'Cards you viewed name it' })
	})
})
