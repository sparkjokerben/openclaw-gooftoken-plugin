import { describe, expect, it } from 'vitest'

import {
  GoofTokenService,
  createMemoryStore,
} from '../../gooftoken-harness-core/src/index.js'
import { parsePluginConfig } from '../src/plugin-config.js'
import {
  createGoofTokenSearchTool,
  mapSearchResponse,
  readSearchArgs,
  runGoofTokenSearch,
} from '../src/search.js'
import { createGoofTokenWebSearchProvider } from '../src/web-search-provider.js'
import { createFakeFetch } from './helpers.js'

function makeService(fetchImpl: typeof fetch) {
  return new GoofTokenService({
    harness: 'openclaw-gooftoken-plugin',
    store: createMemoryStore(),
    config: { issuerUrl: 'https://issuer.test', gatewayUrl: 'https://gateway.test' },
    fetch: fetchImpl,
  })
}

describe('search argument parsing', () => {
  it('requires a query and validates count', () => {
    expect(readSearchArgs({ query: '  go 1.23 ', count: 7 }, { maxResults: 5, timeoutSeconds: 30 })).toEqual({
      query: 'go 1.23',
      count: 7,
      timeoutMs: 30000,
    })
    expect(() => readSearchArgs({}, { maxResults: 5, timeoutSeconds: 30 })).toThrow('query is required.')
    expect(() => readSearchArgs({ query: 'x', count: 0 }, { maxResults: 5, timeoutSeconds: 30 })).toThrow('count must be an integer')
    expect(() => readSearchArgs({ query: 'x', count: 11 }, { maxResults: 5, timeoutSeconds: 30 })).toThrow('count must be an integer')
    expect(() => readSearchArgs({ query: 'x', count: 2.5 }, { maxResults: 5, timeoutSeconds: 30 })).toThrow('count must be an integer')
    expect(readSearchArgs({ query: 'x' }, {
      maxResults: 5,
      timeoutSeconds: 30,
      searchConfig: { maxResults: 9, timeoutSeconds: 12 },
    })).toEqual({ query: 'x', count: 9, timeoutMs: 12000 })
  })
})

describe('search response mapping', () => {
  it('maps gt-search web_search_result blocks to OpenClaw results', () => {
    const response = {
      query: 'go 1.23',
      observedAt: 1,
      results: [
        { title: 'Go 1.23', url: 'https://go.dev/blog/go1.23', snippet: 'release notes', pageAge: '2026-01-02' },
        { title: 'No snippet', url: 'https://www.example.com/a', snippet: '' },
      ],
    }
    const mapped = mapSearchResponse(response, 123)
    expect(mapped).toEqual({
      query: 'go 1.23',
      provider: 'gooftoken',
      count: 2,
      tookMs: 123,
      results: [
        { title: 'Go 1.23', url: 'https://go.dev/blog/go1.23', snippet: 'release notes', pageAge: '2026-01-02', siteName: 'go.dev' },
        { title: 'No snippet', url: 'https://www.example.com/a', snippet: '', siteName: 'example.com' },
      ],
      externalContent: { untrusted: true, source: 'web_search', wrapped: true, provider: 'gooftoken' },
    })
  })
})

describe('GoofToken web search tool', () => {
  it('runs non-streaming /v1/messages with gt-search and web_search_20250305', async () => {
    const fake = createFakeFetch({})
    const service = makeService(fake.fetch)
    const result = await runGoofTokenSearch({
      query: 'go 1.23',
      count: 3,
      timeoutMs: 5000,
      config: parsePluginConfig({ gatewayUrl: 'https://gateway.test' }),
      service,
      env: { GOOFTOKEN_API_KEY: 'sk-env' },
      fetch: fake.fetch,
      now: () => 1000,
    })
    expect(result).toMatchObject({
      query: 'go 1.23',
      provider: 'gooftoken',
      count: 1,
      tookMs: 0,
      externalContent: { untrusted: true, source: 'web_search', wrapped: true, provider: 'gooftoken' },
    })
    expect((result.results as any[])[0]).toMatchObject({
      title: 'Go 1.23',
      url: 'https://go.dev/blog/go1.23',
      snippet: 'release notes',
      pageAge: '2026-01-02',
      siteName: 'go.dev',
    })
    const request = fake.requests.find(entry => entry.url.endsWith('/v1/messages'))
    expect(request?.headers.get('authorization')).toBe('Bearer sk-env')
    expect(JSON.parse(request!.body)).toMatchObject({
      model: 'gt-search',
      tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 3 }],
    })
  })

  it('fails with a login hint when no credential exists', async () => {
    const fake = createFakeFetch({})
    const service = makeService(fake.fetch)
    await expect(runGoofTokenSearch({
      query: 'x',
      count: 5,
      timeoutMs: 5000,
      config: parsePluginConfig({ gatewayUrl: 'https://gateway.test' }),
      service,
      env: {},
      fetch: fake.fetch,
    })).rejects.toThrow('openclaw models auth login --provider gooftoken --method device')
    expect(fake.requests).toHaveLength(0)
  })

  it('honors cancellation and exposes an OpenClaw tool definition', async () => {
    const fake = createFakeFetch({})
    const service = makeService(fake.fetch)
    const tool = createGoofTokenSearchTool(
      parsePluginConfig({ gatewayUrl: 'https://gateway.test', webSearch: { apiKey: 'sk-config', maxResults: 4 } }),
      service,
      { fetch: fake.fetch, env: {} },
    )
    expect(tool.parameters).toMatchObject({ required: ['query'] })
    const result = await tool.execute({ query: 'go 1.23' }, { signal: new AbortController().signal })
    expect(result.count).toBe(1)
    const request = fake.requests.find(entry => entry.url.endsWith('/v1/messages'))
    expect(request?.headers.get('authorization')).toBe('Bearer sk-config')
    expect(JSON.parse(request!.body)).toMatchObject({ tools: [{ max_uses: 4 }] })

    const aborted = new AbortController()
    aborted.abort()
    await expect(tool.execute({ query: 'x' }, { signal: aborted.signal })).rejects.toThrow()
  })

  it('exposes web search provider credential wiring', () => {
    const fake = createFakeFetch({})
    const service = makeService(fake.fetch)
    const provider = createGoofTokenWebSearchProvider(parsePluginConfig({}), service, { fetch: fake.fetch })
    expect(provider.id).toBe('gooftoken')
    expect(provider.authProviderId).toBe('gooftoken')
    expect(provider.credentialPath).toBe('plugins.entries.gooftoken.config.webSearch.apiKey')
    expect(provider.envVars).toEqual(['GOOFTOKEN_API_KEY'])
    expect(provider.getCredentialValue?.({ apiKey: 'sk-top' })).toBe('sk-top')
    expect(provider.getCredentialValue?.({ gooftoken: { apiKey: 'sk-scoped' } })).toBe('sk-scoped')
    const target: Record<string, unknown> = {}
    provider.setCredentialValue(target, 'sk-new')
    expect(target.apiKey).toBe('sk-new')
    const configTarget: Record<string, any> = {}
    provider.setConfiguredCredentialValue?.(configTarget, 'sk-cfg')
    expect(provider.getConfiguredCredentialValue?.(configTarget)).toBe('sk-cfg')
    expect(provider.createTool({ searchConfig: { maxResults: 2 } })).not.toBeNull()
  })
})
