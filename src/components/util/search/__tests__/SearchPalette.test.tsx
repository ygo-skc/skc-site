import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

import SearchPalette from '../SearchPalette'
import MuiTheme from '../../../MuiTheme'
import FetchHandler from '../../../../helper/FetchHandler'
import { readRecentlyViewed, recordCardView, recordProductView } from '../../../../helper/RecentlyViewed'

// skc-rcl pulls in esm only chart libraries - its card preview is tested in skc-rcl, here it just needs to show which card it's given
jest.mock('skc-rcl', () => ({
	YGOCardPreview: ({ card }: { card: YGOCard.Deets }) => (
		<div>
			<p>{card.cardName}</p>
			<p>{card.monsterAttack}</p>
			<p>{card.cardEffect}</p>
		</div>
	),
	ProductImage: () => null,
}))

// jest maps entities to a pass-through stub (it's esm only) - decode the one entity the tests use
jest.mock('entities', () => ({ decodeHTML: (text: string) => text.replace(/&bull;/g, '•') }))

const results = [
	{
		cardID: '46986414',
		cardName: 'Dark Magician',
		cardColor: 'Normal',
		cardAttribute: 'Dark',
		cardEffect: 'The ultimate wizard in terms of attack and defense.',
		monsterType: 'Spellcaster/Normal',
		monsterAttack: 2500,
		monsterDefense: 2100,
	},
	{
		cardID: '38033121',
		cardName: 'Dark Magician Girl',
		cardColor: 'Effect',
		cardAttribute: 'Dark',
		cardEffect: 'Gains 300 ATK for every "Dark Magician" or "Magician of Black Chaos" in the GY.',
		monsterType: 'Spellcaster/Effect',
		monsterAttack: 2000,
		monsterDefense: 1700,
	},
]

function CurrentPath() {
	return <p data-testid='path'>{useLocation().pathname}</p>
}

function renderPalette(onClose = jest.fn()) {
	render(
		<ThemeProvider theme={MuiTheme}>
			<MemoryRouter initialEntries={['/about']}>
				<Routes>
					<Route path='*' element={<CurrentPath />} />
				</Routes>
				<SearchPalette open onClose={onClose} />
			</MemoryRouter>
		</ThemeProvider>
	)
	return { onClose, input: screen.getByRole('combobox', { name: 'Search cards' }) }
}

function mockSearch(cards = results) {
	return jest.spyOn(FetchHandler, 'handleFetch').mockImplementation((_endpoint, onJsonReceived) => {
		;(onJsonReceived as (json: unknown) => void)(cards)
		return Promise.resolve()
	})
}

// a window whose width can change mid test - media queries re-evaluate and notify their listeners like a real resize
let isPhoneWidth = false
const mediaListeners = new Set<() => void>()

function mockPhone(isPhone: boolean) {
	isPhoneWidth = isPhone
	window.matchMedia = jest.fn().mockImplementation((query: string) => ({
		get matches() {
			return isPhoneWidth && query.includes('max-width')
		},
		media: query,
		addEventListener: (_type: string, listener: () => void) => mediaListeners.add(listener),
		removeEventListener: (_type: string, listener: () => void) => mediaListeners.delete(listener),
		addListener: (listener: () => void) => mediaListeners.add(listener),
		removeListener: (listener: () => void) => mediaListeners.delete(listener),
	}))
}

function resizeTo(isPhone: boolean) {
	isPhoneWidth = isPhone
	act(() => mediaListeners.forEach((listener) => listener()))
}

beforeEach(() => {
	mockPhone(false)
	localStorage.clear()
	// suggestions from the history are asked for on open - tested in useRecentSuggestions.test.ts
	jest.spyOn(FetchHandler.client, 'post').mockReturnValue(new Promise(() => {}))
})

// today a card and a product, and a card the day before
function recordHistory() {
	const now = new Date()
	const at = (daysAgo: number, hour: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour, 0)
	recordCardView(results[1] as never, at(1, 9))
	recordProductView({ productId: 'PHNI', productName: 'Phantom Nightmare', productType: 'Pack', productSubType: 'Core Set' } as YGOProduct.Deets, at(0, 0))
	recordCardView(results[0] as never, at(0, 0))
}

afterEach(() => {
	jest.restoreAllMocks()
})

test('verify a first visit shows the empty history note without page shortcuts or a history header', () => {
	const search = mockSearch()
	const { input } = renderPalette()

	expect(screen.getByText('Nothing here yet')).toBeInTheDocument()
	expect(screen.queryByRole('option')).not.toBeInTheDocument()
	expect(screen.queryByRole('heading', { name: 'Recently viewed' })).not.toBeInTheDocument()
	expect(screen.queryByRole('button', { name: 'Clear history' })).not.toBeInTheDocument()
	expect(input).not.toHaveAttribute('aria-activedescendant')
	expect(search).not.toHaveBeenCalled()
})

test("verify the history is headed as the reader's own, with clear history beside the heading", () => {
	recordHistory()
	mockSearch()
	renderPalette()

	expect(screen.getByRole('heading', { name: 'Recently viewed' })).toBeInTheDocument()
	expect(screen.getByText('On this device')).toBeInTheDocument()
	expect(screen.getByRole('listbox', { name: 'Recently viewed' })).toBeInTheDocument()
	expect(screen.getByRole('button', { name: 'Clear history' }).closest('.search-palette__history')).not.toBeNull()
})

test('verify the arrow keys move through the history, starting on the first recent and wrapping', () => {
	recordHistory()
	mockSearch()
	const { input } = renderPalette()
	const active = () => document.getElementById(input.getAttribute('aria-activedescendant') ?? '')?.getAttribute('aria-label')

	expect(input).toHaveAttribute('aria-controls', screen.getByRole('listbox', { name: 'Recently viewed' }).id)
	expect(active()).toBe('Dark Magician')

	fireEvent.keyDown(input, { key: 'ArrowUp' })
	expect(active()).toBe('Dark Magician Girl')
	fireEvent.keyDown(input, { key: 'ArrowDown' })
	expect(active()).toBe('Dark Magician')
	fireEvent.keyDown(input, { key: 'ArrowDown' })
	expect(active()).toBe('Phantom Nightmare')
})

// the suggestion engine's answer for the history - two cards that name the reader's cards, one they already viewed
const pickedCards = [
	{ cardID: '50237654', cardName: 'The Dark Magicians', cardColor: 'Fusion', cardEffect: 'Dark Magician + Dark Magician Girl', monsterType: 'Spellcaster/Fusion/Effect' },
	{ cardID: '60948488', cardName: 'Chronicle Magician', cardColor: 'Effect', cardEffect: 'Names Dark Magician.', monsterType: 'Spellcaster/Effect' },
]

function mockPicks({ cards = [...pickedCards, results[1]], archetypes = null as string[] | null } = {}) {
	const extra = { unknownResources: [], falsePositives: [] }
	jest.spyOn(FetchHandler.client, 'post').mockImplementation((url: string) =>
		Promise.resolve({
			data: url.endsWith('/support')
				? { materialFor: [], referencedBy: cards.map((card) => ({ card, occurrences: 1 })), ...extra }
				: { namedMaterials: [], namedReferences: [], relevantArchetypes: archetypes, materialArchetypes: [], referencedArchetypes: archetypes ? ['Dark Magician'] : [], ...extra },
		})
	)
}

test('verify cards picked from the history show as a strip above it, leaving out cards already viewed', async () => {
	recordHistory()
	mockPicks()
	const { input } = renderPalette()

	const strip = await screen.findByRole('listbox', { name: 'Picked for you' })
	expect(strip).toHaveAttribute('aria-orientation', 'horizontal')
	expect(
		within(strip)
			.getAllByRole('option')
			.map((option) => option.getAttribute('aria-label'))
	).toEqual(['The Dark Magicians', 'Chronicle Magician'])
	expect(within(strip).getByRole('option', { name: 'Chronicle Magician' })).toHaveAccessibleDescription('Names cards you viewed')
	expect(screen.getByRole('heading', { level: 2, name: 'Picked for you' })).toBeInTheDocument()
	expect(input.getAttribute('aria-controls')).toBe(`${strip.id} ${screen.getByRole('listbox', { name: 'Recently viewed' }).id}`)
})

test('verify touching the picks on a phone lets go of the field, so the keyboard closes and the rows can swipe', async () => {
	mockPhone(true)
	recordHistory()
	mockPicks()
	const { input } = renderPalette()

	const strip = await screen.findByRole('listbox', { name: 'Picked for you' })
	expect(input).toHaveFocus()

	fireEvent.touchStart(within(strip).getByRole('option', { name: 'Chronicle Magician' }))
	expect(input).not.toHaveFocus()
})

test('verify touching the picks on desktop keeps the field focused', async () => {
	recordHistory()
	mockPicks()
	const { input } = renderPalette()

	const strip = await screen.findByRole('listbox', { name: 'Picked for you' })
	fireEvent.touchStart(within(strip).getByRole('option', { name: 'Chronicle Magician' }))
	expect(input).toHaveFocus()
})

test('verify the strip holds its place with placeholders while the picks load', () => {
	recordHistory()
	renderPalette()

	expect(screen.getByRole('heading', { name: 'Picked for you' }).closest('section')).toHaveAttribute('aria-busy', 'true')
	expect(document.querySelectorAll('.search-palette__tile--skeleton')).toHaveLength(6)
	expect(screen.queryByRole('listbox', { name: 'Picked for you' })).not.toBeInTheDocument()
})

test('verify the arrow keys move along the strip, down drops into the history and up returns to the pick left', async () => {
	recordHistory()
	mockPicks()
	const { input } = renderPalette()
	const active = () => document.getElementById(input.getAttribute('aria-activedescendant') ?? '')?.getAttribute('aria-label')
	await screen.findByRole('listbox', { name: 'Picked for you' })

	// the picks arriving don't move the highlight off the first recent
	expect(active()).toBe('Dark Magician')

	fireEvent.keyDown(input, { key: 'ArrowUp' })
	expect(active()).toBe('The Dark Magicians')
	fireEvent.keyDown(input, { key: 'ArrowLeft' })
	expect(active()).toBe('The Dark Magicians')
	fireEvent.keyDown(input, { key: 'ArrowRight' })
	expect(active()).toBe('Chronicle Magician')
	fireEvent.keyDown(input, { key: 'ArrowRight' })
	expect(active()).toBe('Chronicle Magician')

	fireEvent.keyDown(input, { key: 'ArrowDown' })
	expect(active()).toBe('Dark Magician')
	fireEvent.keyDown(input, { key: 'ArrowUp' })
	expect(active()).toBe('Chronicle Magician')

	// up from the strip wraps round to the end of the history
	fireEvent.keyDown(input, { key: 'ArrowUp' })
	expect(active()).toBe('Dark Magician Girl')
})

test('verify a picked card previews with why it was picked and opens its page', async () => {
	recordHistory()
	mockPicks()
	const { input, onClose } = renderPalette()
	await screen.findByRole('listbox', { name: 'Picked for you' })

	fireEvent.keyDown(input, { key: 'ArrowUp' })
	const preview = screen.getByRole('complementary', { name: 'Card preview' })
	expect(within(preview).getByText('Names cards you viewed')).toBeInTheDocument()
	expect(within(preview).getByText('The Dark Magicians')).toBeInTheDocument()

	fireEvent.keyDown(input, { key: 'Enter' })
	expect(screen.getByTestId('path')).toHaveTextContent('/card/50237654')
	expect(onClose).toHaveBeenCalled()
})

test('verify a note with try again takes the strip’s place when the picks fail, and trying again loads them', async () => {
	recordHistory()
	const post = jest.spyOn(FetchHandler.client, 'post').mockRejectedValue(new Error('Network Error'))
	const { input } = renderPalette()

	// the status is there from the start, so the failure is read out when it lands
	const status = screen.getByRole('status')
	expect(status).toBeEmptyDOMElement()
	expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
	expect(status).toHaveTextContent('Couldn’t load your picks')
	expect(screen.getByText('The suggestions service didn’t answer.')).toBeInTheDocument()
	expect(screen.getByRole('heading', { name: 'Picked for you' }).closest('section')).toHaveAttribute('aria-busy', 'false')
	expect(screen.queryByRole('listbox', { name: 'Picked for you' })).not.toBeInTheDocument()

	post.mockRestore()
	mockPicks()
	fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
	expect(input).toHaveFocus()
	expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
	expect(await screen.findByRole('listbox', { name: 'Picked for you' })).toBeInTheDocument()
	expect(screen.getByRole('status')).toBeEmptyDOMElement()
})

test('verify phones keep the failure note to one line', async () => {
	mockPhone(true)
	recordHistory()
	jest.spyOn(FetchHandler.client, 'post').mockRejectedValue(new Error('Network Error'))
	renderPalette()

	expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
	expect(screen.queryByText('The suggestions service didn’t answer.')).not.toBeInTheDocument()
})

test('verify picked archetypes show as a row of chips under the cards', async () => {
	recordHistory()
	mockPicks({ archetypes: ['Magician', 'Dark Magician'] })
	const { input } = renderPalette()

	const chips = await screen.findByRole('listbox', { name: 'Archetypes' })
	expect(chips).toHaveAttribute('aria-orientation', 'horizontal')
	expect(
		within(chips)
			.getAllByRole('option')
			.map((option) => option.getAttribute('aria-label'))
	).toEqual(['Dark Magician', 'Magician'])
	expect(within(chips).getByRole('option', { name: 'Dark Magician' })).toHaveAccessibleDescription('Cards you viewed are in it and name it')
	expect(screen.getByRole('heading', { level: 3, name: 'Archetypes' })).toBeInTheDocument()
	expect(input.getAttribute('aria-controls')?.split(' ')).toEqual([
		screen.getByRole('listbox', { name: 'Picked for you' }).id,
		chips.id,
		screen.getByRole('listbox', { name: 'Recently viewed' }).id,
	])
})

test('verify the arrow keys run from the cards to the chips to the history, coming back to where each row was left', async () => {
	recordHistory()
	mockPicks({ archetypes: ['Magician', 'Dark Magician'] })
	const { input } = renderPalette()
	const active = () => document.getElementById(input.getAttribute('aria-activedescendant') ?? '')?.getAttribute('aria-label')
	const key = (name: string) => fireEvent.keyDown(input, { key: name })
	await screen.findByRole('listbox', { name: 'Archetypes' })
	expect(active()).toBe('Dark Magician')

	// up from the history lands on the chips, the row right above it
	key('ArrowUp')
	expect(active()).toBe('Dark Magician')
	expect(screen.getByRole('listbox', { name: 'Archetypes' })).toContainElement(document.getElementById(input.getAttribute('aria-activedescendant') ?? ''))
	key('ArrowRight')
	expect(active()).toBe('Magician')
	key('ArrowRight')
	expect(active()).toBe('Magician')

	key('ArrowUp')
	expect(active()).toBe('The Dark Magicians')
	key('ArrowRight')
	expect(active()).toBe('Chronicle Magician')
	key('ArrowDown')
	expect(active()).toBe('Magician')
	key('ArrowDown')
	expect(screen.getByRole('listbox', { name: 'Recently viewed' })).toContainElement(document.getElementById(input.getAttribute('aria-activedescendant') ?? ''))
	key('ArrowUp')
	expect(active()).toBe('Magician')
	key('ArrowUp')
	expect(active()).toBe('Chronicle Magician')
})

test('verify a picked archetype previews with why it was picked and opens its page', async () => {
	recordHistory()
	mockPicks({ archetypes: ['Dark Magician'] })
	const { input, onClose } = renderPalette()
	await screen.findByRole('listbox', { name: 'Archetypes' })

	fireEvent.keyDown(input, { key: 'ArrowUp' })
	const preview = screen.getByRole('complementary', { name: 'Archetype preview' })
	expect(within(preview).getByText('Cards you viewed are in it and name it')).toBeInTheDocument()
	expect(within(preview).getByRole('link', { name: 'Open archetype page' })).toHaveAttribute('href', '/archetype/Dark%20Magician')

	fireEvent.keyDown(input, { key: 'Enter' })
	expect(screen.getByTestId('path')).toHaveTextContent(/^\/archetype\/Dark(%20| )Magician$/)
	expect(onClose).toHaveBeenCalled()
})

test('verify archetypes show on their own when no cards are picked', async () => {
	recordHistory()
	mockPicks({ cards: [], archetypes: ['Magician'] })
	const { input } = renderPalette()

	const chips = await screen.findByRole('listbox', { name: 'Archetypes' })
	expect(
		within(chips)
			.getAllByRole('option')
			.map((option) => option.getAttribute('aria-label'))
	).toEqual(['Dark Magician', 'Magician'])
	expect(screen.queryByRole('listbox', { name: 'Picked for you' })).not.toBeInTheDocument()
	expect(input.getAttribute('aria-controls')?.split(' ')).toHaveLength(2)
})

test('verify the archetype row holds its place with placeholder chips while the picks load', () => {
	recordHistory()
	renderPalette()
	expect(document.querySelectorAll('.search-palette__chip-skeleton')).toHaveLength(4)
})

test('verify the picks hide once something is typed', async () => {
	recordHistory()
	mockPicks()
	mockSearch()
	const { input } = renderPalette()
	await screen.findByRole('listbox', { name: 'Picked for you' })

	fireEvent.change(input, { target: { value: 'dark magi' } })
	expect(screen.queryByRole('heading', { name: 'Picked for you' })).not.toBeInTheDocument()
})

test('verify recently viewed cards and products show under day headings before anything is typed', () => {
	recordHistory()
	mockSearch()
	renderPalette()

	const today = screen.getByRole('group', { name: 'Today' })
	expect(
		within(today)
			.getAllByRole('option')
			.map((option) => option.getAttribute('aria-label'))
	).toEqual(['Dark Magician', 'Phantom Nightmare'])
	expect(within(today).getByRole('option', { name: 'Phantom Nightmare' })).toHaveAccessibleDescription(/Pack · Core Set 12:00/)
	expect(within(screen.getByRole('group', { name: 'Yesterday' })).getByRole('option', { name: 'Dark Magician Girl' })).toBeInTheDocument()
	expect(screen.getByText('Today')).toHaveClass('MuiTypography-subtitle1')
})

test('verify a recent card previews like a search result and a recent product opens its page', () => {
	recordHistory()
	mockSearch()
	const { input, onClose } = renderPalette()

	const preview = screen.getByRole('complementary', { name: 'Card preview' })
	expect(within(preview).getByText('Dark Magician')).toBeInTheDocument()
	expect(within(preview).getByText('The ultimate wizard in terms of attack and defense.')).toBeInTheDocument()

	fireEvent.keyDown(input, { key: 'ArrowDown' })
	expect(screen.getByRole('complementary', { name: 'Product preview' })).toHaveTextContent('Phantom Nightmare')

	fireEvent.keyDown(input, { key: 'Enter' })
	expect(screen.getByTestId('path')).toHaveTextContent('/product/PHNI')
	expect(onClose).toHaveBeenCalled()
})

test('verify card effects are previewed with their html entities decoded', async () => {
	mockSearch([{ ...results[0], cardEffect: '&bull; Add a card from the Deck to the hand.' }] as never)
	const { input } = renderPalette()

	fireEvent.change(input, { target: { value: 'dark magi' } })
	await screen.findByRole('group', { name: 'Cards' })

	expect(within(screen.getByRole('complementary', { name: 'Card preview' })).getByText('• Add a card from the Deck to the hand.')).toBeInTheDocument()
})

test('verify a recent card peeks on phones like a search result', () => {
	recordHistory()
	mockPhone(true)
	mockSearch()
	renderPalette()

	expect(screen.queryByRole('button', { name: 'Preview Phantom Nightmare' })).not.toBeInTheDocument()
	fireEvent.click(screen.getByRole('button', { name: 'Preview Dark Magician Girl' }))

	expect(screen.getByText(/Gains 300 ATK/)).toBeInTheDocument()
})

test('verify clearing the history empties the recents', () => {
	recordHistory()
	mockSearch()
	renderPalette()

	fireEvent.click(screen.getByRole('button', { name: 'Clear history' }))

	expect(screen.getByRole('combobox', { name: 'Search cards' })).toHaveFocus()

	expect(screen.queryByRole('group', { name: 'Today' })).not.toBeInTheDocument()
	expect(screen.getByText('Nothing here yet')).toBeInTheDocument()
	expect(readRecentlyViewed()).toEqual([])
})

test('verify the history is read again each time search opens', () => {
	mockSearch()
	const view = (open: boolean) => (
		<ThemeProvider theme={MuiTheme}>
			<MemoryRouter>
				<SearchPalette open={open} onClose={jest.fn()} />
			</MemoryRouter>
		</ThemeProvider>
	)
	const { rerender } = render(view(true))
	expect(screen.queryByRole('group', { name: 'Today' })).not.toBeInTheDocument()

	rerender(view(false))
	recordHistory()
	rerender(view(true))

	expect(screen.getByRole('group', { name: 'Today' })).toBeInTheDocument()
})

test('verify typing searches cards by name', async () => {
	const search = mockSearch()
	const { input } = renderPalette()

	fireEvent.change(input, { target: { value: 'dark magi' } })

	const cards = await screen.findByRole('group', { name: 'Cards' })
	expect(within(cards).getAllByRole('option')).toHaveLength(2)
	expect(search).toHaveBeenCalledTimes(1)
	expect(search.mock.calls[0][0]).toContain('cName=dark%20magi')
})

test('verify result text takes its look from theme typography variants', async () => {
	mockSearch()
	const { input } = renderPalette()

	fireEvent.change(input, { target: { value: 'dark magi' } })
	const option = await screen.findByRole('option', { name: 'Dark Magician' })

	expect(screen.getByText('Cards')).toHaveClass('MuiTypography-subtitle2')
	expect(option.querySelector('.search-palette__name')).toHaveClass('MuiTypography-subtitle2')
	expect(option.querySelector('.search-palette__sub')).toHaveClass('MuiTypography-body2')
})

test('verify the highlighted card is previewed', async () => {
	mockSearch()
	const { input } = renderPalette()

	fireEvent.change(input, { target: { value: 'dark magi' } })
	await screen.findByRole('group', { name: 'Cards' })

	const preview = screen.getByRole('complementary', { name: 'Card preview' })
	expect(within(preview).getByText('Dark Magician')).toBeInTheDocument()
	expect(within(preview).getByText('2500')).toBeInTheDocument()

	fireEvent.keyDown(input, { key: 'ArrowDown' })

	expect(within(preview).getByText('Dark Magician Girl')).toBeInTheDocument()
	expect(within(preview).getByText(/Gains 300 ATK/)).toBeInTheDocument()
	expect(input).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { name: 'Dark Magician Girl' }).id)
})

test('verify the arrow keys scroll the highlighted row into view, bringing its heading at the top of a group', async () => {
	mockSearch()
	const { input } = renderPalette()
	fireEvent.change(input, { target: { value: 'dark magi' } })
	await screen.findByRole('group', { name: 'Cards' })

	// jsdom has no layout - the list shows 100px, the heading sits above the first row and each row is 60px tall
	const list = screen.getByRole('listbox', { name: 'Search results' })
	const group = screen.getByRole('group', { name: 'Cards' })
	const rows = screen.getAllByRole('option')
	jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		const index = rows.indexOf(this as HTMLElement)
		const top = this === list ? 0 : this === group ? 30 - list.scrollTop : index >= 0 ? 60 + index * 60 - list.scrollTop : 0
		return { top, bottom: this === list ? 100 : top + 60 } as DOMRect
	})

	fireEvent.keyDown(input, { key: 'ArrowDown' })
	expect(list.scrollTop).toBe(80)

	// a row picked with the mouse is already under the pointer
	fireEvent.mouseMove(rows[0])
	expect(list.scrollTop).toBe(80)

	fireEvent.keyDown(input, { key: 'ArrowDown' })
	fireEvent.keyDown(input, { key: 'ArrowUp' })
	expect(list.scrollTop).toBe(30)
})

test('verify a row scrolled under a still pointer does not take the highlight from the arrow keys', async () => {
	mockSearch()
	const { input } = renderPalette()
	fireEvent.change(input, { target: { value: 'dark magi' } })
	await screen.findByRole('group', { name: 'Cards' })
	const [first, second] = screen.getAllByRole('option')

	fireEvent.mouseMove(first, { clientX: 40, clientY: 100 })
	fireEvent.keyDown(input, { key: 'ArrowDown' })
	expect(input).toHaveAttribute('aria-activedescendant', second.id)

	// browsers send a mousemove when the list scrolls a row under the pointer, though the pointer hasn't moved
	fireEvent.mouseMove(first, { clientX: 40, clientY: 100 })
	expect(input).toHaveAttribute('aria-activedescendant', second.id)

	fireEvent.mouseMove(first, { clientX: 40, clientY: 104 })
	expect(input).toHaveAttribute('aria-activedescendant', first.id)
})

test('verify a spell result does not repeat spell as its attribute', async () => {
	mockSearch([
		{ cardID: '83764718', cardName: 'Monster Reborn', cardColor: 'Spell', cardAttribute: 'Spell', cardEffect: 'Target 1 monster in either GY; Special Summon it.' },
	] as never)
	const { input } = renderPalette()

	fireEvent.change(input, { target: { value: 'monster reborn' } })

	expect(await screen.findByRole('option', { name: 'Monster Reborn' })).toHaveAccessibleDescription('Spell')
})

test('verify enter opens the highlighted card and closes search', async () => {
	mockSearch()
	const { input, onClose } = renderPalette()

	fireEvent.change(input, { target: { value: 'dark magi' } })
	await screen.findByRole('group', { name: 'Cards' })
	fireEvent.keyDown(input, { key: 'ArrowDown' })
	fireEvent.keyDown(input, { key: 'Enter' })

	expect(screen.getByTestId('path')).toHaveTextContent('/card/38033121')
	expect(onClose).toHaveBeenCalled()
})

test('verify the history header hides once something is typed', async () => {
	recordHistory()
	mockSearch([])
	const { input } = renderPalette()

	fireEvent.change(input, { target: { value: 'ban' } })

	expect(screen.queryByRole('heading', { name: 'Recently viewed' })).not.toBeInTheDocument()
	expect(screen.queryByRole('button', { name: 'Clear history' })).not.toBeInTheDocument()
	expect(await screen.findByText(/No cards match/)).toBeInTheDocument()

	fireEvent.change(input, { target: { value: '' } })
	expect(screen.getByRole('heading', { name: 'Recently viewed' })).toBeInTheDocument()
})

test('verify a skeleton holds the cards place while results load', async () => {
	let respond: (json: unknown) => void = () => undefined
	jest.spyOn(FetchHandler, 'handleFetch').mockImplementation((_endpoint, onJsonReceived) => {
		respond = onJsonReceived as (json: unknown) => void
		return Promise.resolve()
	})
	const { input } = renderPalette()
	const listbox = screen.getByRole('listbox', { name: 'Search results' })

	fireEvent.change(input, { target: { value: 'card' } })

	expect(listbox).toHaveAttribute('aria-busy', 'true')
	expect(listbox.querySelectorAll('.search-palette__skeleton')).toHaveLength(5)
	expect(screen.queryByRole('group', { name: 'Cards' })).not.toBeInTheDocument()
	expect(screen.queryByText(/No cards match/)).not.toBeInTheDocument()

	await waitFor(() => expect(FetchHandler.handleFetch).toHaveBeenCalled())
	act(() => respond(results))

	expect(listbox).toHaveAttribute('aria-busy', 'false')
	expect(listbox.querySelector('.search-palette__skeleton')).toBeNull()
	expect(within(screen.getByRole('group', { name: 'Cards' })).getAllByRole('option')).toHaveLength(2)
})

test('verify clearing a search goes straight back to the history, with no skeleton', async () => {
	recordHistory()
	mockSearch()
	const { input } = renderPalette()
	// named for the history until something is typed
	const listbox = screen.getByRole('listbox', { name: 'Recently viewed' })

	fireEvent.change(input, { target: { value: 'dark magi' } })
	await screen.findByRole('group', { name: 'Cards' })
	fireEvent.change(input, { target: { value: '' } })

	expect(listbox).toHaveAttribute('aria-busy', 'false')
	expect(listbox.querySelector('.search-palette__skeleton')).toBeNull()
	expect(screen.getByRole('group', { name: 'Today' })).toBeInTheDocument()
	// the first recent is highlighted again, as when search opens
	expect(input).toHaveAttribute('aria-activedescendant', expect.stringContaining('recent-card'))
})

test('verify phones get the list only, with an inline peek instead of the preview column', async () => {
	mockPhone(true)
	mockSearch()
	const { input } = renderPalette()

	fireEvent.change(input, { target: { value: 'dark magi' } })
	await screen.findByRole('group', { name: 'Cards' })

	expect(screen.queryByRole('complementary', { name: 'Card preview' })).not.toBeInTheDocument()

	const peek = screen.getByRole('button', { name: 'Preview Dark Magician Girl' })
	expect(peek).toHaveAttribute('aria-expanded', 'false')
	fireEvent.click(peek)

	expect(peek).toHaveAttribute('aria-expanded', 'true')
	expect(screen.getByText(/Gains 300 ATK/)).toBeInTheDocument()
	expect(screen.getByRole('button', { name: 'Close search' })).toBeInTheDocument()
})

test('verify an open peek closes when the window widens to the desktop layout', async () => {
	mockPhone(true)
	mockSearch()
	const { input } = renderPalette()

	fireEvent.change(input, { target: { value: 'dark magi' } })
	await screen.findByRole('group', { name: 'Cards' })
	fireEvent.click(screen.getByRole('button', { name: 'Preview Dark Magician Girl' }))
	expect(screen.getByText(/Gains 300 ATK/)).toBeInTheDocument()

	resizeTo(false)

	// only the desktop preview column remains, showing the highlighted card
	expect(screen.queryByRole('button', { name: /^Preview/ })).not.toBeInTheDocument()
	expect(screen.queryByText(/Gains 300 ATK/)).not.toBeInTheDocument()
	expect(screen.getByRole('complementary', { name: 'Card preview' })).toBeInTheDocument()
})

test('verify the phone popup pads its list clear of the keyboard and toolbar', () => {
	mockPhone(true)
	jest.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800)
	const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0 })
	Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true })
	mockSearch()
	renderPalette()

	const popup = screen.getByRole('dialog', { name: 'Search' })
	expect(popup.style.getPropertyValue('--search-palette-covered')).toBe('0px')

	// keyboard and toolbar take the bottom 380px, and the browser nudges the visible area down
	viewport.height = 360
	viewport.offsetTop = 60
	act(() => {
		viewport.dispatchEvent(new Event('resize'))
	})

	expect(popup.style.getPropertyValue('--search-palette-covered')).toBe('380px')
	expect(popup.style.getPropertyValue('--search-palette-top')).toBe('60px')

	// desktop keeps its centred dialog
	resizeTo(false)
	expect(popup.style.getPropertyValue('--search-palette-covered')).toBe('')

	Object.defineProperty(window, 'visualViewport', { value: undefined, configurable: true })
})

test('verify drags on the phone popup only go to the results list when it can scroll', () => {
	mockPhone(true)
	mockSearch()
	const { input } = renderPalette()
	const list = screen.getByRole('listbox', { name: 'Search results' })
	const drag = (target: Element, fromY: number, toY: number) => {
		fireEvent.touchStart(target, { touches: [{ clientY: fromY }] })
		// fireEvent returns false when the drag was cancelled
		return fireEvent.touchMove(target, { touches: [{ clientY: toY }] })
	}

	// the search bar and a list too short to scroll can't pan the page
	expect(drag(input, 300, 200)).toBe(false)
	expect(drag(list, 300, 200)).toBe(false)

	// a list with more to show scrolls, until it reaches an end
	Object.defineProperties(list, { scrollHeight: { value: 1000 }, clientHeight: { value: 300 }, scrollTop: { value: 100, writable: true } })
	expect(drag(list, 300, 200)).toBe(true)
	expect(drag(list, 200, 300)).toBe(true)
	list.scrollTop = 0
	expect(drag(list, 200, 300)).toBe(false)
	list.scrollTop = 700
	expect(drag(list, 300, 200)).toBe(false)
})

test('verify drags on the desktop popup are left alone', () => {
	mockSearch()
	const { input } = renderPalette()

	fireEvent.touchStart(input, { touches: [{ clientY: 300 }] })
	expect(fireEvent.touchMove(input, { touches: [{ clientY: 200 }] })).toBe(true)
})
