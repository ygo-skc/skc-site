import '../../../css/card/similar-cards.css'

import { FC, useId } from 'react'
import { Typography } from '@mui/material'

import CardTile, { CardTileSkeleton } from '../../util/CardTile'

// placeholder tiles while the cards load - wider than most sheets, so the strip is full when they arrive
const SKELETON_TILES = 8

type SimilarCardsProps = {
	// most alike first - undefined while loading, null if the request failed
	similar?: YGOCard.Deets[] | null
	name: string
}

/*
 * cards whose text reads like the card's, from the suggestion engine - a swipeable strip of the search popup's "Picked for you"
 * tiles under the suggestion columns. kept in the engine's order. a failure or no matches leaves it out
 */
const SimilarCards: FC<SimilarCardsProps> = ({ similar, name }) => {
	const headingId = useId()

	if (similar === null || similar?.length === 0) return null

	return (
		<section className='similar-cards' aria-labelledby={headingId} aria-busy={similar === undefined}>
			<div className='similar-cards__head'>
				<Typography variant='h6' component='h3' id={headingId} className='similar-cards__title'>
					Similar cards
				</Typography>
				<Typography variant='body2' className='similar-cards__rule'>
					{`Cards whose text reads like ${name}'s`}
				</Typography>
			</div>

			{similar === undefined ? (
				<ul className='card-strip' data-testid='similar-cards-skeleton' aria-hidden='true'>
					{Array.from({ length: SKELETON_TILES }, (_, tile) => (
						<li key={tile}>
							<CardTileSkeleton />
						</li>
					))}
				</ul>
			) : (
				<ul className='card-strip'>
					{similar.map((card) => (
						<li key={card.cardID}>
							<CardTile card={card} to={`/card/${card.cardID}`} />
						</li>
					))}
				</ul>
			)}
		</section>
	)
}

export default SimilarCards
