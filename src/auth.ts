import type {
  GatewayModel,
  GoofTokenService,
  Grant,
  LoginChallenge,
  ModelSelection,
} from '../../gooftoken-harness-core/src/index.js'
import { buildConfigPatch, openClawModelRef } from './catalog.js'
import { API_KEY_ENV, PROVIDER_ID } from './constants.js'
import { abortReason, authFailureFromGoofTokenError, GoofTokenAuthFailure } from './failure.js'
import type {
  PluginLogger,
  ProviderAuthContext,
  ProviderAuthMethod,
  ProviderAuthResult,
} from './openclaw-types.js'
import { normalizeGatewayBaseUrl, type GoofTokenPluginConfig } from './plugin-config.js'

export interface AuthUi {
  showChallenge(challenge: LoginChallenge): Promise<void>
  openUrl?(url: string): Promise<void>
  signal?: AbortSignal
  now?: () => number
  sleep?: (ms: number) => Promise<void>
  maxTransientFailures?: number
}

export interface AuthDeps {
  logger?: PluginLogger
  now?: () => number
  sleep?: (ms: number) => Promise<void>
}

function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(abortReason(signal))
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer)
      reject(abortReason(signal))
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function waitFor(ms: number, signal: AbortSignal | undefined, sleep?: (ms: number) => Promise<void>): Promise<void> {
  if (signal?.aborted) return Promise.reject(abortReason(signal))
  if (ms <= 0) return Promise.resolve()
  if (!sleep) return abortableSleep(ms, signal)
  return new Promise((resolve, reject) => {
    let settled = false
    const onAbort = () => {
      if (settled) return
      settled = true
      reject(abortReason(signal))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    Promise.resolve(sleep(ms)).then(
      () => {
        if (settled) return
        settled = true
        signal?.removeEventListener('abort', onAbort)
        resolve()
      },
      (error: unknown) => {
        if (settled) return
        settled = true
        signal?.removeEventListener('abort', onAbort)
        reject(error)
      },
    )
  })
}

/** RFC 8628 device authorization polling with cancellation and bounded transient retries. */
export async function runDeviceFlow(service: GoofTokenService, ui: AuthUi): Promise<Grant> {
  const signal = ui.signal
  const now = ui.now ?? Date.now
  const maxTransientFailures = ui.maxTransientFailures ?? 8
  try {
    if (signal?.aborted) throw abortReason(signal)
    const challenge = await service.beginLogin()
    await ui.showChallenge(challenge)
    if (ui.openUrl) {
      try {
        await ui.openUrl(challenge.authorizationUrl)
      } catch {
        // The URL is already shown through the prompter; browser launch is best-effort.
      }
    }
    let failures = 0
    while (now() < challenge.expiresAt) {
      if (signal?.aborted) throw abortReason(signal)
      const poll = await service.pollLogin()
      if (poll.status === 'authorized') return poll.grant
      if (poll.status === 'pending') {
        failures = 0
        const remaining = Math.max(challenge.expiresAt - now(), 0)
        await waitFor(Math.min(Math.max(poll.challenge.intervalMs, 1_000), remaining), signal, ui.sleep)
        continue
      }
      if (poll.status === 'error' && poll.retryable) {
        failures += 1
        if (failures >= maxTransientFailures) {
          throw new GoofTokenAuthFailure('network', { providerDetail: poll.message })
        }
        await waitFor(Math.min(1_000 * failures, 5_000), signal, ui.sleep)
        continue
      }
      if (poll.status === 'expired') {
        throw new GoofTokenAuthFailure('device_code_expired', { providerDetail: poll.message })
      }
      if (poll.status === 'denied') {
        throw new GoofTokenAuthFailure('device_code_denied', { providerDetail: poll.message })
      }
      if (poll.status === 'cancelled') {
        throw new GoofTokenAuthFailure('timed_out', { providerDetail: poll.message })
      }
      throw new GoofTokenAuthFailure('provider_unavailable', { providerDetail: poll.message })
    }
    await service.cancelLogin().catch(() => undefined)
    throw new GoofTokenAuthFailure('device_code_expired', { providerDetail: 'GoofToken 设备授权已过期，请重新登录。' })
  } catch (error) {
    if (signal?.aborted) {
      await service.cancelLogin().catch(() => undefined)
      throw abortReason(signal)
    }
    if (error instanceof GoofTokenAuthFailure) throw error
    throw authFailureFromGoofTokenError(error)
  }
}

export function createProviderAuthUi(ctx: ProviderAuthContext): AuthUi {
  return {
    signal: ctx.signal,
    async showChallenge(challenge) {
      await ctx.prompter.note(
        [
          `打开授权页：${challenge.authorizationUrl}`,
          `确认代码：${challenge.userCode}`,
          '在浏览器中确认后，本次登录会自动完成。',
        ].join('\n'),
        'GoofToken 设备登录',
      )
    },
    async openUrl(url) {
      if (typeof ctx.openUrl === 'function') await ctx.openUrl(url)
      else if (ctx.prompter.openUrl) await ctx.prompter.openUrl(url)
    },
  }
}

export async function performProviderAuth(
  service: GoofTokenService,
  ctx: ProviderAuthContext,
  config: GoofTokenPluginConfig,
  deps: AuthDeps = {},
): Promise<ProviderAuthResult> {
  const ui = createProviderAuthUi(ctx)
  ui.now = deps.now
  ui.sleep = deps.sleep
  await runDeviceFlow(service, ui)

  let credentials
  try {
    credentials = await service.ensureCredentials()
  } catch (error) {
    throw authFailureFromGoofTokenError(error)
  }

  let catalog: GatewayModel[] | undefined
  let selection: ModelSelection | undefined
  try {
    const snapshot = await service.setupSnapshot()
    catalog = snapshot.catalog
    selection = snapshot.selection
  } catch (error) {
    deps.logger?.warn(`GoofToken 模型目录尚未就绪：${error instanceof Error ? error.message : String(error)}`)
  }

  const connectionOnly = ctx.credentialOnly === true || ctx.credentialsOnly === true
  const gatewayBaseUrl = normalizeGatewayBaseUrl(credentials.gatewayBaseUrl)
  const configPatch = buildConfigPatch({
    gatewayBaseUrl,
    catalog,
    selection,
    search: config.search,
    connectionOnly,
  })
  const account = credentials.account
  const notes: string[] = []
  const accountLabel = account?.email || account?.name
  if (accountLabel) notes.push(`已登录 GoofToken 账号：${accountLabel}${account?.tierName ? `（${account.tierName}）` : ''}。`)
  if (!catalog) {
    notes.push('模型目录暂不可用，已保存凭据；恢复网络后运行 `openclaw gooftoken setup` 更新模型配置。')
  } else if (connectionOnly) {
    notes.push('已保存 GoofToken 凭据；可在 OpenClaw 模型选择器中选择 gooftoken 模型。')
  } else if (selection?.defaultModel) {
    notes.push(`默认模型：${openClawModelRef(selection.defaultModel)}；可用 openclaw models 切换。`)
  }

  return {
    profiles: [
      {
        profileId: 'gooftoken:default',
        credential: { type: 'api_key', provider: PROVIDER_ID, key: credentials.key },
        secretStorage: { kind: 'store', namePrefix: API_KEY_ENV },
      },
    ],
    configPatch,
    ...(selection?.defaultModel && !connectionOnly ? { defaultModel: openClawModelRef(selection.defaultModel) } : {}),
    ...(notes.length > 0 ? { notes } : {}),
  }
}

export function createDeviceAuthMethod(
  service: GoofTokenService,
  config: GoofTokenPluginConfig,
  deps: AuthDeps = {},
): ProviderAuthMethod {
  return {
    id: 'device',
    label: 'GoofToken 账号（设备码登录）',
    hint: '浏览器确认设备码，自动签发 AI API Key',
    kind: 'device_code',
    async run(ctx) {
      return await performProviderAuth(service, ctx, config, deps)
    },
  }
}
