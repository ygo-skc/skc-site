import { act, renderHook, waitFor } from '@testing-library/react'

import useRecentSuggestions, { seedCardIDs, SUGGESTION_SEED_LIMIT } from '../useRecentSuggestions'
import FetchHandler from '../../../../helper/FetchHandler'
import * as DownstreamServices from '../../../../helper/DownstreamServices'
import { RecentlyViewedItem } from '../../../../helper/RecentlyViewed'

const card = (id: string): RecentlyViewedItem => ({ kind: 'card', id, name: id, card: { cardID: id } as YGOCard.Deets, viewedAt: '2026-12-09T00:00:00Z' })
const product = (id: string): RecentlyViewedItem => ({ kind: 'product', id, name: id, productType: 'Pack', productSubType: 'Core Set', viewedAt: '2026-12-09T00:00:00Z' })

const suggestions = {
	namedMaterials: [],
	namedReferences: [],
	relevantArchetypes: ['Dark Magician'],
	materialArchetypes: [],
	referencedArchetypes: [],
	unknownResources: [],
	falsePositives: [],
}
const support = { referencedBy: [], materialFor: [], unknownResources: [], falsePositives: [] }

function mockPost({ failSupport = false, failSuggestions = false } = {}) {
	return jest.spyOn(FetchHandler.client, 'post').mockImplementation((url: string) => {
		if (url === DownstreamServices.SKC_SUGGESTION_ENDPOINTS.cardSupport) {
			return failSupport ? Promise.reject(new Error('Network Error')) : Promise.resolve({ data: support })
		}
		return failSuggestions ? Promise.reject(new Error('Network Error')) : Promise.resolve({ data: suggestions })
	})
}

afterEach(() => jest.restoreAllMocks())

test('verify the seed is the newest 20 cards, products left out', () => {
	const passcode = (i: number) => `${i}`.padStart(8, '0')
	const history = [product('PHNI'), ...Array.from({ length: 25 }, (_, i) => card(passcode(i)))]
	expect(seedCardIDs(history)).toEqual(Array.from({ length: SUGGESTION_SEED_LIMIT }, (_, i) => passcode(i)))
})

test('verify ids that aren’t passcodes are left out of the seed', () => {
	expect(seedCardIDs([card('46986414'), card('5318639'), card('abc'), card('05318639')])).toEqual(['46986414', '05318639'])
})

test('verify opening search asks both endpoints for suggestions from the recent cards', async () => {
	const post = mockPost()
	const { result } = renderHook(() => useRecentSuggestions(true, [card('46986414'), product('PHNI'), card('38033121')]))

	const body = { cardIDs: ['46986414', '38033121'] }
	expect(post).toHaveBeenCalledWith(DownstreamServices.SKC_SUGGESTION_ENDPOINTS.cardSuggestions, body, expect.anything())
	expect(post).toHaveBeenCalledWith(DownstreamServices.SKC_SUGGESTION_ENDPOINTS.cardSupport, body, expect.anything())
	expect(result.current.isLoading).toBe(true)
	await waitFor(() => expect(result.current).toMatchObject({ answer: { suggestions, support }, isLoading: false, failed: false }))
})

test('verify nothing is asked while search is closed or the history has no cards', () => {
	const post = mockPost()
	const closed = renderHook(() => useRecentSuggestions(false, [card('46986414')]))
	const noCards = renderHook(() => useRecentSuggestions(true, [product('PHNI')]))
	expect(post).not.toHaveBeenCalled()
	expect(closed.result.current).toMatchObject({ answer: undefined, isLoading: false, failed: false })
	expect(noCards.result.current).toMatchObject({ answer: undefined, isLoading: false, failed: false })
})

test('verify opening search again with the same cards does not ask again', async () => {
	const post = mockPost()
	const { result, rerender } = renderHook(({ open, recents }) => useRecentSuggestions(open, recents), {
		initialProps: { open: true, recents: [card('46986414')] },
	})
	await waitFor(() => expect(result.current.answer).toBeDefined())

	rerender({ open: false, recents: [card('46986414')] })
	rerender({ open: true, recents: [card('46986414')] })
	expect(post).toHaveBeenCalledTimes(2)
	expect(result.current).toMatchObject({ answer: { suggestions, support }, isLoading: false })
})

test('verify one failed request keeps the other answer', async () => {
	mockPost({ failSupport: true })
	const { result } = renderHook(() => useRecentSuggestions(true, [card('46986414')]))
	await waitFor(() => expect(result.current.answer).toEqual({ suggestions, support: undefined }))
})

test('verify both requests failing says so, and retrying asks again', async () => {
	const post = mockPost({ failSupport: true, failSuggestions: true })
	const { result } = renderHook(() => useRecentSuggestions(true, [card('46986414')]))
	await waitFor(() => expect(result.current.failed).toBe(true))
	expect(result.current).toMatchObject({ answer: undefined, isLoading: false })

	post.mockRestore()
	mockPost()
	act(() => result.current.retry())
	expect(result.current).toMatchObject({ failed: false, isLoading: true })
	await waitFor(() => expect(result.current.answer).toEqual({ suggestions, support }))
})

test('verify a failure is asked again when search opens again', async () => {
	const post = mockPost({ failSupport: true, failSuggestions: true })
	const { result, rerender } = renderHook(({ open }) => useRecentSuggestions(open, [card('46986414')]), { initialProps: { open: true } })
	await waitFor(() => expect(result.current.failed).toBe(true))

	rerender({ open: false })
	expect(post).toHaveBeenCalledTimes(2)
	rerender({ open: true })
	expect(result.current.isLoading).toBe(true)
	expect(post).toHaveBeenCalledTimes(4)
	await waitFor(() => expect(result.current.failed).toBe(true))
})

test('verify one request failing is not a failure', async () => {
	mockPost({ failSupport: true })
	const { result } = renderHook(() => useRecentSuggestions(true, [card('46986414')]))
	await waitFor(() => expect(result.current.isLoading).toBe(false))
	expect(result.current.failed).toBe(false)
})

test('verify closing search mid-request drops the answer and opening again asks afresh', async () => {
	const post = mockPost()
	const { result, rerender } = renderHook(({ open }) => useRecentSuggestions(open, [card('46986414')]), { initialProps: { open: true } })
	const [, , firstConfig] = post.mock.calls[0] as [string, unknown, { signal: AbortSignal }]

	rerender({ open: false })
	expect(firstConfig.signal.aborted).toBe(true)
	// the answer that was on its way doesn't land
	await act(async () => {})
	expect(result.current).toMatchObject({ answer: undefined, isLoading: false, failed: false })

	rerender({ open: true })
	expect(post).toHaveBeenCalledTimes(4)
	await waitFor(() => expect(result.current.answer).toEqual({ suggestions, support }))
})
