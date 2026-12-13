import { render, screen, waitFor } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import CardInformation from '../CardInformation'
import MuiTheme from '../../MuiTheme'
import FetchHandler from '../../../helper/FetchHandler'
import { readRecentlyViewed, recordCardView } from '../../../helper/RecentlyViewed'

// skc-rcl pulls in esm only chart libraries
jest.mock('skc-rcl', () => ({
	CardImageRounded: () => null,
	YGOCard: () => null,
	ProductImage: () => null,
}))

// the page's lower sections aren't what these tests are about
jest.mock('../../card/suggestion/CardSuggestions', () => ({ __esModule: true, default: () => null }))
jest.mock('../../card/card-information/CardBanListInformation', () => ({ __esModule: true, default: () => null }))

// the page's requests never answer, so it stays in its loading state
jest.spyOn(FetchHandler, 'handleFetch').mockImplementation(() => new Promise(() => {}))

test('holds the at a glance rows with a skeleton instead of a zero count while the card loads', () => {
	render(
		<ThemeProvider theme={MuiTheme}>
			<MemoryRouter initialEntries={['/card/83461421']}>
				<Routes>
					<Route path='/card/:cardId' element={<CardInformation />} />
				</Routes>
			</MemoryRouter>
		</ThemeProvider>
	)

	expect(screen.getByText('At a glance')).toBeInTheDocument()
	expect(screen.getByTestId('card-glance-skeleton')).toHaveAttribute('aria-hidden', 'true')
	// the passcode until the card's name arrives
	expect(document.title).toBe('SKC - Card: 83461421')
	expect(screen.queryByText('Not printed yet')).not.toBeInTheDocument()
})

test('remembers the card as recently viewed once it loads', () => {
	localStorage.clear()
	jest.mocked(FetchHandler.handleFetch).mockImplementationOnce((_url, onSuccess) => {
		onSuccess({ cardID: '83461421', cardName: 'Pendulum Storm', cardColor: 'spell', cardEffect: '', foundIn: [], restrictedIn: { TCG: [], MD: [], DL: [] } })
		return new Promise(() => {})
	})

	render(
		<ThemeProvider theme={MuiTheme}>
			<MemoryRouter initialEntries={['/card/83461421']}>
				<Routes>
					<Route path='/card/:cardId' element={<CardInformation />} />
				</Routes>
			</MemoryRouter>
		</ThemeProvider>
	)

	expect(readRecentlyViewed()).toEqual([expect.objectContaining({ kind: 'card', id: '83461421', name: 'Pendulum Storm' })])
	expect(document.title).toBe('SKC - Card: Pendulum Storm')
})

test('coming back to the card shows it without fetching again, and moves it back to the top of the recents', async () => {
	localStorage.clear()
	const card = { cardID: '83461421', cardName: 'Pendulum Storm', cardColor: 'spell', cardEffect: '', foundIn: [], restrictedIn: { TCG: [], MD: [], DL: [] } }
	const handleFetch = jest.mocked(FetchHandler.handleFetch)
	handleFetch.mockClear()
	// the card answers, everything else fails - every section has settled
	handleFetch.mockImplementation((url, onSuccess) => {
		if (url.includes('83461421?allInfo')) {
			onSuccess(card)
			return Promise.resolve()
		}
		return Promise.reject(new Error('down'))
	})
	const renderCard = () =>
		render(
			<ThemeProvider theme={MuiTheme}>
				<MemoryRouter initialEntries={['/card/83461421']}>
					<Routes>
						<Route path='/card/:cardId' element={<CardInformation />} />
					</Routes>
				</MemoryRouter>
			</ThemeProvider>
		)

	const { unmount } = renderCard()
	await waitFor(() => expect(screen.queryByTestId('card-glance-skeleton')).not.toBeInTheDocument())
	// the card, its suggestions, support and similar cards, both formats' list dates and its mechanics
	expect(handleFetch).toHaveBeenCalledTimes(7)
	expect(handleFetch).toHaveBeenCalledWith(expect.stringMatching(/\/suggestions\/card\/83461421\/similar$/), expect.any(Function), false)
	await screen.findByText('Not tied to any archetype')
	// the mechanics request failed, so the beta group is left out
	expect(screen.queryByRole('heading', { name: 'Mechanics' })).not.toBeInTheDocument()
	unmount()

	// another card is opened, then the reader comes back
	recordCardView({ ...card, cardID: '89631139', cardName: 'Blue-Eyes White Dragon' } as YGOCard.Deets)
	renderCard()

	expect(screen.queryByTestId('card-glance-skeleton')).not.toBeInTheDocument()
	expect(handleFetch).toHaveBeenCalledTimes(7)
	expect(readRecentlyViewed()[0]).toEqual(expect.objectContaining({ id: '83461421' }))
})
