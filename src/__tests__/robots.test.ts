import { readFileSync } from 'fs'
import { join } from 'path'

// groups of user agents and the rules under them, as crawlers read them (RFC 9309)
function parseRobots(text: string) {
	const groups: { agents: string[]; rules: string[] }[] = []
	let readingAgents = false
	for (const raw of text.split('\n')) {
		const line = raw.replace(/#.*/, '').trim()
		if (!line) continue
		const [field, ...rest] = line.split(':')
		const value = rest.join(':').trim()
		if (field.toLowerCase() === 'user-agent') {
			if (!readingAgents) groups.push({ agents: [], rules: [] })
			groups[groups.length - 1].agents.push(value.toLowerCase())
			readingAgents = true
		} else {
			groups[groups.length - 1].rules.push(`${field.toLowerCase()}: ${value}`)
			readingAgents = false
		}
	}
	return groups
}

const groups = parseRobots(readFileSync(join(__dirname, '../../public/robots.txt'), 'utf8'))
// a crawler follows the group naming it, else the * group
const rulesFor = (agent: string) => (groups.find((g) => g.agents.includes(agent.toLowerCase())) ?? groups.find((g) => g.agents.includes('*')))?.rules

describe('robots.txt', () => {
	test.each(['Googlebot', 'Bingbot', 'DuckDuckBot', 'Applebot', 'Yandex'])('lets %s index the site', (agent) => {
		expect(rulesFor(agent)).not.toContain('disallow: /')
	})

	test.each(['GPTBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'Google-Extended', 'PerplexityBot', 'CCBot'])('keeps %s out', (agent) => {
		expect(rulesFor(agent)).toEqual(['disallow: /'])
	})
})
