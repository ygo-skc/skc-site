import { FC } from 'react'
import { Skeleton, Typography } from '@mui/material'

import { ArchetypeStats } from './archetypeStats'

type ArchetypeHeaderProps = {
	name: string
	stats?: ArchetypeStats
}

// the totals as a sum - monsters + Spells + Traps = cards, each label singular for one
const TOTALS = [
	{ one: 'monster', many: 'monsters', key: 'monsters' },
	{ one: 'Spell', many: 'Spells', key: 'spells', operator: '+' },
	{ one: 'Trap', many: 'Traps', key: 'traps', operator: '+' },
	{ one: 'card', many: 'cards', key: 'cards', operator: '=' },
] as const

/*
 * white sheet: the archetype's name in purple (from the URL, so it shows before the answer), then its totals as a sum
 */
const ArchetypeHeader: FC<ArchetypeHeaderProps> = ({ name, stats }) => (
	<header className='archetype-header' aria-busy={!stats}>
		<Typography variant='h1' className='archetype-header__name'>
			<Typography variant='inherit' component='span' className='archetype-header__archetype'>
				{name}
			</Typography>{' '}
			archetype
		</Typography>

		{/* the labels show while loading too, so the sum holds its width */}
		<ul className='archetype-header__totals' aria-label='Totals'>
			{TOTALS.map(({ one, many, key, ...total }) => (
				<li key={key} aria-hidden={stats ? undefined : 'true'}>
					{'operator' in total && (
						<Typography variant='h2' component='span' className='archetype-header__operator'>
							{total.operator}
						</Typography>
					)}
					<span className='archetype-header__total'>
						<Typography variant='h2' component='span' className='archetype-header__total-value'>
							{stats ? stats[key].toLocaleString() : <Skeleton width='3ch' />}
						</Typography>
						<Typography variant='body2' component='span' className='archetype-header__total-label'>
							{stats?.[key] === 1 ? one : many}
						</Typography>
					</span>
				</li>
			))}
		</ul>
	</header>
)

export default ArchetypeHeader
