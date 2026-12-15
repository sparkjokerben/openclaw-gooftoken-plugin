import { GOOFTOKEN_GATEWAY, type ConfigOverrides } from '../../gooftoken-harness-core/src/index.js'

export interface PluginWebSearchConfig {
  apiKey?: string
  maxResults: number
  timeoutSeconds: number
}

export interface GoofTokenPluginConfig {
  issuerUrl?: string
  gatewayUrl?: string
  statePath?: string
  search: boolean
  webSearch: PluginWebSearchConfig
}

const DEFAULT_MAX_RESULTS = 5
const DEFAULT_SEARCH_TIMEOUT_SECONDS = 30

function isDict(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(value)))
}

export function parsePluginConfig(raw: unknown): GoofTokenPluginConfig {
  if (!isDict(raw)) {
    return {
      search: true,
      webSearch: { maxResults: DEFAULT_MAX_RESULTS, timeoutSeconds: DEFAULT_SEARCH_TIMEOUT_SECONDS },
    }
  }
  const webSearchRaw = isDict(raw.webSearch) ? raw.webSearch : {}
  const webSearch: PluginWebSearchConfig = {
    maxResults: clampInt(webSearchRaw.maxResults, 1, 10, DEFAULT_MAX_RESULTS),
    timeoutSeconds: clampInt(webSearchRaw.timeoutSeconds, 1, 120, DEFAULT_SEARCH_TIMEOUT_SECONDS),
  }
  const apiKey = text(webSearchRaw.apiKey)
  if (apiKey) webSearch.apiKey = apiKey
  return {
    issuerUrl: text(raw.issuerUrl),
    gatewayUrl: text(raw.gatewayUrl),
    statePath: text(raw.statePath),
    search: raw.search !== false,
    webSearch,
  }
}

export function pluginConfigFromApi(api: { pluginConfig?: Record<string, unknown> }): GoofTokenPluginConfig {
  return parsePluginConfig(api.pluginConfig)
}

/** Normalize a gateway origin; the core appends `/v1/...` itself. */
export function normalizeGatewayBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '').replace(/\/v1$/i, '').replace(/\/+$/, '')
}

export function resolveGatewayUrl(
  config: GoofTokenPluginConfig,
  env: NodeJS.ProcessEnv = process.env,
  storedGateway?: string,
): string {
  const chosen = config.gatewayUrl ?? text(env.GOOFTOKEN_GATEWAY) ?? text(storedGateway) ?? GOOFTOKEN_GATEWAY
  return normalizeGatewayBaseUrl(chosen)
}

export function resolveIssuerUrl(config: GoofTokenPluginConfig, env: NodeJS.ProcessEnv = process.env): string | undefined {
  return config.issuerUrl ?? text(env.GOOFTOKEN_ISSUER)
}

export function coreConfigOverrides(config: GoofTokenPluginConfig, env: NodeJS.ProcessEnv = process.env): ConfigOverrides {
  const overrides: ConfigOverrides = {}
  const issuerUrl = resolveIssuerUrl(config, env)
  const gatewayUrl = config.gatewayUrl ?? text(env.GOOFTOKEN_GATEWAY)
  if (issuerUrl) overrides.issuerUrl = issuerUrl
  if (gatewayUrl) overrides.gatewayUrl = normalizeGatewayBaseUrl(gatewayUrl)
  return overrides
}
