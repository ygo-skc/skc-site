/**
 * @jest-environment node
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { Configuration } from 'webpack'

// loaded at runtime - a static import would pull the config into tsc's src rootDir
const config: (env: Record<string, boolean>, argv: { mode?: string }) => Configuration = jest.requireActual('../../webpack.config').default

type Group = { agents: string[]; rules: string[] }

// groups of user agents and the rules under them, as crawlers read them (RFC 9309)
function parseRobots(text: string) {
	const groups: Group[] = []
	let readingAgents = false
	for (const raw of text.split('\n')) {
		const line = raw.replace(/#.*/, '').trim()
		if (!line) continue
		const [field, ...rest] = line.split(':')
		const name = field.trim().toLowerCase()
		const value = rest.join(':').trim()
		// sitemaps belong to no group
		if (name === 'sitemap') continue
		if (name === 'user-agent') {
			if (!readingAgents) groups.push({ agents: [], rules: [] })
			groups[groups.length - 1].agents.push(value.toLowerCase())
			readingAgents = true
		} else {
			// a rule before any user-agent line applies to no one
			groups[groups.length - 1]?.rules.push(`${name}: ${value}`)
			readingAgents = false
		}
	}
	return groups
}

const read = (file: string) => parseRobots(readFileSync(join(__dirname, '../../public', file), 'utf8'))
// a crawler follows the group naming it, else the * group
const rulesFor = (groups: Group[], agent: string) => (groups.find((g) => g.agents.includes(agent.toLowerCase())) ?? groups.find((g) => g.agents.includes('*')))?.rules

describe('robots.txt', () => {
	const prod = read('robots.txt')

	test.each(['Googlebot', 'Bingbot', 'DuckDuckBot', 'Applebot', 'Yandex'])('lets %s index all of prod', (agent) => {
		expect(rulesFor(prod, agent)).toEqual(['allow: /'])
	})

	test.each(['GPTBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'Google-Extended', 'Google-CloudVertexBot', 'PerplexityBot', 'Meta-WebIndexer', 'CCBot'])('keeps %s out of prod', (agent) => {
		expect(rulesFor(prod, agent)).toEqual(['disallow: /'])
	})

	test('keeps every crawler out of dev', () => {
		expect(read('robots.dev.txt')).toEqual([{ agents: ['*'], rules: ['disallow: /'] }])
	})

	test('ignores sitemaps and rules outside a group', () => {
		expect(parseRobots('Sitemap: https://example.com/sitemap.xml\nDisallow: /x\nUser-agent: *\nAllow: /')).toEqual([{ agents: ['*'], rules: ['allow: /'] }])
	})

	// without the copy, /robots.txt falls back to index.html, which crawlers read as no rules
	test.each([
		[{ prod: true }, 'public/robots.txt'],
		[{ 'remote-dev': true }, 'public/robots.dev.txt'],
		[{ dev: true }, 'public/robots.dev.txt'],
	])('builds with %p ship %s as robots.txt', (env, from) => {
		// config logs the env it picked
		const log = jest.spyOn(console, 'log').mockImplementation(() => {})
		const patterns = config(env, { mode: 'production' }).plugins?.flatMap((plugin) => (plugin as { patterns?: { from: string; to: string }[] }).patterns ?? [])
		log.mockRestore()
		expect(patterns).toContainEqual({ from, to: 'robots.txt' })
	})
})
