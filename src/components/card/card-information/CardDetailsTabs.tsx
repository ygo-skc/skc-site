import '../../../css/card/card-details-tabs.css'

import { FC, ReactNode, useId } from 'react'
import { Tab, Tabs } from '@mui/material'

import { useHistoryEntryState } from '../../util/useHistoryEntry'

export type CardDetailsPanel = { id: string; label: string; content: ReactNode }

/*
 * the card page's lower sections (suggestions, releases, ban lists) as one white sheet - a segmented control of tabs over the picked
 * section, whose own sheet styling and title give way to this one's (card-details-tabs.css). the pick is kept per history entry, so
 * coming back from a linked card or product opens the same tab
 */
const CardDetailsTabs: FC<{ panels: CardDetailsPanel[] }> = ({ panels }) => {
	const baseId = useId()
	const [picked, setPicked] = useHistoryEntryState('card-details-tab', panels[0].id)
	const current = panels.find((panel) => panel.id === picked) ?? panels[0]

	const tabId = (id: string) => `${baseId}-tab-${id}`
	const panelId = (id: string) => `${baseId}-panel-${id}`

	return (
		<div className='card-details'>
			{/* scrollable so a narrow phone swipes the pills (and brings the picked one into view) rather than clipping the last */}
			<Tabs className='card-details__tabs' variant='scrollable' scrollButtons={false} value={current.id} onChange={(_, id: string) => setPicked(id)} aria-label='Card details'>
				{panels.map((panel) => (
					<Tab key={panel.id} value={panel.id} label={panel.label} id={tabId(panel.id)} aria-controls={panelId(panel.id)} disableRipple />
				))}
			</Tabs>

			{/* a tab stop of its own, so the keyboard reaches a panel with nothing focusable in it (ban lists, suggestions while loading) */}
			<div className='card-details__panel' role='tabpanel' tabIndex={0} id={panelId(current.id)} aria-labelledby={tabId(current.id)}>
				{current.content}
			</div>
		</div>
	)
}

export default CardDetailsTabs
