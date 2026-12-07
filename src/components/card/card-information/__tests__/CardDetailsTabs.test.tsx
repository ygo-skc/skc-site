import { fireEvent, render, screen } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'
import { MemoryRouter } from 'react-router-dom'

import CardDetailsTabs from '../CardDetailsTabs'
import MuiTheme from '../../../MuiTheme'

const panels = [
	{ id: 'suggestions', label: 'Suggestions', content: <p>suggestion columns</p> },
	{ id: 'releases', label: 'Releases', content: <p>release rows</p> },
	{ id: 'ban-lists', label: 'Ban lists', content: <p>ban list columns</p> },
]

const renderTabs = () =>
	render(
		<ThemeProvider theme={MuiTheme}>
			<MemoryRouter>
				<CardDetailsTabs panels={panels} />
			</MemoryRouter>
		</ThemeProvider>
	)

test('opens on suggestions and shows only the picked tab', () => {
	renderTabs()

	expect(screen.getByRole('tab', { name: 'Suggestions' })).toHaveAttribute('aria-selected', 'true')
	expect(screen.getByRole('tabpanel', { name: 'Suggestions' })).toHaveTextContent('suggestion columns')
	expect(screen.queryByText('release rows')).not.toBeInTheDocument()
	// a tab stop, so the keyboard reaches a panel with nothing focusable in it
	expect(screen.getByRole('tabpanel')).toHaveAttribute('tabindex', '0')
})

test('a tab switches the section, and the pick is kept when coming back to the page', () => {
	const { unmount } = renderTabs()

	fireEvent.click(screen.getByRole('tab', { name: 'Ban lists' }))
	expect(screen.getByRole('tab', { name: 'Ban lists' })).toHaveAttribute('aria-selected', 'true')
	expect(screen.getByRole('tabpanel', { name: 'Ban lists' })).toHaveTextContent('ban list columns')
	expect(screen.queryByText('suggestion columns')).not.toBeInTheDocument()

	// the same history entry mounts again
	unmount()
	renderTabs()
	expect(screen.getByRole('tabpanel', { name: 'Ban lists' })).toHaveTextContent('ban list columns')
})
