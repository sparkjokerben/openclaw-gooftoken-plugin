import { describe, expect, it } from 'vitest'

import {
  GoofTokenService,
  createMemoryStore,
  type GatewayUsage,
} from '../../gooftoken-harness-core/src/index.js'
import type {
  ProviderFetchUsageSnapshotContext,
  ProviderResolveUsageAuthContext,
} from '../src/openclaw-types.js'
import { parsePluginConfig } from '../src/plugin-config.js'
import { fetchGoofTokenUsageSnapshot, mapUsageSnapshot, resolveUsageAuth } from '../src/usage.js'
import { createFakeFetch } from './helpers.js'

const usage: GatewayUsage = {
  mode: 'subscription',
  valid: true,
  planName: 'Pro',
  unit: 'CNY',
  remaining: 12.5,
  balance: 10,
  rewardBalance: 2,
  availableBalance: 12,
  tier: {
    tierCode: 'pro',
    tierName: 'Pro',
    tierRank: 3,
    fiveHourEnabled: true,
    weeklyEnabled: true,
    monthlyEnabled: true,
    quota5hCny: 12.5,
    quotaWeeklyCny: 100,
    weeklyUsedCny: 42,
    quotaMonthlyCny: 300,
    monthlyUsedCny: 90,
    quotaRemainingCny: 12.5,
    quotaWindowStart: '2026-12-01T00:00:00Z',
    quotaWindowEnd: '2027-01-01T00:00:00Z',
    weeklyWindowStart: '2026-12-14T00:00:00Z',
    weeklyWindowEnd: '2026-12-20T00:00:00Z',
    expiresAt: '2027-01-01T00:00:00Z',
  },
  keyQuota: { limit: 50, used: 10, remaining: 40, unit: 'CNY' },
  todayCostCny: 1.5,
  totalCostCny: 20,
  observedAt: Date.now(),
}

function makeService(fetchImpl: typeof fetch) {
  return new GoofTokenService({
    harness: 'openclaw-gooftoken-plugin',
    store: createMemoryStore(),
    config: { issuerUrl: 'https://issuer.test', gatewayUrl: 'https://gateway.test' },
    fetch: fetchImpl,
  })
}

describe('usage snapshot mapping', () => {
  it('maps quota windows, billing and plan metadata', () => {
    const snapshot = mapUsageSnapshot(usage, { accountEmail: 'user@example.com' })
    expect(snapshot.provider).toBe('gooftoken')
    expect(snapshot.displayName).toBe('GoofToken')
    expect(snapshot.plan).toBe('Pro')
    expect(snapshot.accountEmail).toBe('user@example.com')
    expect(snapshot.windows).toEqual([
      { label: '每周额度', usedPercent: 42, resetAt: Date.parse('2026-12-20T00:00:00Z') },
      { label: '每月额度', usedPercent: 30, resetAt: Date.parse('2027-01-01T00:00:00Z') },
    ])
    expect(snapshot.billing).toEqual([
      { type: 'balance', label: '可用余额', amount: 12, unit: 'CNY' },
      { type: 'budget', label: 'Key 额度', used: 10, limit: 50, unit: 'CNY' },
      { type: 'spend', label: '今日消费', amount: 1.5, unit: 'CNY', period: 'day' },
      { type: 'spend', label: '累计消费', amount: 20, unit: 'CNY' },
    ])
    expect(snapshot.summary).toContain('GoofToken Pro')
    expect(snapshot.summary).toContain('周 42%')
    expect(snapshot.summary).toContain('余额 ¥12.00')
    expect(snapshot.error).toBeUndefined()
  })

  it('marks invalid keys and tolerates missing tier data', () => {
    const snapshot = mapUsageSnapshot({ mode: 'unrestricted', valid: false, planName: '', unit: 'CNY', observedAt: 1 })
    expect(snapshot.windows).toEqual([])
    expect(snapshot.error).toBe('GoofToken API Key 当前不可用。')
    expect(snapshot.billing).toBeUndefined()
  })
})

describe('usage auth resolution', () => {
  function ctx(overrides: Partial<ProviderResolveUsageAuthContext> = {}): ProviderResolveUsageAuthContext {
    return { config: {}, env: {}, provider: 'gooftoken', ...overrides }
  }

  it('prefers host auth-profile candidates, then falls back to plugin state', async () => {
    const fake = createFakeFetch({})
    const service = makeService(fake.fetch)
    const config = parsePluginConfig({})
    const fromHost = await resolveUsageAuth(config, service, ctx({
      resolveApiKeyCandidatesFromConfigAndStore: async () => ['sk-host', 'sk-other'],
    }))
    expect(fromHost).toEqual({ token: 'sk-host' })

    await service.setManualCredential('sk-state')
    const fromState = await resolveUsageAuth(config, service, ctx())
    expect(fromState).toMatchObject({ token: 'sk-state' })
    expect(await resolveUsageAuth(config, service, ctx({ requiredAuthProfileId: 'gooftoken:default' }))).toBeNull()
  })
})

describe('fetchGoofTokenUsageSnapshot', () => {
  function fetchContext(token: string, overrides: Partial<ProviderFetchUsageSnapshotContext> = {}): ProviderFetchUsageSnapshotContext {
    return {
      token,
      config: {},
      env: {},
      provider: 'gooftoken',
      timeoutMs: 5000,
      fetchFn: createFakeFetch({}).fetch,
      ...overrides,
    }
  }

  it('fetches /v1/usage with the resolved token', async () => {
    const fake = createFakeFetch({})
    const service = makeService(fake.fetch)
    const config = parsePluginConfig({ gatewayUrl: 'https://gateway.test' })
    const snapshot = await fetchGoofTokenUsageSnapshot(config, service, fetchContext('sk-usage', {
      fetchFn: fake.fetch,
      email: 'user@example.com',
      authProfileId: 'gooftoken:default',
    }))
    expect(snapshot.provider).toBe('gooftoken')
    expect(snapshot.windows).toHaveLength(2)
    expect(snapshot.accountEmail).toBe('user@example.com')
    expect(snapshot.authProfileId).toBe('gooftoken:default')
    expect(snapshot.error).toBeUndefined()
    const request = fake.requests.find(entry => entry.url.endsWith('/v1/usage'))
    expect(request?.headers.get('authorization')).toBe('Bearer sk-usage')
  })

  it('returns an error snapshot instead of throwing on HTTP failures', async () => {
    const failingFetch = (async () => new Response('down', { status: 503 })) as typeof fetch
    const service = makeService(failingFetch)
    const config = parsePluginConfig({ gatewayUrl: 'https://gateway.test' })
    const snapshot = await fetchGoofTokenUsageSnapshot(config, service, fetchContext('sk-usage', { fetchFn: failingFetch }))
    expect(snapshot.provider).toBe('gooftoken')
    expect(snapshot.windows).toEqual([])
    expect(snapshot.error).toContain('HTTP 503')
    expect(snapshot.error).not.toContain('sk-usage')
  })

  it('reports cancellation without issuing a request', async () => {
    const fake = createFakeFetch({})
    const service = makeService(fake.fetch)
    const controller = new AbortController()
    controller.abort()
    const snapshot = await fetchGoofTokenUsageSnapshot(
      parsePluginConfig({ gatewayUrl: 'https://gateway.test' }),
      service,
      fetchContext('sk-usage', { fetchFn: fake.fetch, signal: controller.signal }),
    )
    expect(snapshot.error).toContain('取消')
    expect(fake.requests).toHaveLength(0)
  })
})
