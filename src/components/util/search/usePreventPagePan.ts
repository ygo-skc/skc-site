import { RefObject, useEffect } from 'react'

/*
 * With the keyboard open, iOS lets a drag pan the visible area over the page to reach what's under the keyboard - overflow
 * hidden and a fixed body don't stop it, only cancelling the touchmove does. Drags are cancelled unless they would scroll the
 * given list, so a short list (or one already at its end) can't hand the drag on to the page. Sideways drags are let through
 * the same way when they'd scroll a row that runs sideways (the search popup's picks and archetypes)
 */

// the closest element from target up that scrolls sideways
function sidewaysScroller(target: EventTarget | null) {
	for (let element = target instanceof Element ? target : null; element; element = element.parentElement) {
		const { overflowX } = getComputedStyle(element)
		if ((overflowX === 'auto' || overflowX === 'scroll') && element.scrollWidth > element.clientWidth) return element
	}
	return null
}

export default function usePreventPagePan(enabled: boolean, scrollable: RefObject<HTMLElement | null>) {
	useEffect(() => {
		if (!enabled) return

		let startX = 0
		let startY = 0
		// a touch keeps its target, so the row under it is found once
		let row: Element | null = null

		const handleTouchStart = (event: TouchEvent) => {
			startX = event.touches[0]?.clientX ?? 0
			startY = event.touches[0]?.clientY ?? 0
			row = sidewaysScroller(event.target)
		}

		const handleTouchMove = (event: TouchEvent) => {
			const dx = (event.touches[0]?.clientX ?? 0) - startX
			const dy = (event.touches[0]?.clientY ?? 0) - startY
			if (row && Math.abs(dx) > Math.abs(dy)) {
				// finger moving right scrolls towards the start of the row
				const atStart = row.scrollLeft <= 0
				const atEnd = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1
				if ((dx > 0 && atStart) || (dx < 0 && atEnd)) event.preventDefault()
				return
			}

			const list = scrollable.current
			if (!list || !list.contains(event.target as Node)) {
				event.preventDefault()
				return
			}

			// finger moving down scrolls towards the top of the list
			const towardsTop = dy > 0
			const atTop = list.scrollTop <= 0
			const atBottom = list.scrollTop + list.clientHeight >= list.scrollHeight - 1
			if ((towardsTop && atTop) || (!towardsTop && atBottom)) event.preventDefault()
		}

		document.addEventListener('touchstart', handleTouchStart, { passive: true })
		document.addEventListener('touchmove', handleTouchMove, { passive: false })

		return () => {
			document.removeEventListener('touchstart', handleTouchStart)
			document.removeEventListener('touchmove', handleTouchMove)
		}
	}, [enabled, scrollable])
}
