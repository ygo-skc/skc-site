/// <reference types="react-scripts" />

declare module '*.css' {}

declare namespace YGOCard {
	type Color =
		| 'normal'
		| 'effect'
		| 'ritual'
		| 'fusion'
		| 'synchro'
		| 'xyz'
		| 'pendulum-normal'
		| 'pendulum-effect'
		| 'pendulum-fusion'
		| 'pendulum-xyz'
		| 'pendulum-synchro'
		| 'token'
		| 'link'
		| 'spell'
		| 'trap'
		| 'err'
		| undefined

	type Deets = {
		cardID: string
		cardName: string
		cardColor: YGOCard.Color
		cardAttribute?: string
		cardEffect: string
		monsterType?: string
		monsterAssociation?: MonsterAssociation
		monsterAttack?: string
		monsterDefense?: string
	}

	type Info = Deets & {
		restrictedIn: Restrictions
		foundIn: YGOProduct.Info[]
	}
	type MonsterAssociation = {
		level: number
		rank: number
		scaleRating: number
		linkRating: number
		linkArrows: string[]
	}

	type RestrictionStatus = {
		banListDate: string
		cardID: string
		banStatus: string
	}

	type Restrictions = {
		TCG: YGOCard.RestrictionStatus[]
		MD: YGOCard.RestrictionStatus[]
		DL: YGOCard.RestrictionStatus[]
	}

	type Reference = {
		occurrences: number
		card: Deets
	}

	type Suggestion = {
		namedMaterials: YGOCard.Reference[]
		namedReferences: YGOCard.Reference[]
		hasSelfReference: boolean
		relevantArchetypes: string[]
		materialArchetypes: string[]
		referencedArchetypes: string[]
	}

	type Support = {
		card: Deets
		referencedBy: YGOCard.Reference[]
		materialFor: YGOCard.Reference[]
	}

	// cards whose text reads like the card's, most alike first - cards with no effect get them too
	type Similar = {
		card: Deets
		matches: Deets[]
	}

	// the suggestion engine's answers for several cards at once - ids it doesn't know, and ids it matched among the cards sent
	type BatchSuggestion = Omit<Suggestion, 'hasSelfReference' | 'relevantArchetypes'> & {
		// null when no card ids were sent - the engine leaves it out of that answer
		relevantArchetypes: string[] | null
		unknownResources: string[]
		falsePositives: string[]
	}

	type BatchSupport = Omit<Support, 'card' | 'referencedBy' | 'materialFor'> & {
		// null when the engine couldn't look up the cards naming them
		referencedBy: YGOCard.Reference[] | null
		materialFor: YGOCard.Reference[] | null
		unknownResources: string[]
		falsePositives: string[]
	}

	type TrendingData<T> = {
		metrics: YGOCard.TrendingResource<T>[]
	}

	type TrendingResource<T> = {
		resource: T
		occurrences: number
		change: number
	}

	type CardTrendData = YGOCard.TrendingData<Omit<YGOCard.Deets, 'monsterType' | 'monsterAssociation' | 'monsterAttack' | 'monsterDefense'>>
	type CardTrendResource = YGOCard.TrendingResource<Omit<YGOCard.Deets, 'monsterType' | 'monsterAssociation' | 'monsterAttack' | 'monsterDefense'>>

	type ProductTrendData = YGOCard.TrendingData<YGOProduct.Deets>
	type ProductTrendResource = YGOCard.TrendingResource<YGOProduct.Deets>
}

declare type YGODeck = {
	id: string
	name: string
	listContent: string
	VideoUrl: string
	uniqueCards: number
	deckMascots: string[]
	numMainDeckCards: number
	numExtraDeckCards: number
	tags: string[]
	createdAt: Date
	updatedAt: Date
	mainDeck: null
	extraDeck: null
}

declare namespace YGOData {
	type CardBrowseValues = {
		name: string
		value: string
	}

	type CardBrowseCriteria = {
		cardColors: string[]
		attributes: string[]
		monsterTypes: string[]
		monsterSubTypes: string[]
		levels: number[]
		ranks: number[]
		linkRatings: number[]
	}

	type CardBrowseResults = {
		results: Deets[]
		numResults: number
		requestedCriteria: CardBrowseCriteria
	}

	type ProductBrowseResult = {
		locale: string
		products: Info[]
	}
}

declare namespace YGOArchetype {
	// inherit: named after the archetype. qualified: not named after it but part of it. excluded: named like it but not part of it
	type Data = {
		archetype: string
		inheritMembers: YGOCard.Deets[]
		qualifiedMembers: YGOCard.Deets[]
		excludedMembers: YGOCard.Deets[]
	}
}

declare namespace YGOProduct {
	type Deets = {
		productId: string
		productLocale: string
		productName: string
		productType: string
		productSubType: string
		productReleaseDate: string
		productTotal: number
	}

	type Info = Stats &
		YGOProduct.Deets & {
			productContent: Content[]
		}

	type Stats = {
		productRarityStats: { [key: string]: number }
		cards: YGOCard.Deets[]
	}

	type Content = {
		productPosition: string
		rarities: string[]
		card: YGOCard.Deets
	}

	type SuggestionData = {
		suggestions: YGOCardSuggestion
		support: YGOCardSupport
	}
}

declare namespace YGOBanList {
	type Date = {
		effectiveDate: string
	}

	type Dates = {
		banListDates: YGOBanList.Date[]
	}

	type NormalFormatContent = {
		forbidden: YGOCard.Deets[]
		limited: YGOCard.Deets[]
		semiLimited: YGOCard.Deets[]
		numForbidden: number
		numLimited: number
		numSemiLimited: number
	}

	type NormalFormatRemovedCards = {
		removedCards: YGOBanList.PreviousBanListStatus[]
		numRemoved: number
	}

	type NormalFormatNewlyAdded = {
		newForbidden: YGOBanList.PreviousBanListStatus[]
		newLimited: YGOBanList.PreviousBanListStatus[]
		newSemiLimited: YGOBanList.PreviousBanListStatus[]
		numNewForbidden: number
		numNewLimited: number
		numNewSemiLimited: number
	}

	type NormalFormatDiff = YGOBanList.NormalFormatRemovedCards & YGOBanList.NormalFormatNewlyAdded

	declare type PreviousBanListStatus = {
		card: Deets
		previousBanStatus: string
	}
}

declare namespace HeartAPI {
	type YouTubeUpload = {
		id: string
		title: string
		description: string
		publishedAt: Date
		thumbnailUrl: string
		url: string
	}

	type YouTubeUploadsResponse = {
		videos: HeartAPI.YouTubeUpload[]
		total: number
	}

	type Event = {
		service: string
		events: HeartAPI.EventItem[]
	}

	type EventItem = {
		name: string
		notes: string
		location: string
		eventDate: string
		url: string
		tags: string[]
		createdAt: string
		updatedAt: string
	}

	type Message = {
		service: string
		messages: HeartApiMessageItem[]
	}

	type MessageInstance = {
		title: string
		content: string
		tags: string[]
		createdAt: string
		updatedAt: string
	}
}

declare namespace SKC {
	type DBStats = {
		cardTotal: number
		banListTotal: number
		productTotal: number
	}

	type CardOfTheDay = {
		date: string
		version: number
		card: YGOCard.Deets
	}
}

declare type APIRequest<T> = T & {
	isFetchingData: boolean
	requestHasError: boolean
}
