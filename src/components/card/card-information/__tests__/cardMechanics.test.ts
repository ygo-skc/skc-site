import { frequencyLabel, hasNoEffects, splitBullets, splitMaterials, tagLabel, MechanicsEffect } from '../cardMechanics'

const ash: MechanicsEffect = {
	text: 'When a card or effect is activated that includes any of these effects (Quick Effect): You can discard this card; negate that effect. ● Add a card from the Deck to the hand. ● Special Summon from the Deck.',
	tags: ['discard-for-cost', 'negate-effect', 'quick-effect', 'trigger'],
	frequency: 'hard-opt',
	counters: ['mill', 'search'],
	modes: [],
}

test('tags read in plain words, and one the site doesn’t know yet still reads as words', () => {
	expect(tagLabel('ss-from-deck')).toBe('Summons from the Deck')
	expect(tagLabel('brand-new-tag')).toBe('Brand new tag')
	expect(frequencyLabel('hard-opt')).toBe('Hard once per turn')
})

test('a Normal card, or one with no effects, has no effects', () => {
	expect(hasNoEffects({ id: '46986414', name: 'Dark Magician', type: 'Normal', effects: [], flavor: true })).toBe(true)
	expect(hasNoEffects({ id: '23995346', name: 'Blue-Eyes Ultimate Dragon', type: 'Fusion', materials: '"Blue-Eyes White Dragon" x3', effects: [] })).toBe(true)
	expect(hasNoEffects({ id: '14558127', name: 'Ash Blossom & Joyous Spring', type: 'Effect', effects: [ash] })).toBe(false)
})

test('bulleted card text splits into its lead-in and items', () => {
	expect(splitBullets(ash.text).items).toEqual(['Add a card from the Deck to the hand.', 'Special Summon from the Deck.'])
	expect(splitBullets('Draw 2 cards.')).toEqual({ head: 'Draw 2 cards.', items: [] })
})

test('the material line splits into each material, a lone quoted name losing its quotes', () => {
	expect(splitMaterials('"Dark Magician" + "Flame Swordsman"')).toEqual(['Dark Magician', 'Flame Swordsman'])
	expect(splitMaterials('1 Level 6 or higher "HERO" monster + 1 "Destiny HERO" monster')).toEqual(['1 Level 6 or higher "HERO" monster', '1 "Destiny HERO" monster'])
	expect(splitMaterials('2+ Effect Monsters')).toEqual(['2+ Effect Monsters'])
	expect(splitMaterials('1 Tuner + 1+ non-Tuner monsters')).toEqual(['1 Tuner', '1+ non-Tuner monsters'])
})
