import {
  compactStatusLine,
  fetchGatewayUsage,
  usedPercent,
  type GatewayUsage,
  type GoofTokenService,
} from '../../gooftoken-harness-core/src/index.js'
import { API_KEY_ENV, DISPLAY_NAME, PROVIDER_ID } from './constants.js'
import type {
  ProviderFetchUsageSnapshotContext,
  ProviderResolveUsageAuthContext,
  ProviderResolvedUsageAuth,
  ProviderUsageBilling,
  ProviderUsageSnapshot,
  UsageWindow,
} from './openclaw-types.js'
import { resolveGatewayUrl, type GoofTokenPluginConfig } from './plugin-config.js'

function resetAt(value: string | undefined): number | undefined {
  if (!value) return undefined
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
}

export function mapUsageSnapshot(
  usage: GatewayUsage,
  meta: { accountEmail?: string; authProfileId?: string } = {},
): ProviderUsageSnapshot {
  const tier = usage.tier
  const windows: UsageWindow[] = []
  if (tier?.weeklyEnabled) {
    windows.push({
      label: '每周额度',
      usedPercent: usedPercent(tier.weeklyUsedCny, tier.quotaWeeklyCny),
      ...(resetAt(tier.weeklyWindowEnd) ? { resetAt: resetAt(tier.weeklyWindowEnd) } : {}),
    })
  }
  if (tier?.monthlyEnabled) {
    windows.push({
      label: '每月额度',
      usedPercent: usedPercent(tier.monthlyUsedCny, tier.quotaMonthlyCny),
      ...(resetAt(tier.quotaWindowEnd) ? { resetAt: resetAt(tier.quotaWindowEnd) } : {}),
    })
  }

  const billing: ProviderUsageBilling[] = []
  if (usage.availableBalance !== undefined) {
    billing.push({ type: 'balance', label: '可用余额', amount: usage.availableBalance, unit: 'CNY' })
  } else {
    if (usage.balance !== undefined) {
      billing.push({ type: 'balance', label: '钱包余额', amount: usage.balance, unit: 'CNY' })
    }
    if (usage.rewardBalance !== undefined) {
      billing.push({ type: 'balance', label: '返利余额', amount: usage.rewardBalance, unit: 'CNY' })
    }
  }
  if (usage.keyQuota && usage.keyQuota.limit > 0) {
    billing.push({
      type: 'budget',
      label: 'Key 额度',
      used: usage.keyQuota.used,
      limit: usage.keyQuota.limit,
      unit: usage.keyQuota.unit || 'CNY',
    })
  }
  if (usage.todayCostCny !== undefined) {
    billing.push({ type: 'spend', label: '今日消费', amount: usage.todayCostCny, unit: 'CNY', period: 'day' })
  }
  if (usage.totalCostCny !== undefined) {
    billing.push({ type: 'spend', label: '累计消费', amount: usage.totalCostCny, unit: 'CNY' })
  }

  const plan = tier?.tierName || tier?.tierCode || usage.planName || (usage.mode && usage.mode !== 'unknown' ? usage.mode : '')
  const summary = compactStatusLine(usage)
  return {
    provider: PROVIDER_ID,
    displayName: DISPLAY_NAME,
    windows,
    ...(billing.length > 0 ? { billing } : {}),
    ...(plan ? { plan } : {}),
    ...(summary ? { summary } : {}),
    ...(meta.accountEmail ? { accountEmail: meta.accountEmail } : {}),
    ...(meta.authProfileId ? { authProfileId: meta.authProfileId } : {}),
    ...(usage.valid ? {} : { error: 'GoofToken API Key 当前不可用。' }),
  }
}

export async function resolveUsageAuth(
  config: GoofTokenPluginConfig,
  service: GoofTokenService,
  ctx: ProviderResolveUsageAuthContext,
): Promise<ProviderResolvedUsageAuth | null> {
  void config
  if (ctx.requiredAuthProfileId) return null
  const env = ctx.env ?? process.env
  const params = { providerIds: [PROVIDER_ID], envDirect: [env[API_KEY_ENV]] }
  let token: string | undefined
  if (typeof ctx.resolveApiKeyCandidatesFromConfigAndStore === 'function') {
    const candidates = await ctx.resolveApiKeyCandidatesFromConfigAndStore(params)
    token = candidates?.find(value => typeof value === 'string' && value.trim())?.trim()
  }
  if (!token && typeof ctx.resolveApiKeyFromConfigAndStore === 'function') {
    token = ctx.resolveApiKeyFromConfigAndStore(params)?.trim()
  }
  if (token) return { token }
  const state = await service.getState().catch(() => undefined)
  const stored = state?.credential?.value?.trim()
  if (stored) return { token: stored, ...(state?.account?.email ? { email: state.account.email } : {}) }
  return null
}

export async function fetchGoofTokenUsageSnapshot(
  config: GoofTokenPluginConfig,
  service: GoofTokenService,
  ctx: ProviderFetchUsageSnapshotContext,
): Promise<ProviderUsageSnapshot> {
  const env = ctx.env ?? process.env
  const needsState = !config.gatewayUrl && !env.GOOFTOKEN_GATEWAY
  const state = needsState ? await service.getState().catch(() => undefined) : undefined
  const gatewayBaseUrl = resolveGatewayUrl(config, env, state?.credential?.gatewayBaseUrl)
  const accountEmail = ctx.email ?? state?.account?.email
  const authProfileId = ctx.authProfileId ?? ctx.requiredAuthProfileId
  if (ctx.signal?.aborted) {
    return {
      provider: PROVIDER_ID,
      displayName: DISPLAY_NAME,
      windows: [],
      error: 'GoofToken 额度请求已取消。',
      ...(accountEmail ? { accountEmail } : {}),
    }
  }
  try {
    const usage = await fetchGatewayUsage(gatewayBaseUrl, ctx.token, {
      fetch: ctx.fetchFn,
      timeoutMs: Number.isFinite(ctx.timeoutMs) && ctx.timeoutMs > 0 ? ctx.timeoutMs : 10_000,
    })
    return mapUsageSnapshot(usage, { accountEmail, authProfileId })
  } catch (error) {
    return {
      provider: PROVIDER_ID,
      displayName: DISPLAY_NAME,
      windows: [],
      error: error instanceof Error ? error.message : 'GoofToken 额度读取失败。',
      ...(accountEmail ? { accountEmail } : {}),
      ...(authProfileId ? { authProfileId } : {}),
    }
  }
}
