import { capitalize, normalize } from '@/lib/text'
import type { OfficialSkillInfo, SkillHubResult, SkillInfo } from '@/types/hermes'

import { cardKey } from '../connectors/derive'
import type { ConnectorCardModel } from '../connectors/types'
import type { PluginPackage } from '../plugins/plugin-packages'
import { usageOf } from '../skills/skills-data'

// The catalogue is browsed by the JOB someone wants done, not by whether the
// answer happens to be a skill, a connector or a plugin.
export const JOBS = ['code', 'design', 'documents', 'research', 'work', 'deploy', 'data', 'ai', 'life'] as const

export type Job = (typeof JOBS)[number]
export type ItemKind = 'connector' | 'plugin' | 'skill'

const SKILL_CATEGORY_JOB: Record<string, Job> = {
  apple: 'life',
  'autonomous-ai-agents': 'code',
  blockchain: 'data',
  communication: 'work',
  creative: 'design',
  'data-science': 'data',
  devops: 'deploy',
  dogfood: 'code',
  email: 'work',
  finance: 'data',
  gaming: 'life',
  health: 'life',
  mcp: 'ai',
  media: 'design',
  migration: 'ai',
  mlops: 'ai',
  'note-taking': 'documents',
  payments: 'data',
  productivity: 'documents',
  research: 'research',
  security: 'code',
  'smart-home': 'life',
  'social-media': 'research',
  'software-development': 'code',
  web: 'research',
  'web-development': 'deploy',
  yuanbao: 'work'
}

// Skills whose folder category says less about their job than their name does.
const SKILL_JOB: Record<string, Job> = {
  'google-workspace': 'work',
  maps: 'life',
  'meeting-action-items': 'work',
  'product-price-monitor': 'life',
  'property-listings': 'life',
  shop: 'life',
  'teams-meeting-pipeline': 'work',
  'weekly-review-planning': 'work'
}

// Connector manifests carry no category, so this is sorted by hand.
// shortcut: a connector missing here only shows under Everything, add it when it joins optional-mcps/.
const CONNECTORS_BY_JOB: Partial<Record<Job, string>> = {
  ai: 'hugging_face',
  code: 'aws-knowledge buildkite circleci context7 deepwiki github gitlab microsoft-learn postman semgrep sentry twilio-docs',
  data: 'algolia amplitude mixpanel motherduck neon paypal plaid prisma-postgres robinhood square stripe supabase twelve-data',
  deploy: 'betterstack cloudflare datadog globalping grafana n8n-official netlify railway vercel webflow wordpress-com',
  design: 'canva cloudinary comfy-cloud figma gamma miro unreal-engine',
  documents: 'airtable craft dropbox notion',
  life: 'alltrails kiwi strava trivago',
  research: 'indeed wolfram',
  work: 'asana atlassian attio calendly clickup close fireflies gmail intercom klaviyo linear monday slack todoist'
}

const CONNECTOR_JOB = new Map(
  Object.entries(CONNECTORS_BY_JOB).flatMap(([job, names]) => names.split(' ').map(name => [name, job as Job] as const))
)

const TITLES: Record<string, string> = {
  arxiv: 'arXiv',
  comfyui: 'ComfyUI',
  'claude-code': 'Claude Code',
  'design-md': 'DESIGN.md',
  docx: 'Word documents',
  github: 'GitHub',
  'google-workspace': 'Google Workspace',
  'hermes-agent': 'OLYQA itself',
  'llm-wiki': 'LLM wiki',
  opencode: 'OpenCode',
  pdf: 'PDF',
  powerpoint: 'PowerPoint decks',
  'pr-lens': 'PR Lens',
  'rest-graphql-debug': 'REST and GraphQL debug',
  'rss-feeds': 'RSS feeds',
  'sdlc-review': 'SDLC review',
  xlsx: 'Excel workbooks',
  'youtube-content': 'YouTube content'
}

/**
 * What someone would actually ask, for the items people reach for first. They
 * go to the model as typed, and stay English like the catalogue text around
 * them. An item without any still opens a task naming it.
 */
const EXAMPLES: Record<string, readonly string[]> = {
  'architecture-diagram': ['Draw how the parts of this project fit together'],
  arxiv: ['Find this month’s papers on small language models and summarise the best three'],
  asana: ['List my overdue tasks and suggest what to do first'],
  canva: ['Make a simple poster for our launch day'],
  'claude-design': ['Design a landing page for this project'],
  cloudflare: ['Check why requests to my site are slow'],
  'codebase-inspection': ['Tell me what this codebase is made of and where it is largest'],
  context7: ['Look up the current docs for the main library in this project'],
  docx: ['Write this up as a Word document with headings', 'Review my Word file and suggest edits'],
  dogfood: ['Test my web app like a new user and list the bugs you find'],
  'email-inbox-triage': ['Go through my inbox and draft replies to anything urgent'],
  excalidraw: ['Sketch this flow as a hand-drawn diagram'],
  figma: ['Turn the design I link into working code', 'List what changed in this Figma file'],
  github: ['Review my open pull requests', 'Find the oldest open issues and group them by topic'],
  'google-workspace': ['Find a free hour this week and draft the invite', 'Summarise the latest file shared with me'],
  'grounded-citations': ['Answer this with sources I can check'],
  humanizer: ['Rewrite this so it sounds like a person wrote it'],
  'jupyter-notebook': ['Load this data and chart what stands out'],
  linear: ['What is left in this sprint?', 'Turn these notes into Linear issues'],
  maps: ['Find a quiet cafe halfway between these two addresses'],
  'meeting-action-items': ['Pull the decisions and to-dos out of these meeting notes'],
  neon: ['Show my database tables and what each one is for'],
  netlify: ['Deploy this site and give me the link'],
  notion: ['Find our notes on the launch and summarise them', 'Save this as a new Notion page'],
  obsidian: ['Find what I have written about this topic'],
  pdf: ['Pull the tables out of this PDF', 'Fill in this PDF form with my details'],
  powerpoint: ['Turn this document into a ten-slide deck'],
  'product-price-monitor': ['Tell me when this product drops below my price'],
  'publish-site': ['Put this folder online as a website'],
  'requesting-code-review': ['Review my changes before I commit them'],
  sentry: ['Show this week’s most common errors and where they come from'],
  'simplify-code': ['Simplify the code I changed today without changing what it does'],
  sketch: ['Mock up three layouts for this screen'],
  slack: ['Summarise what I missed in my channels today'],
  stripe: ['How did last month’s payments compare with the month before?'],
  supabase: ['Show my database tables and check the access rules'],
  'systematic-debugging': ['Find out why this test keeps failing'],
  'test-driven-development': ['Write a failing test for this bug, then fix it'],
  todoist: ['Plan my day from my tasks'],
  vercel: ['Why did my last deployment fail?'],
  'weekly-review-planning': ['Help me review this week and plan the next one'],
  xlsx: ['Clean up this spreadsheet and total it by month'],
  'youtube-content': ['Summarise this YouTube video with timestamps']
}

const POPULAR = new Map(Object.keys(EXAMPLES).map((name, index) => [name, index]))

export interface CatalogItem {
  added: boolean
  card?: ConnectorCardModel
  description: string
  enabled: boolean
  /** Hub identifier: what gets scanned and installed. */
  identifier?: string
  job?: Job
  key: string
  kind: ItemKind
  /** The machine name: `/name` for a skill, the server key for a connector. */
  name: string
  pkg?: PluginPackage
  skill?: SkillInfo
  source?: string
  terms: string
  title: string
  trust?: string
  usage: number
}

const titleOf = (name: string) =>
  TITLES[name] ??
  capitalize(name.replace(/[-_]/g, ' ')).replace(/\b(ai|api|ascii|cli|css|html|seo|sql|ui|ux)\b/gi, word => word.toUpperCase())

const skillJob = (name: string, category: string): Job | undefined => SKILL_JOB[name] ?? SKILL_CATEGORY_JOB[category]

const withTerms = (item: Omit<CatalogItem, 'terms'>, extra: readonly string[] = []): CatalogItem => ({
  ...item,
  terms: normalize([item.name, item.title, item.description, ...extra, ...(EXAMPLES[item.name] ?? [])].join(' '))
})

export const hubItem = (row: SkillHubResult): CatalogItem =>
  withTerms(
    {
      added: false,
      description: row.description,
      enabled: false,
      identifier: row.identifier,
      key: `skill:${row.identifier}`,
      kind: 'skill',
      name: row.name,
      source: row.source,
      title: titleOf(row.name),
      trust: row.trust_level,
      usage: 0
    },
    row.tags
  )

export function buildCatalog({
  cards,
  official,
  packages,
  skills
}: {
  cards: readonly ConnectorCardModel[]
  official: readonly OfficialSkillInfo[]
  packages: readonly PluginPackage[]
  skills: readonly SkillInfo[]
}): CatalogItem[] {
  const installed = new Set(skills.map(skill => skill.name))

  const items = [
    ...skills.map(skill =>
      withTerms(
        {
          added: true,
          description: skill.description,
          enabled: skill.enabled,
          job: skillJob(skill.name, skill.category),
          key: `installed:${skill.name}`,
          kind: 'skill',
          name: skill.name,
          skill,
          title: titleOf(skill.name),
          usage: usageOf(skill)
        },
        [skill.category]
      )
    ),
    ...official
      .filter(skill => !skill.installed && !installed.has(skill.name))
      .map(skill => {
        const job = skillJob(skill.name, skill.category)

        return {
          ...hubItem({ ...skill, repo: null, source: 'official', trust_level: 'builtin' }),
          job
        }
      }),
    ...cards.map(card => {
      const name = card.ways.local?.entryName ?? card.slug

      return withTerms({
        added: card.state !== 'available',
        card,
        description: card.description ?? '',
        enabled: card.state === 'connected',
        job: CONNECTOR_JOB.get(name) ?? CONNECTOR_JOB.get(card.slug),
        key: `connector:${cardKey(card)}`,
        kind: 'connector' as const,
        name,
        title: card.name,
        usage: 0
      })
    }),
    ...packages.map(pkg =>
      withTerms({
        added: true,
        description: pkg.description,
        enabled: pkg.agent?.status === 'enabled' || (pkg.desktop ? pkg.desktop.status !== 'disabled' : false),
        key: `plugin:${pkg.key}`,
        kind: 'plugin' as const,
        name: pkg.agent?.key ?? pkg.agent?.name ?? pkg.desktop?.id ?? pkg.key,
        pkg,
        title: pkg.name,
        usage: 0
      })
    )
  ]

  return items.sort(byInterest)
}

const popularity = (item: CatalogItem) => POPULAR.get(item.name) ?? POPULAR.size

function byInterest(a: CatalogItem, b: CatalogItem): number {
  const popular = Number(popularity(a) === POPULAR.size) - Number(popularity(b) === POPULAR.size)

  return popular || b.usage - a.usage || a.title.localeCompare(b.title)
}

export const examplesFor = (item: CatalogItem): readonly string[] => EXAMPLES[item.name] ?? []

/** The composer text that starts a task with this item: a skill is called by
 *  its own command, so the task cannot miss it. */
export function startText(item: CatalogItem, request = ''): string {
  if (item.kind === 'skill') {
    return `/${item.name} ${request}`.trim()
  }

  return request ? `${request} (use ${item.title})` : `Use ${item.title} to `
}

// Past this, one shared word is noise.
const MAX_WEAKER_MATCHES = 12

const STOP_WORDS = new Set(['a', 'an', 'and', 'for', 'from', 'i', 'in', 'into', 'is', 'it', 'me', 'my', 'of', 'on', 'or', 'our', 'the', 'this', 'to', 'use', 'want', 'with'])

// "requests" finds "request", "deploying" finds "deploy".
const stem = (word: string) => (word.length > 4 ? word.replace(/(ing|ies|es|s)$/, '') : word)

/** Everything that matches at least one word, best first. `strong` items match
 *  every word, or their name says it. */
export function searchCatalog(items: readonly CatalogItem[], query: string): { rest: CatalogItem[]; strong: CatalogItem[] } {
  const phrase = normalize(query)
  const all = phrase.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const meaningful = all.filter(word => !STOP_WORDS.has(word))
  const words = (meaningful.length > 0 ? meaningful : all).map(stem)

  if (words.length === 0) {
    return { rest: [], strong: [] }
  }

  const scored = items
    .map((item, order) => {
      const title = normalize(`${item.title} ${item.name}`)
      const tokens = item.terms.split(/[^\p{L}\p{N}]+/u)
      const hits = words.filter(word => tokens.some(token => token.startsWith(word))).length
      const named = words.filter(word => title.split(/[^\p{L}\p{N}]+/u).some(token => token.startsWith(word))).length

      return { complete: hits === words.length, item, order, score: hits * 2 + named * 3 + (item.added && item.enabled ? 0.5 : 0) }
    })
    .filter(row => row.score >= 2)
    .sort((a, b) => Number(b.complete) - Number(a.complete) || b.score - a.score || a.order - b.order)

  const strong = scored.filter(row => row.complete).slice(0, 4)
  const picked = new Set(strong)

  const rest = scored.filter(row => !picked.has(row)).slice(0, MAX_WEAKER_MATCHES)

  return { rest: rest.map(row => row.item), strong: strong.map(row => row.item) }
}
