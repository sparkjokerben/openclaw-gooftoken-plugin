import {
  searchWeb,
  type GoofTokenService,
  type SearchResponse,
} from '../../gooftoken-harness-core/src/index.js'
import { fetchWithSignal } from './catalog.js'
import { API_KEY_ENV, WEB_SEARCH_PROVIDER_ID } from './constants.js'
import type {
  WebSearchProviderToolDefinition,
  WebSearchProviderToolExecutionContext,
} from './openclaw-types.js'
import { resolveGatewayUrl, type GoofTokenPluginConfig } from './plugin-config.js'

export const SEARCH_TOOL_DESCRIPTION =
  'Search the web through GoofToken (gt-search). Returns titles, URLs and snippets.'

export const SEARCH_TOOL_PARAMETERS = {
  type: 'object',
  properties: {
    query: { type: 'string', description: 'Search query string.' },
    count: { type: 'integer', minimum: 1, maximum: 10, description: 'Number of results to return (1-10).' },
  },
  required: ['query'],
  additionalProperties: false,
}

export interface OpenClawSearchResult {
  title: string
  url: string
  snippet: string
  pageAge?: string
  siteName?: string
}

function siteNameOf(url: string): string | undefined {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, '')
    return host || undefined
  } catch {
    return undefined
  }
}

export function mapSearchResponse(response: SearchResponse, tookMs: number) {
  const results: OpenClawSearchResult[] = response.results.map(result => {
    const siteName = siteNameOf(result.url)
    return {
      title: result.title,
      url: result.url,
      snippet: result.snippet,
      ...(result.pageAge ? { pageAge: result.pageAge } : {}),
      ...(siteName ? { siteName } : {}),
    }
  })
  return {
    query: response.query,
    provider: WEB_SEARCH_PROVIDER_ID,
    count: results.length,
    tookMs,
    results,
    externalContent: { untrusted: true, source: 'web_search', wrapped: true, provider: WEB_SEARCH_PROVIDER_ID },
  }
}

function envSecret(value: unknown, env: NodeJS.ProcessEnv): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  const marker = /^\$\{([A-Za-z_][A-Za-z0-9_]*)\}$/.exec(trimmed)
  if (marker) return env[marker[1]!]?.trim() || undefined
  return trimmed
}

function numberOption(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  return Math.min(max, Math.max(min, Math.trunc(value)))
}

export function readSearchArgs(
  args: Record<string, unknown>,
  options: { maxResults: number; timeoutSeconds: number; searchConfig?: Record<string, unknown> },
): { query: string; count: number; timeoutMs: number } {
  const query = typeof args.query === 'string' ? args.query.trim() : ''
  if (!query) throw new Error('query is required.')
  let count = options.maxResults
  if (args.count !== undefined) {
    if (typeof args.count !== 'number' || !Number.isInteger(args.count) || args.count < 1 || args.count > 10) {
      throw new Error('count must be an integer from 1 to 10.')
    }
    count = args.count
  } else {
    count = numberOption(options.searchConfig?.maxResults, 1, 10) ?? count
  }
  const timeoutSeconds = numberOption(options.searchConfig?.timeoutSeconds, 1, 120) ?? options.timeoutSeconds
  return { query, count, timeoutMs: timeoutSeconds * 1000 }
}

export interface SearchDeps {
  fetch?: typeof fetch
  env?: NodeJS.ProcessEnv
  now?: () => number
}

export async function runGoofTokenSearch(
  options: {
    query: string
    count: number
    timeoutMs: number
    config: GoofTokenPluginConfig
    service: GoofTokenService
    signal?: AbortSignal
    assertCurrent?: () => void
  } & SearchDeps,
): Promise<Record<string, unknown>> {
  const env = options.env ?? process.env
  const signal = options.signal
  signal?.throwIfAborted()
  options.assertCurrent?.()
  const state = await options.service.getState().catch(() => undefined)
  const key = envSecret(options.config.webSearch.apiKey, env)
    ?? env[API_KEY_ENV]?.trim()
    ?? state?.credential?.value
  if (!key) {
    throw new Error('GoofToken is not signed in. Run `openclaw models auth login --provider gooftoken --method device`.')
  }
  const gatewayBaseUrl = resolveGatewayUrl(options.config, env, state?.credential?.gatewayBaseUrl)
  const startedAt = (options.now ?? Date.now)()
  try {
    const response = await searchWeb(gatewayBaseUrl, key, options.query, {
      limit: options.count,
      fetch: fetchWithSignal(signal, options.fetch),
      timeoutMs: options.timeoutMs,
    })
    signal?.throwIfAborted()
    options.assertCurrent?.()
    return mapSearchResponse(response, (options.now ?? Date.now)() - startedAt)
  } catch (error) {
    if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : error
    throw error
  }
}

export function createGoofTokenSearchTool(
  config: GoofTokenPluginConfig,
  service: GoofTokenService,
  deps: SearchDeps & { searchConfig?: Record<string, unknown> } = {},
): WebSearchProviderToolDefinition {
  return {
    description: SEARCH_TOOL_DESCRIPTION,
    parameters: SEARCH_TOOL_PARAMETERS,
    async execute(args: Record<string, unknown>, context?: WebSearchProviderToolExecutionContext) {
      const parsed = readSearchArgs(args, {
        maxResults: config.webSearch.maxResults,
        timeoutSeconds: config.webSearch.timeoutSeconds,
        searchConfig: deps.searchConfig,
      })
      return await runGoofTokenSearch({
        ...parsed,
        config,
        service,
        fetch: deps.fetch,
        env: deps.env,
        now: deps.now,
        signal: context?.signal,
        assertCurrent: context?.assertCurrent,
      })
    },
  }
}
