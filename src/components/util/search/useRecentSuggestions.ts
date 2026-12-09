import { useCallback, useEffect, useMemo, useState } from 'react'

import FetchHandler from '../../../helper/FetchHandler'
import * as DownstreamServices from '../../../helper/DownstreamServices'
import { RecentlyViewedItem } from '../../../helper/RecentlyViewed'

// how many of the latest cards viewed the suggestions are built from
export const SUGGESTION_SEED_LIMIT = 20

// either can be missing - one request failing shouldn't throw away the other's answer
export type RecentSuggestions = { suggestions?: YGOCard.BatchSuggestion; support?: YGOCard.BatchSupport }

// the engine turns down the whole request if any id isn't a passcode (8 digits)
const isPasscode = (id: string) => /^\d{8}$/.test(id)

// the newest cards in the history (it's newest first), products and anything that isn't a passcode left out - one bad entry in storage
// would otherwise fail every request
export const seedCardIDs = (recents: RecentlyViewedItem[]) =>
	recents
		.filter((item) => item.kind === 'card' && isPasscode(item.id))
		.slice(0, SUGGESTION_SEED_LIMIT)
		.map((item) => item.id)

type Settled = { key: string; answer?: RecentSuggestions }

/*
 * Cards to suggest from what the reader viewed lately, asked for when search opens. The popup stays mounted once loaded,
 * so the answer is kept for the same cards and opening search again doesn't ask again. When both requests fail there's no answer -
 * `failed` says so, and `retry` (or opening search again) asks again. Suggestions are extra - a failure never leaves the page
 */
export default function useRecentSuggestions(open: boolean, recents: RecentlyViewedItem[]): { answer?: RecentSuggestions; isLoading: boolean; failed: boolean; retry: () => void } {
	const cardIDs = useMemo(() => seedCardIDs(recents), [recents])
	const key = cardIDs.join(',')
	const [settled, setSettled] = useState<Settled>()
	const isSettled = settled?.key === key
	const retry = useCallback(() => setSettled(undefined), [])

	// a failure is forgotten each time search opens, so it's asked again. Adjusted during render, so the reopened popup starts loading
	const [wasOpen, setWasOpen] = useState(open)
	if (open !== wasOpen) {
		setWasOpen(open)
		if (open && settled !== undefined && settled.answer === undefined) setSettled(undefined)
	}

	useEffect(() => {
		if (!open || key === '' || isSettled) return

		const controller = new AbortController()
		const body = { cardIDs }
		const config = { timeout: FetchHandler.DEFAULT_TIMEOUT, signal: controller.signal }

		Promise.allSettled([
			FetchHandler.client.post<YGOCard.BatchSuggestion>(DownstreamServices.SKC_SUGGESTION_ENDPOINTS.cardSuggestions, body, config),
			FetchHandler.client.post<YGOCard.BatchSupport>(DownstreamServices.SKC_SUGGESTION_ENDPOINTS.cardSupport, body, config),
		]).then(([suggestions, support]) => {
			if (controller.signal.aborted) return
			setSettled({
				key,
				answer:
					suggestions.status === 'rejected' && support.status === 'rejected'
						? undefined
						: {
								suggestions: suggestions.status === 'fulfilled' ? suggestions.value.data : undefined,
								support: support.status === 'fulfilled' ? support.value.data : undefined,
						  },
			})
		})

		return () => controller.abort()
	}, [open, key, cardIDs, isSettled])

	return {
		answer: isSettled ? settled.answer : undefined,
		isLoading: open && key !== '' && !isSettled,
		failed: isSettled && settled.answer === undefined,
		retry,
	}
}
