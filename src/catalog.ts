import {
  fetchGatewayModels,
  modelContextWindow,
  modelInput,
  modelMaxOutputTokens,
  modelName,
  modelProtocol,
  modelReasoningEfforts,
  type GatewayModel,
  type GoofTokenService,
  type ModelSelection,
  type StoredState,
} from '../../gooftoken-harness-core/src/index.js'
import { API_KEY_ENV, AUTH_PROFILE_ID, PROVIDER_ID, WEB_SEARCH_PROVIDER_ID } from './constants.js'
import type {
  ModelProviderConfig,
  OpenClawPluginApi,
  ProviderAuthConfigPatch,
  ProviderCatalogContext,
  UnifiedModelCatalogEntry,
} from './openclaw-types.js'
import { normalizeGatewayBaseUrl, resolveGatewayUrl, type GoofTokenPluginConfig } from './plugin-config.js'

export function openClawModelRef(modelId: string): string {
  return `${PROVIDER_ID}/${modelId}`
}

export function toOpenClawModel(model: GatewayModel) {
  const efforts = modelReasoningEfforts(model)
  const input = modelInput(model) ?? ['text']
  return {
    id: model.id,
    name: modelName(model),
    api: modelProtocol(model),
    reasoning: efforts !== false,
    input,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: modelContextWindow(model),
    maxTokens: modelMaxOutputTokens(model),
  }
}

export function buildProviderConfig(
  gatewayBaseUrl: string,
  models?: readonly GatewayModel[],
  apiKey?: string,
): ModelProviderConfig {
  return {
    baseUrl: `${normalizeGatewayBaseUrl(gatewayBaseUrl)}/v1`,
    api: 'openai-completions',
    ...(apiKey ? { apiKey } : {}),
    models: models ? models.map(toOpenClawModel) : [],
  }
}

export interface ConfigPatchInput {
  gatewayBaseUrl: string
  catalog?: readonly GatewayModel[]
  selection?: ModelSelection
  /** Select GoofToken as `tools.web.search.provider`. */
  search: boolean
  /** Save credentials only: skip agent default model and search selection. */
  connectionOnly?: boolean
}

export function buildConfigPatch(input: ConfigPatchInput): ProviderAuthConfigPatch {
  const provider: Partial<ModelProviderConfig> = {
    baseUrl: `${normalizeGatewayBaseUrl(input.gatewayBaseUrl)}/v1`,
    api: 'openai-completions',
    apiKey: AUTH_PROFILE_ID,
    ...(input.catalog ? { models: input.catalog.map(toOpenClawModel) } : {}),
  }
  const patch: ProviderAuthConfigPatch = {
    models: { providers: { [PROVIDER_ID]: provider } },
  }
  if (input.connectionOnly) return patch
  const defaultModel = input.selection?.defaultModel?.trim()
  if (defaultModel) {
    // Preserve any fallback chain the user already configured.
    patch.agents = { defaults: { model: { primary: openClawModelRef(defaultModel) } } }
  }
  if (input.search) {
    patch.tools = { web: { search: { provider: WEB_SEARCH_PROVIDER_ID } } }
  }
  return patch
}

export function mapUnifiedCatalogEntries(models: readonly GatewayModel[]): UnifiedModelCatalogEntry[] {
  return models.map(model => ({
    kind: 'text' as const,
    provider: PROVIDER_ID,
    model: model.id,
    label: modelName(model),
    source: 'live' as const,
  }))
}

export function combineAbortSignal(signal: AbortSignal | undefined, existing?: AbortSignal | null): AbortSignal | undefined {
  if (!signal) return existing ?? undefined
  if (!existing) return signal
  return AbortSignal.any([existing, signal])
}

export function fetchWithSignal(signal: AbortSignal | undefined, base?: typeof fetch): typeof fetch {
  const fetchImpl = base ?? globalThis.fetch
  if (!signal) return fetchImpl
  return ((input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    return fetchImpl(input, { ...init, signal: combineAbortSignal(signal, init?.signal) })
  }) as typeof fetch
}

export interface CatalogResolution {
  key: string
  gatewayBaseUrl: string
  state?: StoredState
}

/** Prefer the host-resolved auth profile key, then env, then the plugin's own state. */
export async function resolveCatalogAuth(
  config: GoofTokenPluginConfig,
  service: GoofTokenService,
  options: { hostApiKey?: string; env?: NodeJS.ProcessEnv; state?: StoredState } = {},
): Promise<CatalogResolution | null> {
  const env = options.env ?? process.env
  const state = options.state ?? (await service.getState().catch(() => undefined))
  const key = options.hostApiKey?.trim() || env[API_KEY_ENV]?.trim() || state?.credential?.value
  if (!key) return null
  const gatewayBaseUrl = resolveGatewayUrl(config, env, state?.credential?.gatewayBaseUrl)
  return { key, gatewayBaseUrl, state }
}

export async function loadProviderCatalog(
  ctx: ProviderCatalogContext,
  config: GoofTokenPluginConfig,
  service: GoofTokenService,
  deps: { fetch?: typeof fetch; timeoutMs?: number; logger?: OpenClawPluginApi['logger'] } = {},
): Promise<{ provider: ModelProviderConfig } | null> {
  const resolved = await resolveCatalogAuth(config, service, {
    hostApiKey: ctx.resolveProviderApiKey(PROVIDER_ID)?.apiKey,
    env: ctx.env,
  })
  if (!resolved) return null
  try {
    const models = await fetchGatewayModels(resolved.gatewayBaseUrl, resolved.key, {
      fetch: fetchWithSignal(ctx.signal, deps.fetch),
      timeoutMs: deps.timeoutMs ?? 15_000,
    })
    if (models.length === 0) return null
    return { provider: buildProviderConfig(resolved.gatewayBaseUrl, models, resolved.key) }
  } catch (error) {
    deps.logger?.warn(`GoofToken 模型目录获取失败：${error instanceof Error ? error.message : String(error)}`)
    return null
  }
}

export async function loadUnifiedCatalog(
  ctx: ProviderCatalogContext,
  config: GoofTokenPluginConfig,
  service: GoofTokenService,
  deps: { fetch?: typeof fetch; timeoutMs?: number; logger?: OpenClawPluginApi['logger'] } = {},
): Promise<UnifiedModelCatalogEntry[] | null> {
  const resolved = await resolveCatalogAuth(config, service, {
    hostApiKey: ctx.resolveProviderApiKey(PROVIDER_ID)?.apiKey,
    env: ctx.env,
  })
  if (!resolved) return null
  try {
    const models = await fetchGatewayModels(resolved.gatewayBaseUrl, resolved.key, {
      fetch: fetchWithSignal(ctx.signal, deps.fetch),
      timeoutMs: deps.timeoutMs ?? 15_000,
    })
    return models.length > 0 ? mapUnifiedCatalogEntries(models) : null
  } catch (error) {
    deps.logger?.warn(`GoofToken 模型目录获取失败：${error instanceof Error ? error.message : String(error)}`)
    return null
  }
}
