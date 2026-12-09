import { render } from '@testing-library/react'
import { useRef } from 'react'
import usePreventPagePan from '../usePreventPagePan'

function Harness() {
	const listRef = useRef<HTMLUListElement>(null)
	usePreventPagePan(true, listRef)

	return (
		<div>
			<ul data-testid='row' style={{ overflowX: 'auto' }}>
				<li data-testid='tile'>Tile</li>
			</ul>
			<ul ref={listRef} data-testid='list'>
				<li>Row</li>
			</ul>
		</div>
	)
}

function size(element: HTMLElement, sizes: Partial<Record<'scrollWidth' | 'clientWidth' | 'scrollLeft' | 'scrollHeight' | 'clientHeight', number>>) {
	Object.entries(sizes).forEach(([key, value]) => Object.defineProperty(element, key, { configurable: true, value }))
}

// a touchstart then a touchmove from (x, y) to (x + dx, y + dy) on target - true if the move was cancelled
function drag(target: HTMLElement, dx: number, dy: number) {
	const touch = (x: number, y: number) => ({ clientX: x, clientY: y } as Touch)
	target.dispatchEvent(Object.assign(new Event('touchstart', { bubbles: true }), { touches: [touch(100, 100)] }))
	const move = Object.assign(new Event('touchmove', { bubbles: true, cancelable: true }), { touches: [touch(100 + dx, 100 + dy)] })
	target.dispatchEvent(move)
	return move.defaultPrevented
}

describe('usePreventPagePan', () => {
	test('lets a sideways swipe scroll a row outside the list', () => {
		const { getByTestId } = render(<Harness />)
		size(getByTestId('row'), { scrollWidth: 800, clientWidth: 300, scrollLeft: 0 })

		// finger moving left scrolls towards the row's end
		expect(drag(getByTestId('tile'), -40, 4)).toBe(false)
	})

	test('cancels a sideways swipe a row has no room for, so the page does not pan', () => {
		const { getByTestId } = render(<Harness />)
		size(getByTestId('row'), { scrollWidth: 800, clientWidth: 300, scrollLeft: 0 })

		// already at the start, so a swipe right has nowhere to go
		expect(drag(getByTestId('tile'), 40, 0)).toBe(true)
	})

	test('cancels an up or down drag over a row', () => {
		const { getByTestId } = render(<Harness />)
		size(getByTestId('row'), { scrollWidth: 800, clientWidth: 300, scrollLeft: 0 })

		expect(drag(getByTestId('tile'), 2, -40)).toBe(true)
	})

	test('lets a drag scroll the list, and cancels it at the list end', () => {
		const { getByTestId } = render(<Harness />)
		const list = getByTestId('list')
		size(list, { scrollHeight: 1000, clientHeight: 400 })

		list.scrollTop = 0
		expect(drag(list, 0, -40)).toBe(false)
		expect(drag(list, 0, 40)).toBe(true)
	})
})
