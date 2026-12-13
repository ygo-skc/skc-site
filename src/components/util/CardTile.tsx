import '../../css/util/card-tile.css'

import { FC, HTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Typography } from '@mui/material'

import CardFrameRing from './CardFrameRing'

type CardTileProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
	card: Pick<YGOCard.Deets, 'cardID' | 'cardName' | 'cardColor'>
	// a link to open, or nothing when the caller handles the tile (the search popup's options)
	to?: string
	// extra, usually visually hidden, content after the name
	children?: ReactNode
}

/*
 * a card's art in its frame ring over a two-line name - the search popup's "Picked for you" and the card page's similar cards.
 * a link with `to`, otherwise a div the caller gives its role and handlers. strips of them sit in a `card-strip`
 */
const CardTile: FC<CardTileProps> = ({ card, to, className, children, ...rest }) => {
	const content = (
		<>
			<CardFrameRing cardColor={card.cardColor}>
				<img className='card-tile__art' src={`https://images.thesupremekingscastle.com/cards/tn/${card.cardID}.jpg`} alt='' loading='lazy' />
			</CardFrameRing>
			<Typography variant='body2' component='span' className='card-tile__name'>
				{card.cardName}
			</Typography>
			{children}
		</>
	)
	const classes = className ? `card-tile ${className}` : 'card-tile'

	return to ? (
		<Link to={to} className={classes} {...rest}>
			{content}
		</Link>
	) : (
		<div className={classes} {...rest}>
			{content}
		</div>
	)
}

// a tile's placeholder - a ringed art's size over the name's two lines, so a strip doesn't move when its cards arrive
export const CardTileSkeleton: FC = () => (
	<div className='card-tile card-tile--skeleton'>
		<span className='card-tile__art' />
		{/* in the name's type, so it takes the same two lines */}
		<Typography variant='body2' component='span' className='card-tile__lines'>
			<span />
		</Typography>
	</div>
)

export default CardTile
