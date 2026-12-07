import { fireEvent, render, screen } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'
import { MemoryRouter } from 'react-router-dom'

import CardInformationHeader from '../CardInformationHeader'
import MuiTheme from '../../../MuiTheme'

// skc-rcl pulls in esm only chart libraries
jest.mock('skc-rcl', () => ({
	CardImageRounded: () => null,
	YGOCard: ({ cardName }: { cardName: string }) => <div data-testid='ygo-card'>{cardName}</div>,
}))

const uria = {
	cardID: '06007213',
	cardName: 'Uria, Lord of Searing Flames',
	cardColor: 'Effect',
	cardAttribute: 'Fire',
	cardEffect: '',
	monsterAssociation: { level: 10 },
} as unknown as YGOCard.Deets

const product = (productId: string, productName: string, productReleaseDate: string, rarities: string[]) =>
	({ productId, productName, productLocale: 'en', productReleaseDate, productContent: [{ productPosition: '001', rarities }] } as unknown as YGOProduct.Info)

const renderHeader = (props: Partial<Parameters<typeof CardInformationHeader>[0]> = {}) =>
	render(
		<ThemeProvider theme={MuiTheme}>
			<MemoryRouter>
				<CardInformationHeader
					card={uria}
					isFetchingCardData={false}
					productInfo={[product('MZMU', 'Maze of Muertos', '2026-02-20', ['Starlight Rare']), product('SOI', 'Shadow of Infinity', '2006-02-18', ['Ultra Rare'])]}
					restrictionInfo={{ TCG: [], MD: [], DL: [] }}
					banListDates={{}}
					archetypes={new Set(['Uria, Lord of Searing Flames'])}
					isFetchingArchetypes={false}
					{...props}
				/>
			</MemoryRouter>
		</ThemeProvider>
	)

test('shows the card beside its name and printing history', () => {
	renderHeader()

	expect(screen.getByRole('heading', { level: 1, name: 'Uria, Lord of Searing Flames' })).toBeInTheDocument()
	// "Ban lists" is the sheet further down the page
	expect(screen.getByRole('heading', { level: 2, name: 'Ban status' })).toBeInTheDocument()
	expect(screen.getByTestId('ygo-card')).toHaveTextContent('Uria, Lord of Searing Flames')
	expect(screen.getByText('2 in 2 products')).toBeInTheDocument()
	expect(screen.getByText('First printed').parentElement).toHaveTextContent('Feb 18, 2006 · Shadow of Infinity')
	expect(screen.getByText('Last printed').parentElement).toHaveTextContent('Feb 20, 2026 · Maze of Muertos')
})

test('puts Copy passcode after the name, on its line', () => {
	renderHeader()

	const name = screen.getByRole('heading', { level: 1 })
	const copy = screen.getByRole('button', { name: 'Copy passcode' })
	expect(name.parentElement).toBe(copy.parentElement)
	expect(name.compareDocumentPosition(copy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('without the list dates, reads a format by the newest list the card was on', () => {
	renderHeader({ restrictionInfo: { TCG: [{ banListDate: '2016-08-29', cardID: '06007213', banStatus: 'Forbidden' }], MD: [], DL: [] } })

	expect(screen.getByText('TCG').parentElement).toHaveTextContent('Forbidden on the Aug 29, 2016 list1 list')
	expect(screen.getByText('Master Duel').parentElement).toHaveTextContent('Unlimitednot on a list')
	expect(screen.queryByText('Duel Links')).not.toBeInTheDocument()
})

test('with the list dates, says where the card stands now', () => {
	const status = (banListDate: string, banStatus: string) => ({ banListDate, cardID: '06007213', banStatus })
	renderHeader({
		restrictionInfo: { TCG: [status('2016-08-29', 'Forbidden')], MD: [status('2026-10-01', 'Semi Limited')], DL: [] },
		banListDates: { TCG: ['2026-10-19', '2016-11-14', '2016-08-29', '2015-11-09'], MD: ['2026-10-01', '2022-01-19'] },
	})

	// off the TCG list since the list after its last one, still on Master Duel's current one
	expect(screen.getByText('TCG').parentElement).toHaveTextContent('Unlimitedoff the list since Nov 14, 2016 · 1 list')
	expect(screen.getByText('Master Duel').parentElement).toHaveTextContent('Semi-Limitedon the current list · 1 list')
})

test('with the list dates, a format the card was never on says how far back they reach', () => {
	renderHeader({ banListDates: { TCG: ['2026-10-19', '2015-11-09'], MD: ['2026-10-01', '2022-01-19'] } })

	expect(screen.getByText('TCG').parentElement).toHaveTextContent('Unlimitednot on a list since Nov 2015')
	expect(screen.getByText('Master Duel').parentElement).toHaveTextContent('Unlimitednot on a list since Jan 2022')
})

test("shows each format's status as a tinted chip", () => {
	renderHeader({ restrictionInfo: { TCG: [{ banListDate: '2016-08-29', cardID: '06007213', banStatus: 'Forbidden' }], MD: [], DL: [] } })

	expect(screen.getByText('Forbidden').closest('.ban-status-chip')).toHaveClass('ban-status--forbidden')
	expect(screen.getByText('Unlimited').closest('.ban-status-chip')).toHaveClass('ban-status--unlimited')
})

test('links each archetype to its page', () => {
	renderHeader()
	// the name is encoded, so commas and spaces survive the trip
	expect(screen.getByRole('link', { name: 'Uria, Lord of Searing Flames' })).toHaveAttribute('href', '/archetype/Uria%2C%20Lord%20of%20Searing%20Flames')
})

test('says when a card is in no archetype', () => {
	renderHeader({ archetypes: new Set() })
	expect(screen.getByText('Not tied to any archetype')).toBeInTheDocument()
})

test('copies the passcode and says so', async () => {
	const writeText = jest.fn().mockResolvedValue(undefined)
	Object.assign(navigator, { clipboard: { writeText } })
	renderHeader()

	fireEvent.click(screen.getByRole('button', { name: 'Copy passcode' }))

	expect(writeText).toHaveBeenCalledWith('06007213')
	expect(await screen.findByText('Passcode copied')).toHaveAttribute('role', 'status')
})

test('has no last printed row when every printing is in one product', () => {
	renderHeader({ productInfo: [product('MZMU', 'Maze of Muertos', '2026-02-20', ['Starlight Rare']), product('MZMU', 'Maze of Muertos', '2026-02-20', ['Rare'])] })

	expect(screen.getByText('2 in 1 product')).toBeInTheDocument()
	expect(screen.getByText('First printed')).toBeInTheDocument()
	expect(screen.queryByText('Last printed')).not.toBeInTheDocument()
})

test('calls a printing that has not come out yet upcoming, counting the days to it', () => {
	const next = new Date()
	next.setDate(next.getDate() + 30)
	const nextDate = [next.getFullYear(), String(next.getMonth() + 1).padStart(2, '0'), String(next.getDate()).padStart(2, '0')].join('-')
	renderHeader({ productInfo: [product('SOI', 'Shadow of Infinity', '2006-02-18', ['Ultra Rare']), product('NEXT', 'Next Set', nextDate, ['Rare'])] })

	expect(screen.queryByText('Last printed')).not.toBeInTheDocument()
	expect(screen.getByText('Upcoming printing').parentElement).toHaveTextContent('in 30 days')
})

test('copying without a clipboard does nothing rather than throwing', () => {
	Object.assign(navigator, { clipboard: undefined })
	renderHeader()

	fireEvent.click(screen.getByRole('button', { name: 'Copy passcode' }))

	expect(screen.getByRole('status')).toHaveTextContent('')
})

test('a refused copy says nothing', async () => {
	Object.assign(navigator, { clipboard: { writeText: jest.fn().mockRejectedValue(new Error('denied')) } })
	renderHeader()

	fireEvent.click(screen.getByRole('button', { name: 'Copy passcode' }))
	await Promise.resolve()

	expect(screen.getByRole('status')).toHaveTextContent('')
})
