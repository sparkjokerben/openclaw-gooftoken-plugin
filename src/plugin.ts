import { createDeviceAuthMethod } from './auth.js'
import { loadProviderCatalog, loadUnifiedCatalog } from './catalog.js'
import { createCliRegistrar } from './cli.js'
import { API_KEY_ENV, DISPLAY_NAME, PLUGIN_ID, PLUGIN_VERSION, PROVIDER_ID } from './constants.js'
import type { OpenClawPluginApi, OpenClawPluginDefinition, PluginServiceDeps } from './openclaw-types.js'
import { pluginConfigFromApi } from './plugin-config.js'
import { createGoofTokenService } from './service.js'
import { fetchGoofTokenUsageSnapshot, resolveUsageAuth } from './usage.js'
import { createGoofTokenWebSearchProvider } from './web-search-provider.js'

export const PLUGIN_DESCRIPTION =
  'GoofToken account device login, API key provisioning, quota, live model catalog and gt-search web search.'

export function registerGoofTokenPlugin(api: OpenClawPluginApi, deps: PluginServiceDeps = {}): void {
  const config = pluginConfigFromApi(api)
  const service = createGoofTokenService(config, deps)
  const logger = deps.logger ?? api.logger

  api.registerProvider({
    id: PROVIDER_ID,
    label: DISPLAY_NAME,
    envVars: [API_KEY_ENV],
    auth: [
      createDeviceAuthMethod(service, config, {
        logger,
        now: deps.now,
        sleep: deps.sleep,
      }),
    ],
    catalog: {
      order: 'simple',
      liveModelDiscovery: true,
      run: ctx => loadProviderCatalog(ctx, config, service, { fetch: deps.fetch, logger }),
    },
    resolveUsageAuth: ctx => resolveUsageAuth(config, service, ctx),
    fetchUsageSnapshot: ctx => fetchGoofTokenUsageSnapshot(config, service, ctx),
  })

  api.registerModelCatalogProvider({
    provider: PROVIDER_ID,
    kinds: ['text'],
    liveCatalog: ctx => loadUnifiedCatalog(ctx, config, service, { fetch: deps.fetch, logger }),
  })

  api.registerWebSearchProvider(
    createGoofTokenWebSearchProvider(config, service, { fetch: deps.fetch }),
  )

  api.registerCli(createCliRegistrar({ config, service, api }), {
    commands: ['gooftoken'],
    descriptors: [
      {
        name: 'gooftoken',
        description: 'GoofToken account, quota, models, search and setup',
        hasSubcommands: true,
      },
    ],
  })
}

export function createPluginDefinition(deps: PluginServiceDeps = {}): OpenClawPluginDefinition {
  return {
    id: PLUGIN_ID,
    name: DISPLAY_NAME,
    description: PLUGIN_DESCRIPTION,
    version: PLUGIN_VERSION,
    register(api) {
      registerGoofTokenPlugin(api, deps)
    },
  }
}
