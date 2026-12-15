import type { GoofTokenService } from '../../gooftoken-harness-core/src/index.js'
import { API_KEY_ENV, PROVIDER_ID, WEB_SEARCH_PROVIDER_ID } from './constants.js'
import type { WebSearchProviderPlugin } from './openclaw-types.js'
import type { GoofTokenPluginConfig } from './plugin-config.js'
import { createGoofTokenSearchTool, type SearchDeps } from './search.js'

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

export function createGoofTokenWebSearchProvider(
  config: GoofTokenPluginConfig,
  service: GoofTokenService,
  deps: SearchDeps = {},
): WebSearchProviderPlugin {
  return {
    id: WEB_SEARCH_PROVIDER_ID,
    label: 'GoofToken',
    hint: 'GoofToken gt-search · uses your GoofToken account or GOOFTOKEN_API_KEY',
    requiresCredential: true,
    credentialLabel: 'GoofToken API Key',
    envVars: [API_KEY_ENV],
    placeholder: 'sk-...',
    signupUrl: 'https://www.gooftoken.cloud',
    docsUrl: 'https://www.gooftoken.cloud',
    autoDetectOrder: 60,
    authProviderId: PROVIDER_ID,
    credentialPath: 'plugins.entries.gooftoken.config.webSearch.apiKey',
    configPath: ['webSearch'],
    onboardingScopes: ['text-inference'],
    getCredentialValue: (searchConfig) => {
      const record = asRecord(searchConfig)
      if (!record) return undefined
      if (record.apiKey !== undefined) return record.apiKey
      return asRecord(record[PROVIDER_ID])?.apiKey
    },
    setCredentialValue: (target, value) => {
      target.apiKey = value
    },
    getConfiguredCredentialValue: (openClawConfig) => {
      const entry = asRecord(openClawConfig?.plugins)
      const entries = asRecord(entry?.entries)
      const plugin = asRecord(entries?.[PROVIDER_ID])
      const pluginConfig = asRecord(plugin?.config)
      const webSearch = asRecord(pluginConfig?.webSearch)
      return webSearch?.apiKey
    },
    setConfiguredCredentialValue: (configTarget, value) => {
      const plugins = asRecord(configTarget.plugins) ?? (configTarget.plugins = {})
      const entries = asRecord(plugins.entries) ?? (plugins.entries = {})
      const plugin = asRecord(entries[PROVIDER_ID]) ?? (entries[PROVIDER_ID] = {})
      const pluginConfig = asRecord(plugin.config) ?? (plugin.config = {})
      const webSearch = asRecord(pluginConfig.webSearch) ?? (pluginConfig.webSearch = {})
      webSearch.apiKey = value
    },
    createTool: (ctx) =>
      createGoofTokenSearchTool(config, service, {
        ...deps,
        searchConfig: ctx.searchConfig,
      }),
  }
}
