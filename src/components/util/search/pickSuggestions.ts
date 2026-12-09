import { RecentlyViewedItem } from '../../../helper/RecentlyViewed'
import { RecentSuggestions } from './useRecentSuggestions'

// enough to browse without turning the strip into a second results list
export const PICK_LIMIT = 20

// no one kind of tie takes more than half the strip while others are waiting - a few cards viewed can have dozens of fusions using them,
// which would crowd out their support
const KIND_SHARE = 0.5

type Link = 'namedMaterials' | 'namedReferences' | 'materialFor' | 'referencedBy'

// a material link means the cards are played together, so it counts double a card that only names another
const LINK_WEIGHT: Record<Link, number> = { namedMaterials: 2, namedReferences: 1, materialFor: 2, referencedBy: 1 }

// the answer says how often a card ties to the reader's cards, not which ones - so the reason names the kind of tie only
const LINK_REASON: Record<Link, string> = {
	namedMaterials: 'Material for cards you viewed',
	namedReferences: 'Named by cards you viewed',
	materialFor: 'Uses cards you viewed as material',
	referencedBy: 'Names cards you viewed',
}

export type SuggestedPick = { card: YGOCard.Deets; reason: string }

type Candidate = { card: YGOCard.Deets; score: number; links: number; reason: Link; reasonScore: number; order: number }

/*
 * The best cards to suggest from both answers: each card's score adds up every tie it has to the reader's cards (occurrences
 * by the tie's weight), so a card tied in several ways or to several cards rises. Ties go to the card with more kinds of link, then
 * to the engine's own order - what the reader's cards need first, then what supports them. Each kind of tie (by the reason shown) fills
 * at most half the picks while other kinds have cards to offer. Cards already in the history are left out, since they're listed right
 * under the picks
 */
export function pickSuggestions(answer: RecentSuggestions | undefined, recents: RecentlyViewedItem[], limit = PICK_LIMIT): SuggestedPick[] {
	if (!answer) return []

	const viewed = new Set(recents.filter((item) => item.kind === 'card').map((item) => item.id))
	const lists: [Link, YGOCard.Reference[] | null | undefined][] = [
		['namedMaterials', answer.suggestions?.namedMaterials],
		['namedReferences', answer.suggestions?.namedReferences],
		['materialFor', answer.support?.materialFor],
		['referencedBy', answer.support?.referencedBy],
	]

	const candidates = new Map<string, Candidate>()
	lists.forEach(([link, references]) =>
		(references ?? []).forEach(({ card, occurrences }) => {
			if (viewed.has(card.cardID)) return

			const score = LINK_WEIGHT[link] * occurrences
			const candidate = candidates.get(card.cardID)
			if (!candidate) {
				candidates.set(card.cardID, { card, score, links: 1, reason: link, reasonScore: score, order: candidates.size })
				return
			}

			candidate.score += score
			candidate.links += 1
			// the reason shown is the card's strongest tie
			if (score > candidate.reasonScore) {
				candidate.reason = link
				candidate.reasonScore = score
			}
		})
	)

	const ranked = [...candidates.values()].sort((a, b) => b.score - a.score || b.links - a.links || a.order - b.order)

	// the best of each kind up to its share, then the best of what's left if the other kinds run short - kept in rank order
	const share = Math.ceil(limit * KIND_SHARE)
	const perKind = new Map<Link, number>()
	const picked = new Set<Candidate>()
	ranked.forEach((candidate) => {
		const count = perKind.get(candidate.reason) ?? 0
		if (picked.size < limit && count < share) {
			picked.add(candidate)
			perKind.set(candidate.reason, count + 1)
		}
	})
	ranked.forEach((candidate) => picked.size < limit && picked.add(candidate))

	return ranked.filter((candidate) => picked.has(candidate)).map(({ card, reason }) => ({ card, reason: LINK_REASON[reason] }))
}

type ArchetypeTie = 'in' | 'names' | 'material'

// in the order the reason lists them
const ARCHETYPE_TIES: { tie: ArchetypeTie; list: (answer: YGOCard.BatchSuggestion) => string[] | null; words: string }[] = [
	{ tie: 'in', list: (answer) => answer.relevantArchetypes, words: 'are in it' },
	{ tie: 'names', list: (answer) => answer.referencedArchetypes, words: 'name it' },
	{ tie: 'material', list: (answer) => answer.materialArchetypes, words: 'use it as material' },
]

export type SuggestedArchetype = { archetype: string; reason: string }

const listWords = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`)

/*
 * Archetypes to suggest from the suggestions answer: ones the reader's cards are in, name, or use as material. An archetype tied
 * in more of those ways comes first, then A-Z. The answer doesn't say which of the reader's cards tie to it, so the reason gives the ways only
 */
export function pickArchetypes(answer: RecentSuggestions | undefined, limit = PICK_LIMIT): SuggestedArchetype[] {
	const suggestions = answer?.suggestions
	if (!suggestions) return []

	const ties = new Map<string, Set<ArchetypeTie>>()
	ARCHETYPE_TIES.forEach(({ tie, list }) => (list(suggestions) ?? []).forEach((archetype) => ties.set(archetype, (ties.get(archetype) ?? new Set()).add(tie))))

	return [...ties.entries()]
		.sort(([a, aTies], [b, bTies]) => bTies.size - aTies.size || a.localeCompare(b))
		.slice(0, limit)
		.map(([archetype, archetypeTies]) => ({
			archetype,
			reason: `Cards you viewed ${listWords(ARCHETYPE_TIES.filter(({ tie }) => archetypeTies.has(tie)).map(({ words }) => words))}`,
		}))
}
