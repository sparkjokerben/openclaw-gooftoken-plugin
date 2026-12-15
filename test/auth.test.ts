import { describe, expect, it } from 'vitest'

import { GoofTokenError, GoofTokenService, createMemoryStore } from '../../gooftoken-harness-core/src/index.js'
import { createProviderAuthUi, performProviderAuth, runDeviceFlow } from '../src/auth.js'
import { authFailureFromGoofTokenError, GoofTokenAuthFailure } from '../src/failure.js'
import type { ProviderAuthContext } from '../src/openclaw-types.js'
import { parsePluginConfig } from '../src/plugin-config.js'
import { createFakeFetch } from './helpers.js'

function makeService(fetchImpl: typeof fetch, now?: () => number) {
  return new GoofTokenService({
    harness: 'openclaw-gooftoken-plugin',
    store: createMemoryStore(),
    config: { issuerUrl: 'https://issuer.test', gatewayUrl: 'https://gateway.test' },
    fetch: fetchImpl,
    now,
    sleep: async () => undefined,
  })
}

describe('device login flow', () => {
  it('polls pending/slow_down, shows the code and returns a grant', async () => {
    const fake = createFakeFetch({
      token: [
        { oauthError: 'authorization_pending' },
        { oauthError: 'slow_down' },
        { access_token: 'at-1', refresh_token: 'rt-1', token_type: 'Bearer', expires_in: 3600 },
      ],
    })
    const service = makeService(fake.fetch)
    const shown: { url: string; code: string }[] = []
    const opened: string[] = []
    const grant = await runDeviceFlow(service, {
      sleep: async () => undefined,
      showChallenge: async challenge => {
        shown.push({ url: challenge.authorizationUrl, code: challenge.userCode })
      },
      openUrl: async url => {
        opened.push(url)
      },
    })
    expect(grant.accessToken).toBe('at-1')
    expect(shown).toEqual([{ url: 'https://www.gooftoken.cloud/oidc/device?user_code=ABCD-EFGH', code: 'ABCD-EFGH' }])
    expect(opened).toEqual(['https://www.gooftoken.cloud/oidc/device?user_code=ABCD-EFGH'])
    const state = await service.getState()
    expect(state.account?.email).toBe('user@example.com')
    expect(state.pendingLogin).toBeUndefined()
    const deviceRequest = fake.requests.find(request => request.url.endsWith('/oidc/oauth2/device_authorization'))
    expect(new URLSearchParams(deviceRequest?.body ?? '').get('client_id')).toBe('openclaw-gooftoken-plugin')
    const tokenRequests = fake.requests.filter(request => request.url.endsWith('/oidc/oauth2/token'))
    expect(tokenRequests).toHaveLength(3)
    const form = new URLSearchParams(tokenRequests[0]!.body)
    expect(form.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:device_code')
    expect(form.get('device_code')).toBe('device-1')
    expect(form.get('client_id')).toBe('openclaw-gooftoken-plugin')
  })

  it('maps denied and expired device codes to provider failures', async () => {
    for (const [oauthError, reason] of [
      ['access_denied', 'device_code_denied'],
      ['expired_token', 'device_code_expired'],
    ] as const) {
      const fake = createFakeFetch({ token: [{ oauthError }] })
      const service = makeService(fake.fetch)
      let caught: unknown
      try {
        await runDeviceFlow(service, {
          sleep: async () => undefined,
          showChallenge: async () => undefined,
        })
      } catch (error) {
        caught = error
      }
      expect(caught).toBeInstanceOf(GoofTokenAuthFailure)
      expect((caught as GoofTokenAuthFailure).name).toBe('ProviderAuthFailure')
      expect((caught as GoofTokenAuthFailure).reason).toBe(reason)
      expect((await service.getState()).pendingLogin).toBeUndefined()
    }
  })

  it('cancels the pending login when the signal aborts', async () => {
    const fake = createFakeFetch({
      token: [{ oauthError: 'authorization_pending' }],
    })
    const service = makeService(fake.fetch)
    const controller = new AbortController()
    let caught: unknown
    try {
      await runDeviceFlow(service, {
        signal: controller.signal,
        sleep: async () => {
          controller.abort()
        },
        showChallenge: async () => undefined,
      })
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(Error)
    expect((caught as Error).name).toBe('AbortError')
    expect((await service.getState()).pendingLogin).toBeUndefined()
  })

  it('retries transient poll errors before succeeding', async () => {
    const fake = createFakeFetch({
      token: [
        new Error('network blip'),
        { access_token: 'at-2', refresh_token: 'rt-2', token_type: 'Bearer', expires_in: 3600 },
      ],
    })
    const service = makeService(fake.fetch)
    const grant = await runDeviceFlow(service, {
      sleep: async () => undefined,
      showChallenge: async () => undefined,
    })
    expect(grant.accessToken).toBe('at-2')
  })
})

describe('failure mapping', () => {
  it('maps malformed provisioning responses to provider_unavailable', () => {
    const failure = authFailureFromGoofTokenError(new GoofTokenError('PROVISION_MALFORMED', 'bad payload'))
    expect(failure.reason).toBe('provider_unavailable')
  })
})

describe('performProviderAuth', () => {
  function authContext(overrides: Partial<ProviderAuthContext> = {}): ProviderAuthContext & { notes: string[] } {
    const notes: string[] = []
    return {
      config: {},
      prompter: {
        note: async (message, title) => {
          notes.push(`${title ?? ''}:${message}`)
        },
      },
      openUrl: async () => undefined,
      notes,
      ...overrides,
    } as ProviderAuthContext & { notes: string[] }
  }

  it('provisions a key, returns an api_key profile, configPatch and defaultModel', async () => {
    const fake = createFakeFetch({})
    const service = makeService(fake.fetch)
    const ctx = authContext()
    const config = parsePluginConfig({})
    const result = await performProviderAuth(service, ctx, config, { sleep: async () => undefined })

    expect(result.profiles).toHaveLength(1)
    expect(result.profiles[0]).toMatchObject({
      profileId: 'gooftoken:default',
      credential: { type: 'api_key', provider: 'gooftoken', key: 'sk-test' },
      secretStorage: { kind: 'store', namePrefix: 'GOOFTOKEN_API_KEY' },
    })
    expect(result.defaultModel).toBe('gooftoken/deepseek-v4.1-pro-standard')
    expect(result.configPatch).toMatchObject({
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
    const models = result.configPatch?.models?.providers?.gooftoken?.models
    expect(models).toHaveLength(3)
    expect(models?.[0]).toMatchObject({
      id: 'deepseek-v4.1-pro-standard',
      name: 'DeepSeek V4.1 Pro -standard',
      api: 'openai-completions',
      reasoning: true,
      input: ['text'],
      contextWindow: 200000,
      maxTokens: 64000,
    })
    expect(JSON.stringify(result.configPatch)).not.toContain('sk-test')
    expect(JSON.stringify(result.notes ?? [])).not.toContain('sk-test')
    expect(result.notes?.some(note => note.includes('user@example.com'))).toBe(true)
    expect(ctx.notes[0]).toContain('ABCD-EFGH')
    expect(ctx.notes[0]).toContain('https://www.gooftoken.cloud/oidc/device')
  })

  it('skips default model and search selection for credential-only sign-in', async () => {
    const fake = createFakeFetch({})
    const service = makeService(fake.fetch)
    const ctx = authContext({ credentialOnly: true })
    const result = await performProviderAuth(service, ctx, parsePluginConfig({}), { sleep: async () => undefined })
    expect(result.defaultModel).toBeUndefined()
    expect(result.configPatch?.agents).toBeUndefined()
    expect(result.configPatch?.tools).toBeUndefined()
    expect(result.configPatch?.models?.providers?.gooftoken).toBeDefined()
  })

  it('keeps the profile when model discovery fails after provisioning', async () => {
    const fake = createFakeFetch({ models: undefined })
    const failingFetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (url.endsWith('/v1/models')) return new Response('boom', { status: 500 })
      return fake.fetch(input, init)
    }) as typeof fetch
    const service = makeService(failingFetch)
    const result = await performProviderAuth(service, authContext(), parsePluginConfig({}), {
      sleep: async () => undefined,
    })
    expect(result.profiles[0]?.credential.key).toBe('sk-test')
    expect(result.defaultModel).toBeUndefined()
    expect(result.configPatch?.models?.providers?.gooftoken?.models).toBeUndefined()
    expect(result.notes?.some(note => note.includes('gooftoken setup'))).toBe(true)
  })

  it('builds a prompter UI that includes URL and code', async () => {
    const seen: string[] = []
    const ctx = authContext({
      prompter: {
        note: async (message, title) => {
          seen.push(`${title ?? ''}:${message}`)
        },
      },
      openUrl: async url => {
        seen.push(`open:${url}`)
      },
    })
    const ui = createProviderAuthUi(ctx)
    await ui.showChallenge({
      authorizationUrl: 'https://www.gooftoken.cloud/oidc/device?user_code=ABCD',
      userCode: 'ABCD',
      expiresAt: Date.now() + 60_000,
      intervalMs: 5_000,
    })
    await ui.openUrl?.('https://www.gooftoken.cloud/oidc/device?user_code=ABCD')
    expect(seen[0]).toContain('ABCD')
    expect(seen[1]).toBe('open:https://www.gooftoken.cloud/oidc/device?user_code=ABCD')
  })
})
