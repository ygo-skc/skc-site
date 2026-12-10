import { fireEvent, render, screen, within } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'
import { MemoryRouter } from 'react-router-dom'

import CardMechanicsGroup from '../CardMechanicsGroup'
import { CardMechanics } from '../cardMechanics'
import MuiTheme from '../../../MuiTheme'

const ash: CardMechanics = {
	id: '14558127',
	name: 'Ash Blossom & Joyous Spring',
	type: 'Effect',
	summonConditions: [],
	effects: [
		{
			text: 'When a card or effect is activated that includes any of these effects (Quick Effect): You can discard this card; negate that effect. ● Add a card from the Deck to the hand. ● Send a card from the Deck to the GY.',
			tags: ['discard-for-cost', 'negate-effect', 'quick-effect', 'trigger'],
			frequency: 'hard-opt',
			counters: ['mill', 'search'],
			modes: [],
		},
	],
	flavor: false,
	flags: [],
	doesAll: ['discard-for-cost', 'negate-effect', 'quick-effect', 'trigger'],
	doesAny: ['discard-for-cost', 'negate-effect', 'quick-effect', 'trigger'],
	counters: ['mill', 'search'],
	gates: [],
}

const bls: CardMechanics = {
	id: '72989439',
	name: 'Black Luster Soldier - Envoy of the Beginning',
	type: 'Effect',
	summonConditions: [
		{ text: 'Cannot be Normal Summoned/Set.', tags: ['no-normal-summon'] },
		{ text: 'Must first be Special Summoned (from your hand) by banishing 1 LIGHT and 1 DARK monster from your GY.', tags: ['summoning-condition'] },
	],
	effects: [
		{
			text: 'Once per turn, you can activate 1 of these effects.',
			tags: ['continuous'],
			frequency: 'soft-opt',
			counters: [],
			modes: [
				{ text: 'Target 1 monster on the field; banish it.', tags: ['banishes', 'targets'] },
				{ text: 'If this attacking card destroys an opponent’s monster by battle: It can make a second attack in a row.', tags: ['multi-attack', 'trigger'] },
			],
			choice: 'pick-1',
		},
		{ text: 'This card cannot attack the turn this effect is activated.', tags: ['attack-restriction', 'continuous'], counters: [], modes: [] },
	],
	flavor: false,
	doesAll: ['attack-restriction', 'continuous'],
	doesAny: ['attack-restriction', 'banishes', 'continuous', 'multi-attack', 'targets', 'trigger'],
	counters: [],
	gates: ['no-normal-summon', 'summoning-condition'],
}

const renderGroup = (mechanics: CardMechanics | null | undefined) =>
	render(
		<ThemeProvider theme={MuiTheme}>
			<MemoryRouter>
				<div>
					<CardMechanicsGroup mechanics={mechanics} />
				</div>
			</MemoryRouter>
		</ThemeProvider>
	)

const row = (label: string) => screen.getByText(label, { selector: '.card-info-header__label' }).closest('li') as HTMLElement

test('marks the group as beta and explains where the tags come from', async () => {
	renderGroup(ash)

	expect(screen.getByRole('heading', { level: 2, name: 'Mechanics' })).toBeInTheDocument()
	expect(screen.getByText('Beta')).toBeInTheDocument()
	fireEvent.mouseOver(screen.getByRole('button', { name: 'About mechanics' }))
	expect(await screen.findByRole('tooltip')).toHaveTextContent('read from the card text automatically. The tagging keeps improving') // the note describes the button, so screen readers hear it too
	expect(screen.getByRole('button', { name: 'About mechanics' })).toHaveAccessibleDescription(expect.stringContaining('read from the card text automatically'))
})

test('a condition or option the engine sends without tags still shows its text', () => {
	const untagged = {
		...bls,
		summonConditions: [{ text: 'Cannot be Normal Summoned/Set.' }],
		effects: [{ ...bls.effects![0], modes: [{ text: 'Target 1 monster on the field; banish it.' }] }],
	} as unknown as CardMechanics
	renderGroup(untagged)

	expect(row('Summoning requirements')).toHaveTextContent('Cannot be Normal Summoned/Set.')
	expect(row('Choose 1')).toHaveTextContent('Target 1 monster on the field; banish it.')
})

test('shows a one-effect card’s effect as the engine tags it, with no effect switcher', () => {
	renderGroup(ash)

	expect(row('Effects')).toHaveTextContent('1 effect')
	// its one effect shows as if picked
	expect(row('Text')).toHaveTextContent('You can discard this card; negate that effect.')
	expect(within(row('Text')).getAllByRole('listitem')).toHaveLength(2)
	expect(row('Frequency')).toHaveTextContent('Hard once per turn')
	// the effect's tags as they come, in the engine's order - not sorted into kinds by the site
	expect(row('Tags')).toHaveTextContent('Discard as costNegates effectsQuick EffectTrigger')
	expect(row('Stops')).toHaveTextContent('MillsSearches')
	expect(screen.queryByRole('group', { name: 'Effects' })).not.toBeInTheDocument()
})

test('a Normal card says it has no effects', () => {
	renderGroup({ id: '46986414', name: 'Dark Magician', type: 'Normal', summonConditions: [], effects: [], flavor: true })

	expect(row('Effects')).toHaveTextContent('Card has no effects')
	expect(screen.queryByText('Tags')).not.toBeInTheDocument()
})

test('a Fusion with no effects still shows its materials, each as a token joined by +', () => {
	renderGroup({
		id: '23995346',
		name: 'Blue-Eyes Ultimate Dragon',
		type: 'Fusion',
		materials: '"Blue-Eyes White Dragon" + "Blue-Eyes White Dragon" + "Blue-Eyes White Dragon"',
		summonConditions: [],
		effects: [],
	})

	expect(within(row('Materials')).getAllByText('Blue-Eyes White Dragon')).toHaveLength(3)
	expect(within(row('Materials')).getAllByText('+')).toHaveLength(2)
	expect(row('Materials')).toHaveTextContent('Fusion')
	expect(row('Effects')).toHaveTextContent('Card has no effects')
})

test('the whole card shows the engine’s card-wide tags, and picking an effect shows that effect’s with its text and options', () => {
	renderGroup(bls)

	// each condition over its own tags
	const conditions = row('Summoning requirements').querySelectorAll('.card-mechanics__conditions > li')
	expect(conditions).toHaveLength(2)
	expect(conditions[0]).toHaveTextContent('Cannot be Normal Summoned/Set.Can’t be Normal Summoned')
	expect(conditions[1]).toHaveTextContent(/^Must first be Special Summoned.*from your GY\.Summoning condition$/)
	// every effect's tags, then those only an option brings
	expect(row('Tags')).toHaveTextContent('Attack restrictionContinuous')
	expect(row('By choice')).toHaveTextContent('BanishesAttacks againTargetsTrigger')
	expect(screen.queryByText('Frequency')).not.toBeInTheDocument()
	expect(screen.getByRole('button', { name: 'Whole card', pressed: true })).toBeInTheDocument()

	fireEvent.click(screen.getByRole('button', { name: '1st effect' }))

	expect(row('Text')).toHaveTextContent('Once per turn, you can activate 1 of these effects.')
	// each option with its own tags
	expect(row('Choose 1').querySelectorAll('.card-mechanics__modes > li')).toHaveLength(2)
	expect(row('Choose 1')).toHaveTextContent('Target 1 monster on the field; banish it.BanishesTargets')
	expect(row('Frequency')).toHaveTextContent('Once per turn')
	expect(row('Tags')).toHaveTextContent('Continuous')
	expect(screen.queryByText('By choice')).not.toBeInTheDocument()
	// the materials and summoning requirements stay whichever effect is picked
	expect(row('Summoning requirements')).toHaveTextContent('Cannot be Normal Summoned/Set.')

	fireEvent.click(screen.getByRole('button', { name: '2nd effect' }))

	expect(row('Tags')).toHaveTextContent('Attack restrictionContinuous')
	expect(screen.queryByText('Frequency')).not.toBeInTheDocument()
	expect(screen.queryByText('Choose 1')).not.toBeInTheDocument()
})

test('shows a skeleton while loading, and nothing when the request failed', () => {
	const { unmount } = renderGroup(undefined)
	expect(screen.getByTestId('card-mechanics-skeleton')).toHaveAttribute('aria-hidden', 'true')
	unmount()

	renderGroup(null)
	expect(screen.queryByText('Mechanics')).not.toBeInTheDocument()
})

test('the materials stay while an effect is picked', () => {
	renderGroup({
		id: '86066372',
		name: 'Accesscode Talker',
		type: 'Link',
		materials: '2+ Effect Monsters',
		summonConditions: [],
		effects: [
			{ text: 'Your opponent cannot activate cards or effects in response to this card’s effect activations.', tags: ['activation-lock', 'continuous'], counters: [], modes: [] },
			{ text: 'You can banish 1 Link Monster from your field or GY; destroy 1 card your opponent controls.', tags: ['banish-for-cost', 'destroys'], counters: [], modes: [] },
		],
	})

	fireEvent.click(screen.getByRole('button', { name: '2nd effect' }))

	expect(row('Materials')).toHaveTextContent('2+ Effect Monsters')
	expect(row('Text')).toHaveTextContent('You can banish 1 Link Monster')
})

test('a one-effect card keeps its summoning conditions beside its effect', () => {
	renderGroup({ ...bls, effects: bls.effects?.slice(0, 1) })

	expect(row('Summoning requirements')).toHaveTextContent('Can’t be Normal Summoned')
	expect(row('Text')).toHaveTextContent('Once per turn, you can activate 1 of these effects.')
	expect(row('Choose 1').querySelectorAll('.card-mechanics__modes > li')).toHaveLength(2)
})
