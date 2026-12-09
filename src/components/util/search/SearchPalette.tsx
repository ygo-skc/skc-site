import '../../../css/util/search-palette.css'

import { CSSProperties, KeyboardEvent, MouseEvent, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { generatePath, useNavigate } from 'react-router-dom'
import { Button, Dialog, IconButton, InputBase, Typography, useMediaQuery, useTheme } from '@mui/material'
import SearchIcon from '@mui/icons-material/Search'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import HistoryIcon from '@mui/icons-material/History'
import axios from 'axios'
import { decodeHTML } from 'entities'
import { ProductImage, YGOCardPreview } from 'skc-rcl'

import FetchHandler from '../../../helper/FetchHandler'
import * as DownstreamServices from '../../../helper/DownstreamServices'
import AppRoutes from '../../../helper/AppRoutes'
import { clearRecentlyViewed, groupRecentlyViewed, readRecentlyViewed, RecentlyViewedItem, RecentProduct } from '../../../helper/RecentlyViewed'
import useVisualViewport from './useVisualViewport'
import usePreventPagePan from './usePreventPagePan'
import CardFrameRing from '../CardFrameRing'
import highlight from './highlight'

// gives the api a moment between keystrokes rather than firing a request per letter
const SEARCH_DELAY_MS = 150

// widths of the placeholder name lines, so the skeleton doesn't look like a ruled block
const SKELETON_WIDTHS = [62, 48, 70, 55, 40]

// a card from the search or the history, or a product from the history - time is when a recent one was viewed
type Option = { id: string; time?: string } & ({ card: YGOCard.Deets; product?: never } | { product: RecentProduct; card?: never })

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

	const options = useMemo(() => groups.flatMap((group) => group.options), [groups])
	const hasHistory = isEmpty && recents.length !== 0

	// a new list starts on its first card or product. Adjusted during render, so the old row is never highlighted in the new list
	const [listedOptions, setListedOptions] = useState<Option[]>()
	if (listedOptions !== options) {
		setListedOptions(options)
		setActiveIndex(0)
		setPeekedId(undefined)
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

		const list = listRef.current
		const row = activeOption ? document.getElementById(activeOption.id) : null
		if (!list || !row) return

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
			navigate(option.card ? generatePath(AppRoutes.Card, { cardId: option.card.cardID }) : generatePath(AppRoutes.ProductInformation, { productId: option.product.id }))
			onClose()
		},
		[navigate, onClose]
	)

	const handleKeyDown = useCallback(
		(event: KeyboardEvent<HTMLInputElement>) => {
			if (options.length === 0) return

			if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
				event.preventDefault()
				scrollToActive.current = true
				setActiveIndex((activeIndex + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length)
			} else if (event.key === 'Enter' && activeOption !== undefined) {
				event.preventDefault()
				choose(activeOption)
			}
		},
		[options.length, activeIndex, activeOption, choose]
	)

	const handleExited = useCallback(() => setQuery(''), [])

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
							'aria-controls': listboxId,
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
			<div className={`search-palette__body${options.length === 0 ? ' search-palette__body--list-only' : ''}${hasHistory ? ' search-palette__body--history' : ''}`}>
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
						<YGOCardPreview key={activeOption.card.cardID} card={previewCard(activeOption.card)} />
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
