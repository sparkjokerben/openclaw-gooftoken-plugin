/** Minimal local copy of the OpenClaw 2026.12.11 plugin SDK surface used by this package. */
import type { ConfigOverrides, Logger, GoofTokenService } from '../../gooftoken-harness-core/src/index.js'

export interface PluginLogger {
  debug?: (message: string) => void
  info: (message: string) => void
  warn: (message: string) => void
  error: (message: string) => void
}

export type ProviderAuthFailureReason =
  | 'consent_denied'
  | 'admin_blocked'
  | 'device_code_expired'
  | 'device_code_denied'
  | 'paste_wrong_attempt'
  | 'paste_sign_in_page'
  | 'paste_no_code'
  | 'callback_port_busy'
  | 'secure_origin_unavailable'
  | 'relay_denied'
  | 'grant_rejected'
  | 'client_misconfigured'
  | 'scope_missing'
  | 'network'
  | 'provider_unavailable'
  | 'rate_limited'
  | 'timed_out'
  | 'host_network_blocked'
  | 'refresh_rejected'
  | 'account_unavailable'

export interface ModelDefinitionRow {
  id: string
  name: string
  api?: string
  reasoning?: boolean
  input?: Array<'text' | 'image' | 'audio' | 'video' | 'document'>
  cost?: { input: number; output: number; cacheRead: number; cacheWrite: number }
  contextWindow?: number
  maxTokens?: number
  headers?: Record<string, string>
  compat?: Record<string, unknown>
}

export interface ModelProviderConfig {
  baseUrl: string
  api?: string
  apiKey?: string
  models: ModelDefinitionRow[]
  [key: string]: unknown
}

export type OpenClawConfig = Record<string, any>

export interface ProviderAuthProfile {
  profileId: string
  credential: { type: 'api_key'; provider: string; key: string; [key: string]: unknown }
  secretStorage?: { kind: 'store'; namePrefix: string }
}

export interface ProviderAuthConfigPatch {
  models?: {
    mode?: 'merge' | 'replace'
    providers?: Record<string, Partial<ModelProviderConfig>>
    [key: string]: unknown
  }
  agents?: { defaults?: { model?: { primary?: string; fallbacks?: string[] }; [key: string]: unknown }; [key: string]: unknown }
  tools?: { web?: { search?: { provider?: string; [key: string]: unknown }; [key: string]: unknown }; [key: string]: unknown }
  plugins?: Record<string, unknown>
  [key: string]: unknown
}

export interface ProviderAuthResult {
  profiles: ProviderAuthProfile[]
  configPatch?: ProviderAuthConfigPatch
  defaultModel?: string
  notes?: string[]
}

export interface WizardDeviceCodeParams {
  title: string
  code: string
  expiresInMinutes?: number
  message?: string
}

export interface WizardPrompter {
  note: (message: string, title?: string) => Promise<void>
  deviceCode?: (params: WizardDeviceCodeParams) => Promise<void>
  openUrl?: (url: string) => Promise<void>
  confirm?: (params: { title: string; message: string; initialValue?: boolean }) => Promise<boolean>
}

export interface ProviderAuthContext {
  config: OpenClawConfig
  credentialsOnly?: boolean
  credentialOnly?: boolean
  env?: NodeJS.ProcessEnv
  prompter: WizardPrompter
  signal?: AbortSignal
  assertCurrent?: () => void
  openUrl: (url: string) => Promise<void>
  oauth?: unknown
  runtime?: unknown
  [key: string]: unknown
}

export interface ProviderAuthMethod {
  id: string
  label: string
  hint?: string
  kind: 'oauth' | 'api_key' | 'token' | 'device_code' | 'custom'
  run: (ctx: ProviderAuthContext) => Promise<ProviderAuthResult>
}

export interface ProviderCatalogContext {
  signal?: AbortSignal
  config: OpenClawConfig
  env: NodeJS.ProcessEnv
  resolveProviderApiKey: (providerId?: string) => {
    apiKey?: string
    discoveryApiKey?: string
    profileId?: string
    mode?: 'api_key' | 'oauth' | 'token'
  }
  [key: string]: unknown
}

export interface ExtensibleProviderCatalog {
  order?: 'simple' | 'profile' | 'paired' | 'late'
  liveModelDiscovery?: boolean
  run: (ctx: ProviderCatalogContext) => Promise<{ provider: ModelProviderConfig } | null | undefined>
}

export interface UnifiedModelCatalogEntry {
  kind: 'text'
  provider: string
  model: string
  label?: string
  source: 'manifest' | 'provider-index' | 'static' | 'live' | 'cache' | 'configured' | 'runtime-refresh'
  [key: string]: unknown
}

export interface UnifiedModelCatalogProviderPlugin {
  provider: string
  kinds: readonly ['text']
  liveCatalog?: (
    ctx: ProviderCatalogContext,
  ) => Promise<readonly UnifiedModelCatalogEntry[] | null | undefined>
}

export interface ProviderUsageAuthToken {
  token: string
  accountId?: string
  subscriptionType?: string
  rateLimitTier?: string
  email?: string
  authProfileId?: string
  [key: string]: unknown
}

export type ProviderResolvedUsageAuth = ProviderUsageAuthToken | { handled: true }

export interface ProviderResolveUsageAuthContext {
  signal?: AbortSignal
  config: OpenClawConfig
  env: NodeJS.ProcessEnv
  provider: string
  requiredAuthProfileId?: string
  resolveApiKeyFromConfigAndStore?: (params?: { providerIds?: string[]; envDirect?: Array<string | undefined> }) => string | undefined
  resolveApiKeyCandidatesFromConfigAndStore?: (params?: {
    providerIds?: string[]
    envDirect?: Array<string | undefined>
  }) => Promise<string[]>
  resolveOAuthToken?: (params?: { provider?: string; excludeProfileIds?: string[] }) => Promise<ProviderUsageAuthToken | null>
  [key: string]: unknown
}

export interface ProviderFetchUsageSnapshotContext extends ProviderUsageAuthToken {
  requiredAuthProfileId?: string
  signal?: AbortSignal
  config: OpenClawConfig
  env: NodeJS.ProcessEnv
  provider: string
  authProfileId?: string
  timeoutMs: number
  fetchFn: typeof fetch
  [key: string]: unknown
}

export interface UsageWindow {
  label: string
  groupLabel?: string
  usedPercent: number
  resetAt?: number
}

export type ProviderUsageBilling =
  | { type: 'balance'; label?: string; amount: number; unit: string }
  | { type: 'spend'; label?: string; amount: number; unit: string; period?: string; resetAt?: number }
  | { type: 'budget'; label?: string; used: number; limit: number; unit: string; period?: string; resetAt?: number }

export interface ProviderUsageSnapshot {
  provider: string
  displayName: string
  windows: UsageWindow[]
  billing?: ProviderUsageBilling[]
  summary?: string
  plan?: string
  accountEmail?: string
  authProfileId?: string
  error?: string
}

export interface WebSearchProviderToolExecutionContext {
  signal?: AbortSignal
  assertCurrent?: () => void
  modelSelection?: { provider: string; model: string; authProfileId?: string }
}

export interface WebSearchProviderToolDefinition {
  description: string
  parameters: Record<string, unknown>
  execute: (args: Record<string, unknown>, context?: WebSearchProviderToolExecutionContext) => Promise<Record<string, unknown>>
}

export interface WebSearchProviderContext {
  config?: OpenClawConfig
  searchConfig?: Record<string, unknown>
  agentDir?: string
  runtimeMetadata?: unknown
}

export interface WebSearchProviderPlugin {
  id: string
  label: string
  hint: string
  requiresCredential?: boolean
  credentialLabel?: string
  envVars: string[]
  placeholder: string
  signupUrl: string
  docsUrl?: string
  autoDetectOrder?: number
  credentialPath: string
  inactiveSecretPaths?: string[]
  getCredentialValue: (config?: Record<string, unknown>) => unknown
  setCredentialValue: (configTarget: Record<string, unknown>, value: unknown) => void
  getConfiguredCredentialValue?: (config?: OpenClawConfig) => unknown
  setConfiguredCredentialValue?: (configTarget: OpenClawConfig, value: unknown) => void
  getConfiguredCredentialFallback?: (config?: OpenClawConfig) => { path: string; value: unknown } | undefined
  configPath?: readonly string[] | null
  onboardingScopes?: readonly 'text-inference'[]
  authProviderId?: string
  createTool: (ctx: WebSearchProviderContext) => WebSearchProviderToolDefinition | null
}

export interface ProviderPlugin {
  id: string
  label: string
  docsPath?: string
  envVars?: string[]
  auth: ProviderAuthMethod[]
  catalog?: ExtensibleProviderCatalog
  resolveUsageAuth?: (ctx: ProviderResolveUsageAuthContext) => Promise<ProviderResolvedUsageAuth | null | undefined> | ProviderResolvedUsageAuth | null | undefined
  fetchUsageSnapshot?: (
    ctx: ProviderFetchUsageSnapshotContext,
  ) => Promise<ProviderUsageSnapshot | null | undefined> | ProviderUsageSnapshot | null | undefined
}

export interface OpenClawPluginCliContext {
  program: {
    command(name: string): any
  }
  parentPath: readonly string[]
  config: OpenClawConfig
  workspaceDir?: string
  logger: PluginLogger
}

export type OpenClawPluginCliRegistrar = (ctx: OpenClawPluginCliContext) => void | Promise<void>

export interface OpenClawPluginCliRegistrationOptions {
  parentPath?: readonly []
  commands?: readonly string[]
  descriptors?: readonly {
    name: string
    description: string
    hasSubcommands: boolean
    machineOutput?: (params: { argv: readonly string[]; stdoutIsTTY: boolean }) => boolean
  }[]
}

export interface OpenClawPluginApi {
  id: string
  name: string
  version?: string
  description?: string
  registrationMode?: string
  config: OpenClawConfig
  pluginConfig?: Record<string, unknown>
  logger: PluginLogger
  runtime: {
    config: {
      mutateConfigFile: <T = void>(params: {
        afterWrite: { mode: 'auto' } | { mode: 'restart'; reason: string } | { mode: 'none'; reason: string }
        mutate: (draft: OpenClawConfig, context?: unknown) => Promise<T | void> | T | void
      }) => Promise<{ result?: T } & Record<string, unknown>>
    }
    state?: {
      openKeyedStoreV2?: (options: unknown, authority?: unknown) => unknown
    }
    [key: string]: unknown
  }
  registerProvider(provider: ProviderPlugin): void
  registerModelCatalogProvider(provider: UnifiedModelCatalogProviderPlugin): void
  registerWebSearchProvider(provider: WebSearchProviderPlugin): void
  registerCli(registrar: OpenClawPluginCliRegistrar, opts?: OpenClawPluginCliRegistrationOptions): void
  [key: string]: unknown
}

export interface OpenClawPluginDefinition {
  id: string
  name: string
  description: string
  version?: string
  configSchema?: Record<string, unknown>
  register: (api: OpenClawPluginApi) => void
}

export interface PluginServiceDeps {
  service?: GoofTokenService
  fetch?: typeof fetch
  now?: () => number
  sleep?: (ms: number) => Promise<void>
  logger?: PluginLogger
  configOverrides?: ConfigOverrides
  coreLogger?: Logger
}
