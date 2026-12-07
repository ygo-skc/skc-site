import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

import ArchetypeChip from '../ArchetypeChip'

test('links to the archetype page by its exact name, the chevron hidden from screen readers', () => {
	render(
		<MemoryRouter>
			<ArchetypeChip archetype='Evil★Twin' />
		</MemoryRouter>
	)

	const link = screen.getByRole('link', { name: 'Evil★Twin' })
	expect(link).toHaveAttribute('href', '/archetype/Evil%E2%98%85Twin')
	expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
})
