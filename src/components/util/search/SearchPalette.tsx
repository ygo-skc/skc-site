import '../../../css/util/search-palette.css'
import '../../../css/util/archetype-chip.css'

import { CSSProperties, KeyboardEvent, MouseEvent, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { generatePath, Link, useNavigate } from 'react-router-dom'
import { Button, Chip, Dialog, IconButton, InputBase, Typography, useMediaQuery, useTheme } from '@mui/material'
import SearchIcon from '@mui/icons-material/Search'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import HistoryIcon from '@mui/icons-material/History'
import CloudOffIcon from '@mui/icons-material/CloudOff'
import RefreshIcon from '@mui/icons-material/Refresh'
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded'
import axios from 'axios'
import { decodeHTML } from 'entities'
import { ProductImage, YGOCardPreview } from 'skc-rcl'

import FetchHandler from '../../../helper/FetchHandler'
import * as DownstreamServices from '../../../helper/DownstreamServices'
import AppRoutes from '../../../helper/AppRoutes'
import { clearRecentlyViewed, groupRecentlyViewed, readRecentlyViewed, RecentlyViewedItem, RecentProduct } from '../../../helper/RecentlyViewed'
import useVisualViewport from './useVisualViewport'
import usePreventPagePan from './usePreventPagePan'
import useRecentSuggestions from './useRecentSuggestions'
import { pickArchetypes, pickSuggestions } from './pickSuggestions'
import CardFrameRing from '../CardFrameRing'
import highlight from './highlight'

// gives the api a moment between keystrokes rather than firing a request per letter
const SEARCH_DELAY_MS = 150

// widths of the placeholder name lines, so the skeleton doesn't look like a ruled block
const SKELETON_WIDTHS = [62, 48, 70, 55, 40]

// placeholder tiles while the picks load - about a strip's width, so the history below doesn't move when they arrive
const PICK_SKELETONS = 6

// placeholder archetype chips, sized by names of a typical length (hidden)
const ARCHETYPE_SKELETONS = ['Dark Magician', 'Blue-Eyes', 'Magician of Black Chaos', 'Archfiend']

// the width of the fade at the strip's end (search-palette.css)
const PICK_FADE = 32

// a card from the search or the history, a product from the history, or a picked archetype - time is when a recent one was viewed,
// reason why a picked card or archetype was suggested
type Option = { id: string; time?: string; reason?: string } & (
	| { card: YGOCard.Deets; product?: never; archetype?: never }
	| { product: RecentProduct; card?: never; archetype?: never }
	| { archetype: string; card?: never; product?: never }
)

// archetype names are case-sensitive, so they go in the path exactly as the suggestions give them (as ArchetypeChip does)
const archetypePath = (archetype: string) => `/archetype/${encodeURIComponent(archetype)}`

// the api sends effects with html entities (bullets, quotes) - the preview renders text as is
const previewCard = (card: YGOCard.Deets): YGOCard.Deets => ({ ...card, cardEffect: decodeHTML(card.cardEffect) })

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)

type SearchPaletteProps = {
	open: boolean
	onClose: () => void
}

/*
 * Site wide search - cards by name or passcode. Before anything is typed it shows the cards and products viewed lately on this
 * device, under day headings. Desktop previews the highlighted card beside the list; phones go full screen with an
 * inline peek per card instead
 */
export default function SearchPalette({ open, onClose }: SearchPaletteProps) {
	const navigate = useNavigate()
	const isPhone = useMediaQuery(useTheme().breakpoints.down('md'), { noSsr: true })
	const listboxId = useId()
	const historyId = `${listboxId}-history`
	const picksId = `${listboxId}-picks`
	const picksTitleId = `${listboxId}-picks-title`
	const archetypesId = `${listboxId}-archetypes`
	const archetypesTitleId = `${listboxId}-archetypes-title`
	// on phones the popup runs down behind the keyboard and toolbar, with the list padded so its last rows can scroll clear of them
	const visibleArea = useVisualViewport(open && isPhone)
	const listRef = useRef<HTMLUListElement>(null)
	const inputRef = useRef<HTMLInputElement>(null)
	usePreventPagePan(open && isPhone, listRef)

	const [query, setQuery] = useState('')
	const [cards, setCards] = useState<YGOCard.Deets[]>([])
	// the term the current cards belong to - when it trails the query, the cards are stale and the skeleton shows instead
	const [resultsTerm, setResultsTerm] = useState('')
	const [activeIndex, setActiveIndex] = useState(0)
	const [peekedId, setPeekedId] = useState<string>()
	const [recents, setRecents] = useState<RecentlyViewedItem[]>([])

	// the history is read each time search opens, during render so the first frame already has it
	const [wasOpen, setWasOpen] = useState(false)
	if (open !== wasOpen) {
		setWasOpen(open)
		if (open) setRecents(readRecentlyViewed())
	}

	// asked for as search opens, built from the latest cards in the history
	const suggested = useRecentSuggestions(open, recents)

	useEffect(() => {
		// an empty search shows the history instead, so the last cards can stay - they're only shown again for their own term
		const term = query.trim()
		if (term === '') return

		// passcodes are all digits, so those also search by id
		const searchQuery = /^\d+$/.test(term) ? `cName=${term}&cId=${term}` : `cName=${encodeURIComponent(term)}`
		const fetchToken = axios.CancelToken.source()

		const timer = setTimeout(() => {
			FetchHandler.handleFetch<YGOCard.Deets[]>(
				`${DownstreamServices.SKC_API_ENDPOINTS.search}?limit=10&${searchQuery}`,
				(json) => {
					setCards(json)
					setResultsTerm(term)
				},
				false,
				fetchToken
			)?.catch((err) => {
				if (!axios.isCancel(err)) {
					setCards([])
					setResultsTerm(term)
				}
			})
		}, SEARCH_DELAY_MS)

		return () => {
			clearTimeout(timer)
			fetchToken.cancel()
		}
	}, [query])

	// the history is for an empty search - once typing starts the list is all cards
	const isEmpty = query.trim() === ''
	const isLoading = !isEmpty && query.trim() !== resultsTerm

	// stale cards aren't offered while the next ones load - the skeleton holds their place
	const groups: { name: string; key: string; options: Option[] }[] = useMemo(() => {
		if (isEmpty) {
			return groupRecentlyViewed(recents).map((day, index) => ({
				name: day.label,
				key: `recent-${index}`,
				options: day.items.map(
					({ item, time }): Option =>
						item.kind === 'card' ? { id: `${listboxId}-recent-card-${item.id}`, card: item.card, time } : { id: `${listboxId}-recent-product-${item.id}`, product: item, time }
				),
			}))
		}

		return isLoading || cards.length === 0 ? [] : [{ name: 'Cards', key: 'cards', options: cards.map((card) => ({ id: `${listboxId}-card-${card.cardID}`, card })) }]
	}, [isEmpty, recents, isLoading, cards, listboxId])

	// cards and archetypes suggested from the history, in rows over it - only while nothing is typed
	const cardPicks: Option[] = useMemo(
		() => (isEmpty ? pickSuggestions(suggested.answer, recents).map(({ card, reason }) => ({ id: `${listboxId}-pick-${card.cardID}`, card, reason })) : []),
		[isEmpty, suggested.answer, recents, listboxId]
	)
	const archetypePicks: Option[] = useMemo(
		() => (isEmpty ? pickArchetypes(suggested.answer).map(({ archetype, reason }) => ({ id: `${listboxId}-archetype-${encodeURIComponent(archetype)}`, archetype, reason })) : []),
		[isEmpty, suggested.answer, listboxId]
	)
	const picks = useMemo(() => [...cardPicks, ...archetypePicks], [cardPicks, archetypePicks])
	// the picks' sideways rows - the cards' strip, then the archetype chips - as index ranges, empty rows left out
	const pickRows = useMemo(
		() =>
			[cardPicks.length, archetypePicks.length]
				.map((length, row, lengths) => {
					const start = lengths.slice(0, row).reduce((total, count) => total + count, 0)
					return { start, end: start + length }
				})
				.filter(({ start, end }) => end > start),
		[cardPicks.length, archetypePicks.length]
	)
	const showPicks = isEmpty && (picks.length !== 0 || suggested.isLoading || suggested.failed)

	// the picks come first, so one index runs across the strip and the list
	const listOptions = useMemo(() => groups.flatMap((group) => group.options), [groups])
	const options = useMemo(() => [...picks, ...listOptions], [picks, listOptions])
	const hasHistory = isEmpty && recents.length !== 0

	// a new list starts on its first card or product, under the picks. Adjusted during render, so the old row is never highlighted in the new list.
	// Picks arriving after the list shows push the highlight along with its row, so it doesn't jump off the row the reader is on
	const [listed, setListed] = useState<{ options: Option[]; pickCount: number }>()
	if (listed?.options !== listOptions) {
		setListed({ options: listOptions, pickCount: picks.length })
		setActiveIndex(picks.length)
		setPeekedId(undefined)
	} else if (listed.pickCount !== picks.length) {
		setListed({ options: listOptions, pickCount: picks.length })
		setActiveIndex(activeIndex >= listed.pickCount ? activeIndex - listed.pickCount + picks.length : Math.min(activeIndex, Math.max(picks.length - 1, 0)))
	}

	// a peek left open while the window was narrow shouldn't reappear if it narrows again later
	const [wasPhone, setWasPhone] = useState(isPhone)
	if (wasPhone !== isPhone) {
		setWasPhone(isPhone)
		if (!isPhone) setPeekedId(undefined)
	}

	const activeOption = options[activeIndex] as Option | undefined

	// set by the arrow keys, so a row picked by the mouse doesn't scroll the list under the pointer
	const scrollToActive = useRef(false)
	useEffect(() => {
		if (!scrollToActive.current) return
		scrollToActive.current = false

		const row = activeOption ? document.getElementById(activeOption.id) : null
		if (!row) return

		// a pick scrolls its row sideways, keeping clear of the fade at its end
		const strip = row.closest('.search-palette__strip, .search-palette__chips')
		if (strip) {
			const { left, right } = row.getBoundingClientRect()
			const view = strip.getBoundingClientRect()
			if (left < view.left) strip.scrollLeft -= view.left - left
			else if (right > view.right - PICK_FADE) strip.scrollLeft += right - view.right + PICK_FADE
			return
		}

		const list = listRef.current
		if (!list) return

		// the first row of a day brings its heading with it. scrolls only the list, so the page itself doesn't jump the way scrollIntoView can
		const group = row.closest('.search-palette__group')
		const top = (group?.querySelector('[role=option]') === row ? group : row).getBoundingClientRect().top
		const { bottom } = row.getBoundingClientRect()
		const view = list.getBoundingClientRect()
		if (top < view.top) list.scrollTop -= view.top - top
		else if (bottom > view.bottom) list.scrollTop += bottom - view.bottom
	}, [activeOption])

	// browsers send a mousemove when the list scrolls a row under a still pointer, so only a pointer that moved picks a row -
	// otherwise arrowing past the fold hands the highlight to whatever row lands under the mouse
	const pointer = useRef<{ x: number; y: number }>(undefined)
	const hover = (event: MouseEvent, index: number) => {
		const moved = pointer.current?.x !== event.clientX || pointer.current?.y !== event.clientY
		pointer.current = { x: event.clientX, y: event.clientY }
		if (moved && index !== activeIndex) setActiveIndex(index)
	}

	const choose = useCallback(
		(option: Option) => {
			navigate(
				option.card
					? generatePath(AppRoutes.Card, { cardId: option.card.cardID })
					: option.product
					? generatePath(AppRoutes.ProductInformation, { productId: option.product.id })
					: archetypePath(option.archetype)
			)
			onClose()
		},
		[navigate, onClose]
	)

	// where the reader left each row of picks, so coming back to it lands there again
	const leftAt = useRef<number[]>([])

	const handleKeyDown = useCallback(
		(event: KeyboardEvent<HTMLInputElement>) => {
			if (options.length === 0) return

			const row = pickRows.findIndex(({ start, end }) => activeIndex >= start && activeIndex < end)
			const into = (to: number) => Math.min(pickRows[to].start + (leftAt.current[to] ?? 0), pickRows[to].end - 1)
			const move = (index: number) => {
				event.preventDefault()
				scrollToActive.current = true
				if (row !== -1) leftAt.current[row] = activeIndex - pickRows[row].start
				setActiveIndex(index)
			}

			if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
				// the rows run sideways, ending at their first and last pick. elsewhere the keys are the field's (nothing's typed while the picks show)
				if (row !== -1) move(Math.min(Math.max(activeIndex + (event.key === 'ArrowRight' ? 1 : -1), pickRows[row].start), pickRows[row].end - 1))
			} else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
				const down = event.key === 'ArrowDown'
				if (row !== -1) {
					// down goes to the next row of picks, then into the history; up to the row above, and from the top round to the history's end
					if (down) move(row + 1 < pickRows.length ? into(row + 1) : Math.min(picks.length, options.length - 1))
					else move(row > 0 ? into(row - 1) : options.length - 1)
				} else {
					// the history leads back up (or wraps round) to where the reader left the picks
					const next = (activeIndex + (down ? 1 : -1) + options.length) % options.length
					move(next < picks.length ? into(down ? 0 : pickRows.length - 1) : next)
				}
			} else if (event.key === 'Enter' && activeOption !== undefined) {
				event.preventDefault()
				choose(activeOption)
			}
		},
		[options.length, pickRows, picks.length, activeIndex, activeOption, choose]
	)

	const handleExited = useCallback(() => setQuery(''), [])

	// the button goes as the picks load again, so focus returns to the field rather than dropping to the page
	const { retry: retrySuggestions } = suggested
	const retryPicks = useCallback(() => {
		retrySuggestions()
		inputRef.current?.focus()
	}, [retrySuggestions])

	const clearHistory = useCallback(() => {
		clearRecentlyViewed()
		setRecents([])
		// the button goes with the history, so focus returns to the field rather than dropping to the page
		inputRef.current?.focus()
	}, [])

	const renderOption = (option: Option, index: number) => {
		const isActive = index === activeIndex
		// the peek is the phone layout's preview - desktop has the preview column instead
		const isPeeked = isPhone && option.card !== undefined && option.card.cardID === peekedId
		const name = option.card ? option.card.cardName : option.product?.name ?? ''
		// monster type already says normal/effect/etc, so spells and traps fall back to their colour
		const sub = option.card
			? [...new Set([option.card.monsterType ?? option.card.cardColor, option.card.cardAttribute].filter(Boolean))].join(' · ')
			: [option.product?.productType, option.product?.productSubType].filter(Boolean).join(' · ')

		return (
			<li key={option.id} className={`search-palette__row${isPeeked ? ' search-palette__row--peeked' : ''}`} role='none'>
				<div
					id={option.id}
					role='option'
					aria-selected={isActive}
					// the highlighted name is split into marks, so the option is named from plain text
					aria-label={name}
					aria-describedby={option.time ? `${option.id}-sub ${option.id}-time` : `${option.id}-sub`}
					className='search-palette__option'
					onMouseMove={(event) => hover(event, index)}
					onClick={() => choose(option)}
				>
					{option.card ? (
						<CardFrameRing cardColor={option.card.cardColor}>
							<img className='search-palette__thumb' src={`https://images.thesupremekingscastle.com/cards/tn/${option.card.cardID}.jpg`} alt='' />
						</CardFrameRing>
					) : (
						// rcl's image falls back to a stock cover when a product has none
						<ProductImage className='search-palette__thumb search-palette__thumb--product' productID={option.product?.id ?? ''} size='tn' />
					)}
					<span className='search-palette__text'>
						<Typography variant='subtitle2' component='span' className='search-palette__name'>
							{highlight(name, query)}
						</Typography>
						<Typography id={`${option.id}-sub`} variant='body2' component='span' className='search-palette__sub'>
							{sub}
						</Typography>
					</span>
					{option.time && (
						<Typography id={`${option.id}-time`} variant='body2' component='span' className='search-palette__time'>
							{option.time}
						</Typography>
					)}
				</div>
				{isPhone && option.card && (
					<IconButton
						className='search-palette__peek'
						aria-label={`Preview ${option.card.cardName}`}
						aria-expanded={isPeeked}
						onClick={() => setPeekedId(isPeeked ? undefined : option.card.cardID)}
					>
						<ExpandMoreIcon />
					</IconButton>
				)}
				{isPeeked && option.card && (
					<div className='search-palette__peek-detail'>
						<YGOCardPreview card={previewCard(option.card)} />
						<Button className='search-palette__open' variant='contained' disableElevation onClick={() => choose(option)}>
							Open card
						</Button>
					</div>
				)}
			</li>
		)
	}

	// on phones a touch on a row of picks lets go of the field: iOS won't swipe the rows sideways while it's focused (even with no
	// keyboard up), and the keyboard closing as the reader turns to the picks is how Spotlight behaves
	const releaseField = isPhone ? () => inputRef.current?.blur() : undefined

	// a picked card as an art tile - the reason it was picked is read out with it, and shown in the preview
	const renderPick = (option: Option, index: number) => (
		<li key={option.id} role='none' className='search-palette__pick'>
			<div
				id={option.id}
				role='option'
				aria-selected={index === activeIndex}
				aria-label={option.card?.cardName}
				aria-describedby={`${option.id}-reason`}
				className='search-palette__tile'
				onMouseMove={(event) => hover(event, index)}
				onClick={() => choose(option)}
			>
				<CardFrameRing cardColor={option.card?.cardColor}>
					<img className='search-palette__thumb' src={`https://images.thesupremekingscastle.com/cards/tn/${option.card?.cardID}.jpg`} alt='' />
				</CardFrameRing>
				<Typography variant='body2' component='span' className='search-palette__tile-name' aria-hidden='true'>
					{option.card?.cardName}
				</Typography>
				<span id={`${option.id}-reason`} className='visually-hidden'>
					{option.reason}
				</span>
			</div>
		</li>
	)

	// a picked archetype as the site's archetype chip (grey capsule, muted chevron) - an option here rather than a link, so the chip is
	// only its look and the option carries the name and reason
	const renderArchetype = (option: Option, index: number) => (
		<li key={option.id} role='none' className='search-palette__pick'>
			<div
				id={option.id}
				role='option'
				aria-selected={index === activeIndex}
				aria-label={option.archetype}
				aria-describedby={`${option.id}-reason`}
				className='search-palette__archetype'
				onMouseMove={(event) => hover(event, index)}
				onClick={() => choose(option)}
			>
				<Chip
					aria-hidden='true'
					className='archetype-chip'
					label={
						<>
							{option.archetype}
							<ChevronRightRoundedIcon />
						</>
					}
				/>
				<span id={`${option.id}-reason`} className='visually-hidden'>
					{option.reason}
				</span>
			</div>
		</li>
	)

	return (
		<Dialog
			open={open}
			onClose={onClose}
			fullScreen={isPhone}
			maxWidth={false}
			className='search-palette-root'
			slotProps={{
				paper: {
					className: 'search-palette',
					'aria-label': 'Search',
					style: visibleArea && ({ '--search-palette-top': `${visibleArea.top}px`, '--search-palette-covered': `${visibleArea.covered}px` } as CSSProperties),
				},
				transition: { onExited: handleExited },
			}}
		>
			<div className='search-palette__bar'>
				<SearchIcon className='search-palette__icon' />
				<InputBase
					autoFocus
					inputRef={inputRef}
					className='search-palette__input'
					sx={{ typography: isPhone ? 'subtitle1' : 'h5', color: 'var(--capsule-text)' }}
					placeholder='Search cards by name or passcode'
					value={query}
					onChange={(event) => setQuery(event.target.value)}
					onKeyDown={handleKeyDown}
					slotProps={{
						input: {
							role: 'combobox',
							'aria-label': 'Search cards',
							'aria-expanded': true,
							'aria-controls': [cardPicks.length !== 0 && picksId, archetypePicks.length !== 0 && archetypesId, listboxId].filter(Boolean).join(' '),
							'aria-autocomplete': 'list',
							'aria-activedescendant': activeOption?.id,
							enterKeyHint: 'go',
						},
					}}
				/>
				{isPhone ? (
					<Button className='search-palette__close' onClick={onClose} aria-label='Close search'>
						Close
					</Button>
				) : (
					<Typography variant='caption' component='kbd' className='search-palette__key'>
						esc
					</Typography>
				)}
			</div>

			{/* nothing to preview (no history yet, no matches) - the list takes the whole width */}
			<div
				className={`search-palette__body${options.length === 0 ? ' search-palette__body--list-only' : ''}${hasHistory ? ' search-palette__body--history' : ''}${
					showPicks ? ' search-palette__body--picks' : ''
				}`}
			>
				{/* cards and archetypes suggested from the history, as rows above it - each its own listbox, since they run sideways */}
				{showPicks && (
					<section className='search-palette__picks' aria-labelledby={picksTitleId} aria-busy={suggested.isLoading}>
						<div className='search-palette__picks-head'>
							<Typography id={picksTitleId} variant='subtitle1' component='h2' className='search-palette__picks-title'>
								Picked for you
							</Typography>
							<Typography variant='body2' component='p' className='search-palette__picks-from'>
								Based on cards you viewed
							</Typography>
						</div>
						{picks.length !== 0 ? (
							<>
								{cardPicks.length !== 0 && (
									<ul id={picksId} role='listbox' aria-orientation='horizontal' aria-labelledby={picksTitleId} className='search-palette__strip' onTouchStart={releaseField}>
										{cardPicks.map((option, index) => renderPick(option, index))}
									</ul>
								)}
								{archetypePicks.length !== 0 && (
									<>
										<Typography id={archetypesTitleId} variant='subtitle2' component='h3' className='search-palette__archetypes-title'>
											Archetypes
										</Typography>
										<ul
											id={archetypesId}
											role='listbox'
											aria-orientation='horizontal'
											aria-labelledby={archetypesTitleId}
											className='search-palette__chips'
											onTouchStart={releaseField}
										>
											{archetypePicks.map((option, index) => renderArchetype(option, cardPicks.length + index))}
										</ul>
									</>
								)}
							</>
						) : (
							// placeholder tiles while the picks load. if they fail, a note takes their place over the tiles (hidden, still
							// holding the height) so nothing moves between loading, failing and trying again
							<div className='search-palette__picks-holder'>
								<div className={suggested.failed ? 'search-palette__picks-skeleton--hidden' : undefined} aria-hidden='true'>
									<div className='search-palette__strip'>
										{Array.from({ length: PICK_SKELETONS }, (_, index) => (
											<div key={index} className='search-palette__tile search-palette__tile--skeleton'>
												<span className='search-palette__thumb' />
												{/* in the name's type, so it takes the same two lines and the history doesn't move when the picks arrive */}
												<Typography variant='body2' component='span' className='search-palette__tile-lines'>
													<span />
												</Typography>
											</div>
										))}
									</div>
									{/* the archetype row's heading and chips - real ones with their text hidden, so they hold exactly the height */}
									<Typography variant='subtitle2' component='div' className='search-palette__archetypes-title search-palette__skeleton-text'>
										<span>Archetypes</span>
									</Typography>
									<div className='search-palette__chips'>
										{ARCHETYPE_SKELETONS.map((label) => (
											<Chip
												key={label}
												className='archetype-chip search-palette__chip-skeleton'
												label={
													<>
														{label}
														<ChevronRightRoundedIcon />
													</>
												}
											/>
										))}
									</div>
								</div>
								{suggested.failed && (
									<div className='search-palette__picks-failed'>
										<span className='search-palette__picks-failed-icon' aria-hidden='true'>
											<CloudOffIcon />
										</span>
										<span className='search-palette__picks-failed-text'>
											<Typography variant='subtitle2' component='p' className='search-palette__picks-failed-title'>
												Couldn’t load your picks
											</Typography>
											{!isPhone && (
												<Typography variant='body2' component='p' className='search-palette__picks-failed-why'>
													The suggestions service didn’t answer.
												</Typography>
											)}
										</span>
										<Button className='capsule-button search-palette__retry' startIcon={<RefreshIcon />} onClick={retryPicks}>
											Try again
										</Button>
									</div>
								)}
							</div>
						)}
						{/* there from the start, so the failure is read out when it lands */}
						<span role='status' className='visually-hidden'>
							{suggested.failed ? 'Couldn’t load your picks' : ''}
						</span>
					</section>
				)}
				{/* says whose list this is - outside the listbox, since a listbox can only hold options */}
				{hasHistory && (
					<div className='search-palette__history'>
						<span className='search-palette__history-icon' aria-hidden='true'>
							<HistoryIcon />
						</span>
						<span className='search-palette__history-text'>
							<Typography id={historyId} variant='h6' component='h2' className='search-palette__history-title'>
								Recently viewed
							</Typography>
							<Typography variant='body2' component='p' className='search-palette__history-where'>
								On this device
							</Typography>
						</span>
						<Button className='search-palette__clear' onClick={clearHistory}>
							Clear history
						</Button>
					</div>
				)}
				<ul
					ref={listRef}
					id={listboxId}
					role='listbox'
					aria-label={hasHistory ? undefined : 'Search results'}
					aria-labelledby={hasHistory ? historyId : undefined}
					aria-busy={isLoading}
					className='search-palette__list'
				>
					{isLoading && (
						<li role='none' aria-hidden='true' className='search-palette__loading'>
							<Typography variant='subtitle2' component='div' className='search-palette__label'>
								Cards
							</Typography>
							{SKELETON_WIDTHS.map((width) => (
								<div key={width} className='search-palette__skeleton'>
									<span className='search-palette__thumb' />
									<span className='search-palette__skeleton-lines'>
										<span style={{ width: `${width}%` }} />
										<span style={{ width: `${width * 0.6}%` }} />
									</span>
								</div>
							))}
						</li>
					)}
					{isEmpty && recents.length === 0 && (
						<li role='presentation' className='search-palette__first-visit'>
							<span className='search-palette__first-visit-icon' aria-hidden='true'>
								<HistoryIcon />
							</span>
							<Typography variant='h6' component='p' className='search-palette__first-visit-title'>
								Nothing here yet
							</Typography>
							<Typography variant='body2' component='p' className='search-palette__first-visit-text'>
								Cards and products you open will show up here, so you can get back to them.
							</Typography>
						</li>
					)}
					{groups.map((group) => (
						<li key={group.name} role='none'>
							<ul role='group' aria-labelledby={`${listboxId}-${group.key}`} className='search-palette__group'>
								<Typography
									id={`${listboxId}-${group.key}`}
									variant={isEmpty ? 'subtitle1' : 'subtitle2'}
									component='li'
									role='presentation'
									className={`search-palette__label${isEmpty ? ' search-palette__label--day' : ''}`}
								>
									{group.name}
								</Typography>
								{group.options.map((option) => renderOption(option, options.indexOf(option)))}
							</ul>
						</li>
					))}
					{groups.length === 0 && !isLoading && !isEmpty && (
						<Typography variant='body2' component='li' role='presentation' className='search-palette__empty'>
							No cards match “{query.trim()}”
						</Typography>
					)}
				</ul>

				{!isPhone && activeOption?.card && (
					<aside className='search-palette__preview' aria-label='Card preview'>
						{activeOption.reason && <Chip className='search-palette__reason' label={activeOption.reason} />}
						<YGOCardPreview key={activeOption.card.cardID} card={previewCard(activeOption.card)} />
					</aside>
				)}
				{/* a picked archetype - its name, why it was picked and a way to its page. text only: the answer doesn't say which cards are in it */}
				{!isPhone && activeOption?.archetype && (
					<aside className='search-palette__preview search-palette__preview--plain' aria-label='Archetype preview'>
						<Typography variant='subtitle2' component='p' className='search-palette__eyebrow'>
							Archetype
						</Typography>
						<Typography variant='h5' component='p' className='search-palette__plain-name'>
							{activeOption.archetype}
						</Typography>
						<Chip className='search-palette__reason' label={activeOption.reason} />
						<Typography variant='body2' component='p' className='search-palette__archetype-about'>
							Its page has the members, stats and the cards included or excluded by card text.
						</Typography>
						<Button component={Link} to={archetypePath(activeOption.archetype)} onClick={onClose} variant='contained' disableElevation className='search-palette__open'>
							Open archetype page
						</Button>
					</aside>
				)}
				{/* holds the preview column while a recent product is highlighted, so the list doesn't change width between rows */}
				{!isPhone && activeOption?.product && (
					<aside className='search-palette__preview search-palette__preview--plain' aria-label='Product preview'>
						<ProductImage key={activeOption.product.id} className='search-palette__cover' productID={activeOption.product.id} size='md' />
						<Typography variant='h6' component='p' className='search-palette__plain-name'>
							{activeOption.product.name}
						</Typography>
						<Typography variant='body2' component='p' className='search-palette__sub'>
							{[activeOption.product.productType, activeOption.product.productSubType].filter(Boolean).join(' · ')}
						</Typography>
					</aside>
				)}
			</div>

			{!isPhone && (
				<Typography variant='body2' component='div' className='search-palette__foot'>
					<span>
						{picks.length !== 0 && (
							<>
								<kbd>←</kbd>
								<kbd>→</kbd>
							</>
						)}
						<kbd>↑</kbd>
						<kbd>↓</kbd> move
					</span>
					<span>
						<kbd>↵</kbd> open
					</span>
					<span className='search-palette__foot-end'>
						<kbd>{isMac ? '⌘' : 'Ctrl'}</kbd>
						<kbd>K</kbd> from any page
					</span>
				</Typography>
			)}
		</Dialog>
	)
}
