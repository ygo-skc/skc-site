import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react'

import useSearchShortcut from './useSearchShortcut'

type Palette = typeof import('./SearchPalette').default

// prefetched once the page is idle, so the first open doesn't wait on the network
const loadPalette = () => import(/* webpackPrefetch: true */ './SearchPalette')

const SiteSearchContext = createContext({ openSearch: () => {} })

/*
 * Owns the one search popup for the whole site, so the nav button, the home page field and the keyboard shortcut all open the same one.
 * The popup's code is loaded the first time search is opened, and rendered once it arrives - not through lazy + Suspense,
 * since React holds back a suspended boundary's content for 300ms after its fallback shows, which made the first open lag
 */
export function SiteSearchProvider({ children }: { children: ReactNode }) {
	const [isOpen, setIsOpen] = useState(false)
	const [Palette, setPalette] = useState<Palette | null>(null)

	const openSearch = useCallback(() => {
		setIsOpen(true)
		loadPalette().then((module) => setPalette(() => module.default))
	}, [])
	const closeSearch = useCallback(() => setIsOpen(false), [])

	useSearchShortcut(openSearch)

	const value = useMemo(() => ({ openSearch }), [openSearch])

	return (
		<SiteSearchContext.Provider value={value}>
			{children}
			{Palette && <Palette open={isOpen} onClose={closeSearch} />}
		</SiteSearchContext.Provider>
	)
}

export const useSiteSearch = () => useContext(SiteSearchContext)
