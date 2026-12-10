import '../../../css/card/card-mechanics.css'

import { FC, Fragment, ReactElement, ReactNode } from 'react'
import { Chip, IconButton, Skeleton, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import BlockIcon from '@mui/icons-material/Block'

import { useHistoryEntryState } from '../../util/useHistoryEntry'
import { CardMechanics, EXTRA_DECK_TYPES, frequencyLabel, hasNoEffects, MechanicsEffect, splitBullets, splitMaterials, tagLabel } from './cardMechanics'

// 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th, 21st
const ordinal = (n: number) => {
	const teen = n % 100 >= 11 && n % 100 <= 13
	return `${n}${teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`
}

// the rows the Effects row decides, hung off it with tree lines (card-mechanics.css)
const PARENT = 'card-mechanics__parent'
const CHILD = 'card-mechanics__child'

const NOTE = 'Mechanics and effect tags are read from the card text automatically. The tagging keeps improving, so for now a tag may be missing or off.'

type RowProps = { label: string; children: ReactNode; aside?: ReactNode; className?: string }

// the header's grouped-list row (card-information-header.css), with room for chips and lists in the value
const Row: FC<RowProps> = ({ label, children, aside, className = '' }) => (
	<li className={`card-info-header__row ${className}`}>
		<Typography variant='body2' component='span' className='card-info-header__label'>
			{label}
		</Typography>
		<Typography variant='body2' component='div' className='card-info-header__value card-mechanics__value'>
			{children}
		</Typography>
		{aside !== undefined && (
			<Typography variant='body2' component='span' className='card-info-header__aside'>
				{aside}
			</Typography>
		)}
	</li>
)

const Chips: FC<{ labels: string[]; className?: string; icon?: ReactElement }> = ({ labels, className, icon }) => (
	<ul className='card-mechanics__chips'>
		{labels.map((label) => (
			<li key={label}>
				<Chip label={label} className={className} icon={icon} />
			</li>
		))}
	</ul>
)

// the material line as white tokens in a purple capsule joined by "+", like Card Browse's criteria groups
const Materials: FC<{ materials: string }> = ({ materials }) => (
	<span className='card-mechanics__materials'>
		{splitMaterials(materials).map((material, i) => (
			<Fragment key={material + i}>
				{i !== 0 && (
					<Typography variant='body2' component='span' className='card-mechanics__plus'>
						+
					</Typography>
				)}
				<Chip label={material} className='card-mechanics__material' />
			</Fragment>
		))}
	</span>
)

const EffectText: FC<{ text: string }> = ({ text }) => {
	const { head, items } = splitBullets(text)
	return (
		<>
			{head}
			{items.length !== 0 && (
				<ul className='card-mechanics__bullets'>
					{items.map((item) => (
						<li key={item}>{item}</li>
					))}
				</ul>
			)}
		</>
	)
}

const TagRow: FC<{ label: string; tags?: string[] }> = ({ label, tags = [] }) =>
	tags.length === 0 ? null : (
		<Row label={label} className={CHILD}>
			<Chips labels={tags.map(tagLabel)} />
		</Row>
	)

const StopsRow: FC<{ counters?: string[] }> = ({ counters = [] }) =>
	counters.length === 0 ? null : (
		<Row label='Stops' className={CHILD}>
			<Chips labels={counters.map(tagLabel)} icon={<BlockIcon />} />
		</Row>
	)

// the engine's card-wide sums - the tags every effect brings, those only a "choose 1" option brings, and what the card stops
const CardRows: FC<{ mechanics: CardMechanics }> = ({ mechanics }) => {
	const always = mechanics.doesAll ?? []
	return (
		<>
			<TagRow label='Tags' tags={always} />
			<TagRow label='By choice' tags={(mechanics.doesAny ?? []).filter((tag) => !always.includes(tag))} />
			<StopsRow counters={mechanics.counters} />
		</>
	)
}

// one effect as the engine tags it - its text, options (each with its own tags), limit, tags and what it stops
const EffectRows: FC<{ effect: MechanicsEffect }> = ({ effect }) => (
	<>
		<Row label='Text' className={`${CHILD} card-mechanics__text-row`}>
			<EffectText text={effect.text} />
		</Row>
		{(effect.modes ?? []).length !== 0 && (
			<Row label='Choose 1' className={CHILD}>
				<ol className='card-mechanics__modes'>
					{effect.modes?.map((mode) => (
						<li key={mode.text}>
							{mode.text}
							<Chips labels={(mode.tags ?? []).map(tagLabel)} />
						</li>
					))}
				</ol>
			</Row>
		)}
		{effect.frequency && (
			<Row label='Frequency' className={CHILD}>
				<Chips labels={[frequencyLabel(effect.frequency)]} />
			</Row>
		)}
		<TagRow label='Tags' tags={effect.tags} />
		<StopsRow counters={effect.counters} />
	</>
)

const Heading: FC = () => (
	<div className='card-mechanics__heading'>
		<Typography variant='subtitle1' component='h2'>
			Mechanics
		</Typography>
		<Chip label='Beta' className='card-mechanics__beta' />
		<Tooltip title={NOTE} enterTouchDelay={0} describeChild>
			<IconButton className='card-mechanics__info' aria-label='About mechanics'>
				<InfoOutlinedIcon />
			</IconButton>
		</Tooltip>
	</div>
)

/*
 * beta: the suggestion engine's breakdown of the card's text as a group in the header's At a glance tile - materials and summoning
 * requirements, then the whole card's tags, choice tags and stops, or one effect picked in the switcher (kept per history entry) with its
 * text, options, frequency, tags and stops. undefined while loading; null when the request failed, so the group stays out of the way
 */
const CardMechanicsGroup: FC<{ mechanics: CardMechanics | null | undefined }> = ({ mechanics }) => {
	const [picked, setPicked] = useHistoryEntryState('card-mechanics-effect', 'all')

	if (mechanics === null) return null

	if (mechanics === undefined)
		return (
			<>
				<Heading />
				<ul className='card-info-header__group' aria-hidden='true' data-testid='card-mechanics-skeleton'>
					{['Effects', 'Tags', 'Stops'].map((label) => (
						<Row key={label} label={label}>
							<Skeleton variant='rounded' className='card-info-header__chip-skeleton'>
								<Chip label='Special Summons' />
							</Skeleton>
						</Row>
					))}
				</ul>
			</>
		)

	const effects = hasNoEffects(mechanics) ? [] : mechanics.effects ?? []
	const index = Number(picked)
	// a one-effect card shows its effect as if it were picked - its text and options under the rows
	const effect = effects.length === 1 ? effects[0] : picked !== 'all' && index < effects.length ? effects[index] : undefined
	const conditions = mechanics.summonConditions ?? []

	return (
		<>
			<Heading />
			<ul className='card-info-header__group'>
				{mechanics.materials && (
					<Row label='Materials' aside={EXTRA_DECK_TYPES.has(mechanics.type) ? mechanics.type : undefined}>
						<Materials materials={mechanics.materials} />
					</Row>
				)}
				{conditions.length !== 0 && (
					<Row label='Summoning requirements'>
						{/* each condition as the card words it, over its own tags */}
						<ul className='card-mechanics__conditions'>
							{conditions.map((condition) => (
								<li key={condition.text}>
									{condition.text}
									<Chips labels={(condition.tags ?? []).map(tagLabel)} />
								</li>
							))}
						</ul>
					</Row>
				)}

				{effects.length === 0 && <Row label='Effects'>Card has no effects</Row>}
				{effects.length === 1 && (
					<Row label='Effects' className={PARENT}>
						1 effect
					</Row>
				)}
				{effects.length > 1 && (
					<Row label='Effects' className={PARENT}>
						<ToggleButtonGroup
							className='card-mechanics__switch'
							exclusive
							aria-label='Effects'
							value={effect === undefined ? 'all' : picked}
							onChange={(_, value: string | null) => value !== null && setPicked(value)}
						>
							<ToggleButton value='all' className='card-mechanics__switch-option'>
								Whole card
							</ToggleButton>
							{effects.map((_, i) => (
								<ToggleButton key={i} value={String(i)} className='card-mechanics__switch-option' aria-label={`${ordinal(i + 1)} effect`}>
									{ordinal(i + 1)}
								</ToggleButton>
							))}
						</ToggleButtonGroup>
					</Row>
				)}

				{effect === undefined ? effects.length !== 0 && <CardRows mechanics={mechanics} /> : <EffectRows effect={effect} />}
			</ul>
		</>
	)
}

export default CardMechanicsGroup
