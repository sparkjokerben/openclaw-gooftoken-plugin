import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import {
  GoofTokenService,
  createMemoryStore,
} from '../../gooftoken-harness-core/src/index.js'
import type {
  OpenClawPluginApi,
  OpenClawPluginCliRegistrar,
  ProviderPlugin,
  UnifiedModelCatalogProviderPlugin,
  WebSearchProviderPlugin,
} from '../src/openclaw-types.js'
import { createPluginDefinition, registerGoofTokenPlugin } from '../src/plugin.js'
import { createFakeFetch } from './helpers.js'

describe('GoofToken OpenClaw plugin registration', () => {
  it('registers provider, usage hooks, model catalog, web search and CLI', () => {
    const fake = createFakeFetch({})
    const service = new GoofTokenService({
      harness: 'openclaw-gooftoken-plugin',
      store: createMemoryStore(),
      config: { issuerUrl: 'https://issuer.test', gatewayUrl: 'https://gateway.test' },
      fetch: fake.fetch,
    })
    let provider: ProviderPlugin | undefined
    let catalogProvider: UnifiedModelCatalogProviderPlugin | undefined
    let searchProvider: WebSearchProviderPlugin | undefined
    let cliRegistrar: OpenClawPluginCliRegistrar | undefined
    let cliOptions: unknown
    const api: OpenClawPluginApi = {
      id: 'gooftoken',
      name: 'GoofToken',
      config: {},
      pluginConfig: {},
      logger: { info: () => undefined, warn: () => undefined, error: () => undefined },
      runtime: {
        config: {
          mutateConfigFile: async () => ({}),
        },
      },
      registerProvider(value) {
        provider = value
      },
      registerModelCatalogProvider(value) {
        catalogProvider = value
      },
      registerWebSearchProvider(value) {
        searchProvider = value
      },
      registerCli(registrar, opts) {
        cliRegistrar = registrar
        cliOptions = opts
      },
    }
    registerGoofTokenPlugin(api, { service, fetch: fake.fetch })
    expect(provider?.id).toBe('gooftoken')
    expect(provider?.label).toBe('GoofToken')
    expect(provider?.envVars).toEqual(['GOOFTOKEN_API_KEY'])
    expect(provider?.auth[0]).toMatchObject({ id: 'device', kind: 'device_code' })
    expect(provider?.catalog?.liveModelDiscovery).toBe(true)
    expect(typeof provider?.resolveUsageAuth).toBe('function')
    expect(typeof provider?.fetchUsageSnapshot).toBe('function')
    expect(catalogProvider).toMatchObject({ provider: 'gooftoken', kinds: ['text'] })
    expect(typeof catalogProvider?.liveCatalog).toBe('function')
    expect(searchProvider?.id).toBe('gooftoken')
    expect(searchProvider?.credentialPath).toBe('plugins.entries.gooftoken.config.webSearch.apiKey')
    expect(typeof cliRegistrar).toBe('function')
    expect(cliOptions).toMatchObject({ commands: ['gooftoken'] })
  })

  it('creates a plugin definition matching the manifest id', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }
    const manifest = JSON.parse(readFileSync(new URL('../openclaw.plugin.json', import.meta.url), 'utf8')) as { version: string }
    const definition = createPluginDefinition()
    expect(definition.id).toBe('gooftoken')
    expect(definition.name).toBe('GoofToken')
    expect(definition.version).toBe(pkg.version)
    expect(manifest.version).toBe(pkg.version)
    expect(typeof definition.register).toBe('function')
  })
})
