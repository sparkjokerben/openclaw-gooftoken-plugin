import { describe, expect, it } from 'vitest'

import {
  GoofTokenService,
  createMemoryStore,
  type GatewayModel,
} from '../../gooftoken-harness-core/src/index.js'
import {
  buildConfigPatch,
  buildProviderConfig,
  loadProviderCatalog,
  loadUnifiedCatalog,
  mapUnifiedCatalogEntries,
  openClawModelRef,
  toOpenClawModel,
} from '../src/catalog.js'
import { applyConfigPatch } from '../src/config-patch.js'
import type { ProviderCatalogContext } from '../src/openclaw-types.js'
import { parsePluginConfig } from '../src/plugin-config.js'
import { createFakeFetch } from './helpers.js'

const models: GatewayModel[] = [
  {
    id: 'deepseek-v4.1-pro-standard',
    baseModel: 'deepseek-v4.1-pro',
    grade: 2,
    gradeSuffix: '-standard',
    displayName: 'DeepSeek V4.1 Pro',
    vendor: 'deepseek',
    contextWindow: 128000,
    maxOutputTokens: 8192,
  },
  {
    id: 'claude-sonnet-5-standard',
    baseModel: 'claude-sonnet-5',
    grade: 2,
    gradeSuffix: '-standard',
    displayName: 'Claude Sonnet 5',
    vendor: 'anthropic',
    modalities: { input: ['text', 'image'] },
  },
]

function makeService(fetchImpl: typeof fetch) {
  return new GoofTokenService({
    harness: 'openclaw-gooftoken-plugin',
    store: createMemoryStore(),
    config: { issuerUrl: 'https://issuer.test', gatewayUrl: 'https://gateway.test' },
    fetch: fetchImpl,
  })
}

function catalogContext(overrides: Partial<ProviderCatalogContext> = {}): ProviderCatalogContext {
  return {
    config: {},
    env: {},
    resolveProviderApiKey: () => ({ apiKey: undefined }),
    ...overrides,
  }
}

describe('OpenClaw model catalog mapping', () => {
  it('maps gateway models to OpenClaw rows', () => {
    expect(toOpenClawModel(models[0]!)).toEqual({
      id: 'deepseek-v4.1-pro-standard',
      name: 'DeepSeek V4.1 Pro -standard',
      api: 'openai-completions',
      reasoning: true,
      input: ['text'],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 128000,
      maxTokens: 8192,
    })
    expect(toOpenClawModel(models[1]!)).toMatchObject({
      id: 'claude-sonnet-5-standard',
      api: 'anthropic-messages',
      input: ['text', 'image'],
      contextWindow: 200000,
      maxTokens: 64000,
    })
  })

  it('builds provider config and model refs', () => {
    expect(buildProviderConfig('https://gateway.test/', models, 'sk-key')).toEqual({
      baseUrl: 'https://gateway.test/v1',
      api: 'openai-completions',
      apiKey: 'sk-key',
      models: models.map(toOpenClawModel),
    })
    expect(buildProviderConfig('https://gateway.test/v1', undefined)).toEqual({
      baseUrl: 'https://gateway.test/v1',
      api: 'openai-completions',
      models: [],
    })
    expect(openClawModelRef('deepseek-v4.1-pro-standard')).toBe('gooftoken/deepseek-v4.1-pro-standard')
  })

  it('builds auth config patches with and without defaults', () => {
    const patch = buildConfigPatch({
      gatewayBaseUrl: 'https://gateway.test',
      catalog: models,
      selection: { ids: ['deepseek-v4.1-pro-standard'], defaultModel: 'deepseek-v4.1-pro-standard' },
      search: true,
    })
    expect(patch).toMatchObject({
      models: {
        providers: {
          gooftoken: {
            baseUrl: 'https://gateway.test/v1',
            api: 'openai-completions',
            apiKey: 'gooftoken:default',
          },
        },
      },
      agents: { defaults: { model: { primary: 'gooftoken/deepseek-v4.1-pro-standard' } } },
      tools: { web: { search: { provider: 'gooftoken' } } },
    })
    expect(patch.models?.providers?.gooftoken?.models).toHaveLength(2)

    const connectionOnly = buildConfigPatch({
      gatewayBaseUrl: 'https://gateway.test',
      catalog: undefined,
      selection: { ids: ['deepseek-v4.1-pro-standard'], defaultModel: 'deepseek-v4.1-pro-standard' },
      search: true,
      connectionOnly: true,
    })
    expect(connectionOnly.agents).toBeUndefined()
    expect(connectionOnly.tools).toBeUndefined()
    expect(connectionOnly.models?.providers?.gooftoken?.models).toBeUndefined()

    const noSearch = buildConfigPatch({
      gatewayBaseUrl: 'https://gateway.test',
      catalog: models,
      selection: { ids: [], defaultModel: '' },
      search: false,
    })
    expect(noSearch.tools).toBeUndefined()
    expect(noSearch.agents).toBeUndefined()
  })

  it('maps unified catalog entries for the model picker', () => {
    expect(mapUnifiedCatalogEntries(models)).toEqual([
      {
        kind: 'text',
        provider: 'gooftoken',
        model: 'deepseek-v4.1-pro-standard',
        label: 'DeepSeek V4.1 Pro -standard',
        source: 'live',
      },
      {
        kind: 'text',
        provider: 'gooftoken',
        model: 'claude-sonnet-5-standard',
        label: 'Claude Sonnet 5 -standard',
        source: 'live',
      },
    ])
  })
})

describe('OpenClaw catalog loading', () => {
  it('fetches /v1/models with the host-resolved API key', async () => {
    const fake = createFakeFetch({})
    const service = makeService(fake.fetch)
    const config = parsePluginConfig({ gatewayUrl: 'https://gateway.test' })
    const result = await loadProviderCatalog(
      catalogContext({ resolveProviderApiKey: () => ({ apiKey: 'sk-host' }) }),
      config,
      service,
      { fetch: fake.fetch },
    )
    expect(result?.provider.baseUrl).toBe('https://gateway.test/v1')
    expect(result?.provider.apiKey).toBe('sk-host')
    expect(result?.provider.models).toHaveLength(3)
    const request = fake.requests.find(entry => entry.url.endsWith('/v1/models'))
    expect(request?.headers.get('authorization')).toBe('Bearer sk-host')
  })

  it('returns null without any credential and maps unified entries', async () => {
    const fake = createFakeFetch({})
    const service = makeService(fake.fetch)
    const config = parsePluginConfig({ gatewayUrl: 'https://gateway.test' })
    expect(await loadProviderCatalog(catalogContext(), config, service, { fetch: fake.fetch })).toBeNull()
    expect(await loadUnifiedCatalog(catalogContext(), config, service, { fetch: fake.fetch })).toBeNull()

    const entries = await loadUnifiedCatalog(
      catalogContext({ resolveProviderApiKey: () => ({ apiKey: 'sk-host' }) }),
      config,
      service,
      { fetch: fake.fetch },
    )
    expect(entries).toHaveLength(3)
    expect(entries?.[0]).toMatchObject({ kind: 'text', provider: 'gooftoken', source: 'live' })
  })

  it('returns null when /v1/models fails', async () => {
    const failingFetch = (async () => new Response('nope', { status: 500 })) as typeof fetch
    const service = makeService(failingFetch)
    const config = parsePluginConfig({ gatewayUrl: 'https://gateway.test' })
    expect(await loadProviderCatalog(
      catalogContext({ resolveProviderApiKey: () => ({ apiKey: 'sk-host' }) }),
      config,
      service,
      { fetch: failingFetch },
    )).toBeNull()
  })
})

describe('config patch merge', () => {
  it('deep merges objects and replaces arrays while preserving unrelated config', () => {
    const draft: Record<string, any> = {
      models: {
        mode: 'replace',
        providers: {
          other: { baseUrl: 'https://other.test/v1', api: 'openai-completions', models: [{ id: 'm1' }] },
          gooftoken: { baseUrl: 'https://old.test/v1', models: [{ id: 'old' }], headers: { 'x-old': '1' } },
        },
      },
      agents: { defaults: { model: { primary: 'other/m1', fallbacks: ['other/m2'] }, thinking: 'high' } },
      tools: { web: { search: { provider: 'brave', enabled: true } } },
      plugins: { entries: { gooftoken: { enabled: true, config: { search: true } } } },
    }
    const patch = buildConfigPatch({
      gatewayBaseUrl: 'https://gateway.test',
      catalog: models,
      selection: { ids: ['deepseek-v4.1-pro-standard'], defaultModel: 'deepseek-v4.1-pro-standard' },
      search: true,
    })
    applyConfigPatch(draft, patch)
    expect(draft.models.mode).toBe('replace')
    expect(draft.models.providers.other.models).toEqual([{ id: 'm1' }])
    expect(draft.models.providers.gooftoken).toMatchObject({
      baseUrl: 'https://gateway.test/v1',
      apiKey: 'gooftoken:default',
      headers: { 'x-old': '1' },
    })
    expect(draft.models.providers.gooftoken.models).toHaveLength(2)
    expect(draft.agents.defaults.thinking).toBe('high')
    expect(draft.agents.defaults.model.primary).toBe('gooftoken/deepseek-v4.1-pro-standard')
    expect(draft.agents.defaults.model.fallbacks).toEqual(['other/m2'])
    expect(draft.tools.web.search).toMatchObject({ provider: 'gooftoken', enabled: true })
    expect(draft.plugins.entries.gooftoken).toEqual({ enabled: true, config: { search: true } })
  })
})
