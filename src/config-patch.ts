import type { OpenClawConfig, ProviderAuthConfigPatch } from './openclaw-types.js'

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function cloneValue<T>(value: T): T {
  if (Array.isArray(value)) return value.map(item => cloneValue(item)) as T
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {}
    for (const [key, nested] of Object.entries(value)) out[key] = cloneValue(nested)
    return out as T
  }
  return value
}

function mergeInto(target: Record<string, unknown>, patch: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue
    const existing = target[key]
    if (isPlainObject(existing) && isPlainObject(value)) {
      mergeInto(existing, value)
    } else {
      target[key] = cloneValue(value)
    }
  }
}

/** Merge a GoofToken config patch into a mutable OpenClaw config draft (objects merge, arrays replace). */
export function applyConfigPatch<T extends OpenClawConfig>(draft: T, patch: ProviderAuthConfigPatch): T {
  mergeInto(draft, patch)
  return draft
}
