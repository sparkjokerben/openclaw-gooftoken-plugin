import { GoofTokenError } from '../../gooftoken-harness-core/src/index.js'
import type { ProviderAuthFailureReason } from './openclaw-types.js'

const MAX_DETAIL_CHARS = 300

function boundedDetail(text: string | undefined): string | undefined {
  if (!text) return undefined
  const trimmed = text.trim()
  if (!trimmed) return undefined
  return trimmed.length > MAX_DETAIL_CHARS ? `${trimmed.slice(0, MAX_DETAIL_CHARS - 1)}…` : trimmed
}

/**
 * Shape-compatible `ProviderAuthFailure`: core reads `name`, `reason`, `providerDetail`
 * and `retryAfterMs` by shape, so this works without pinning a runtime SDK import.
 */
export class GoofTokenAuthFailure extends Error {
  override readonly name = 'ProviderAuthFailure'
  readonly reason: ProviderAuthFailureReason
  readonly providerDetail?: string
  readonly retryAfterMs?: number

  constructor(
    reason: ProviderAuthFailureReason,
    options: { providerDetail?: string; retryAfterMs?: number } = {},
  ) {
    super(options.providerDetail ?? reason)
    this.reason = reason
    this.providerDetail = boundedDetail(options.providerDetail)
    this.retryAfterMs = options.retryAfterMs
  }
}

export function authFailureFromGoofTokenError(
  error: unknown,
  fallback: ProviderAuthFailureReason = 'provider_unavailable',
): GoofTokenAuthFailure {
  if (error instanceof GoofTokenError) {
    const detail = error.message
    switch (error.code) {
      case 'LOGIN_EXPIRED':
        return new GoofTokenAuthFailure('device_code_expired', { providerDetail: detail })
      case 'LOGIN_DENIED':
        return new GoofTokenAuthFailure('device_code_denied', { providerDetail: detail })
      case 'LOGIN_CANCELLED':
        return new GoofTokenAuthFailure('timed_out', { providerDetail: detail })
      case 'LOGIN_REQUIRED':
        return new GoofTokenAuthFailure('grant_rejected', { providerDetail: detail })
      case 'OIDC_NETWORK':
      case 'OIDC_TIMEOUT':
        return new GoofTokenAuthFailure('network', { providerDetail: detail })
      case 'PROVISION_UNAUTHORIZED':
        return new GoofTokenAuthFailure('grant_rejected', { providerDetail: detail })
      case 'OIDC_FAILED':
      case 'PROVISION_UNAVAILABLE':
      case 'PROVISION_FAILED':
      case 'PROVISION_MALFORMED':
        return new GoofTokenAuthFailure('provider_unavailable', { providerDetail: detail })
      default:
        return new GoofTokenAuthFailure(fallback, { providerDetail: detail })
    }
  }
  const message = error instanceof Error ? error.message : String(error)
  return new GoofTokenAuthFailure(fallback, { providerDetail: message })
}

export function abortReason(signal: AbortSignal | undefined): Error {
  const reason: unknown = signal?.reason
  if (reason instanceof Error) return reason
  const error = new Error('GoofToken device login cancelled.')
  error.name = 'AbortError'
  return error
}
