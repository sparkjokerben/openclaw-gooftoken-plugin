import { chmod, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import type { GoofTokenService } from '../../gooftoken-harness-core/src/index.js'
import { formatModelCatalog, formatSearchResults, formatStatus, formatUsage } from '../../gooftoken-harness-core/src/index.js'
import { buildConfigPatch, openClawModelRef } from './catalog.js'
import { applyConfigPatch } from './config-patch.js'
import type { OpenClawPluginApi, OpenClawPluginCliContext, OpenClawPluginCliRegistrar } from './openclaw-types.js'
import type { GoofTokenPluginConfig } from './plugin-config.js'

interface SetupBackup {
  version: 1
  primary?: string | null
  searchProvider?: string | null
  providerExisted: boolean
  createdAt: number
}

function asRecord(value: unknown): Record<string, any> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, any> : undefined
}

function backupPath(service: GoofTokenService): string | undefined {
  return service.statePath ? join(dirname(service.statePath), 'openclaw-setup-backup.json') : undefined
}

async function writeBackup(service: GoofTokenService, backup: SetupBackup): Promise<void> {
  const path = backupPath(service)
  if (!path) return
  const dir = dirname(path)
  await mkdir(dir, { recursive: true, mode: 0o700 })
  await writeFile(path, `${JSON.stringify(backup, null, 2)}\n`, { mode: 0o600 })
  await chmod(path, 0o600).catch(() => undefined)
}

async function readBackup(service: GoofTokenService): Promise<SetupBackup | undefined> {
  const path = backupPath(service)
  if (!path) return undefined
  try {
    const parsed: unknown = JSON.parse(await readFile(path, 'utf8'))
    const record = asRecord(parsed)
    if (!record || record.version !== 1) return undefined
    return record as unknown as SetupBackup
  } catch {
    return undefined
  }
}

function readSetupState(draft: Record<string, any>): Omit<SetupBackup, 'version' | 'createdAt' | 'providerExisted'> {
  const model = asRecord(asRecord(asRecord(draft.agents)?.defaults)?.model)
  const search = asRecord(asRecord(asRecord(draft.tools)?.web)?.search)
  return {
    primary: typeof model?.primary === 'string' ? model.primary : null,
    searchProvider: typeof search?.provider === 'string' ? search.provider : null,
  }
}

function out(text: string): void {
  process.stdout.write(text.endsWith('\n') ? text : `${text}\n`)
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function parseBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') {
    if (value === 'true' || value === '1' || value === 'yes') return true
    if (value === 'false' || value === '0' || value === 'no') return false
  }
  return fallback
}

function parseIdList(value: unknown): string[] {
  if (typeof value !== 'string') return []
  return value.split(',').map(item => item.trim()).filter(Boolean)
}

function withGuard<T extends unknown[]>(handler: (...args: T) => Promise<void>): (...args: T) => Promise<void> {
  return async (...args: T) => {
    try {
      await handler(...args)
    } catch (error) {
      process.stderr.write(`错误：${errorText(error)}\n`)
      process.exitCode = 1
    }
  }
}

export interface CliRegistrationDeps {
  config: GoofTokenPluginConfig
  service: GoofTokenService
  api: OpenClawPluginApi
}

export async function writeOpenClawSetup(
  api: OpenClawPluginApi,
  service: GoofTokenService,
  config: GoofTokenPluginConfig,
  options: { ids?: string[]; defaultModel?: string; search?: boolean } = {},
) {
  const snapshot = await service.setupSnapshot(options.ids, options.defaultModel ?? '')
  const search = options.search ?? config.search
  const patch = buildConfigPatch({
    gatewayBaseUrl: snapshot.credentials.gatewayBaseUrl,
    catalog: snapshot.catalog,
    selection: snapshot.selection,
    search,
  })
  let previous: ReturnType<typeof readSetupState> | undefined
  let providerExisted = false
  await api.runtime.config.mutateConfigFile({
    afterWrite: { mode: 'auto' },
    mutate(draft) {
      previous = readSetupState(draft)
      providerExisted = Boolean(asRecord(asRecord(draft.models)?.providers)?.gooftoken)
      applyConfigPatch(draft, patch)
    },
  })
  if (previous && !(await readBackup(service))) {
    await writeBackup(service, {
      version: 1,
      ...previous,
      providerExisted,
      createdAt: Date.now(),
    })
  }
  return { snapshot, search, patch }
}

export function registerGoofTokenCli(ctx: OpenClawPluginCliContext, deps: CliRegistrationDeps): void {
  const { config, service, api } = deps
  const root = ctx.program
    .command('gooftoken')
    .description('GoofToken account, quota, models, search and setup')

  root
    .command('status')
    .description('Show GoofToken login, account and model selection status')
    .option('--json', 'Output JSON')
    .action(withGuard(async (options: { json?: boolean }) => {
      const status = await service.status()
      if (options.json) out(JSON.stringify(status, null, 2))
      else out(formatStatus(status).join('\n'))
    }))

  root
    .command('usage')
    .description('Show GoofToken quota and balance')
    .option('--json', 'Output JSON')
    .option('--force', 'Bypass the short usage cache')
    .action(withGuard(async (options: { json?: boolean; force?: boolean }) => {
      const usage = await service.usage({ force: options.force === true })
      if (options.json) out(JSON.stringify(usage, null, 2))
      else out(formatUsage(usage).join('\n'))
    }))

  root
    .command('models')
    .description('List GoofToken models and selection')
    .option('--json', 'Output JSON')
    .option('--force', 'Bypass the short catalog cache')
    .option('--selected-only', 'Only show selected models')
    .action(withGuard(async (options: { json?: boolean; force?: boolean; selectedOnly?: boolean }) => {
      const [catalog, state] = await Promise.all([
        service.models({ force: options.force === true }),
        service.getState(),
      ])
      const selection = state.selection
      const filtered = options.selectedOnly && selection
        ? catalog.filter(model => selection.ids.includes(model.id))
        : catalog
      if (options.json) out(JSON.stringify({ models: filtered, selection: selection ?? null }, null, 2))
      else out(formatModelCatalog(filtered, selection).join('\n'))
    }))

  root
    .command('search <query...>')
    .description('Run a GoofToken gt-search web search')
    .option('--limit <n>', 'Number of results (1-20)', '5')
    .option('--json', 'Output JSON')
    .action(withGuard(async (query: string[], options: { limit?: string; json?: boolean }) => {
      const text = query.join(' ').trim()
      if (!text) throw new Error('用法：openclaw gooftoken search <关键词>')
      const limit = Number(options.limit ?? 5)
      const response = await service.search(text, Number.isFinite(limit) ? limit : 5)
      if (options.json) out(JSON.stringify(response, null, 2))
      else out(formatSearchResults(response))
    }))

  root
    .command('teardown')
    .description('Restore the primary model and search provider saved before OpenClaw setup')
    .option('--json', 'Output JSON')
    .action(withGuard(async (options: { json?: boolean }) => {
      const backup = await readBackup(service)
      if (!backup) {
        out('没有找到 OpenClaw setup 备份；未修改配置。')
        return
      }
      const restored: { primary: boolean; search: boolean; provider: boolean } = { primary: false, search: false, provider: false }
      await api.runtime.config.mutateConfigFile({
        afterWrite: { mode: 'auto' },
        mutate(draft) {
          const model = asRecord(asRecord(asRecord(draft.agents)?.defaults)?.model)
          if (model && (model.primary === undefined || String(model.primary).startsWith('gooftoken/'))) {
            if (backup.primary === null) delete model.primary
            else model.primary = backup.primary
            restored.primary = true
          }
          const search = asRecord(asRecord(asRecord(draft.tools)?.web)?.search)
          if (search && (search.provider === undefined || search.provider === 'gooftoken')) {
            if (backup.searchProvider === null) delete search.provider
            else search.provider = backup.searchProvider
            restored.search = true
          }
          const providers = asRecord(asRecord(draft.models)?.providers)
          if (!backup.providerExisted && providers) {
            delete providers.gooftoken
            restored.provider = true
          }
        },
      })
      const path = backupPath(service)
      if (path) await rm(path, { force: true })
      if (options.json) out(JSON.stringify(restored, null, 2))
      else out('已恢复 OpenClaw 的 primary model、搜索 provider 与 GoofToken provider 配置（仅恢复仍由本插件设置的值）。')
    }))

  root
    .command('setup')
    .description('Write GoofToken model provider, default model and web search settings to OpenClaw config')
    .option('--models <ids>', 'Comma-separated model ids to enable')
    .option('--default <id>', 'Default model id')
    .option('--search <boolean>', 'Select GoofToken for tools.web.search.provider', String(config.search))
    .option('--json', 'Output JSON')
    .action(withGuard(async (options: { models?: string; default?: string; search?: string; json?: boolean }) => {
      const ids = parseIdList(options.models)
      const search = parseBoolean(options.search, config.search)
      const { snapshot, search: appliedSearch } = await writeOpenClawSetup(api, service, config, {
        ids,
        defaultModel: options.default,
        search,
      })
      const defaultModel = snapshot.selection.defaultModel
      if (options.json) {
        out(JSON.stringify({
          provider: 'gooftoken',
          models: snapshot.selection.ids,
          defaultModel,
          defaultModelRef: defaultModel ? openClawModelRef(defaultModel) : null,
          search: appliedSearch,
          gatewayBaseUrl: snapshot.credentials.gatewayBaseUrl,
        }, null, 2))
        return
      }
      out(`已更新 OpenClaw 配置：${snapshot.selection.ids.length} 个模型，默认 ${defaultModel ? openClawModelRef(defaultModel) : '未设置'}。`)
      out(appliedSearch ? '网页搜索：GoofToken（gooftoken）。' : '网页搜索：未选择 GoofToken（保留现有 provider）。')
      out('API Key 保存在 OpenClaw auth profile 中，未写入 openclaw.json。')
    }))
}

export function createCliRegistrar(deps: CliRegistrationDeps): OpenClawPluginCliRegistrar {
  return (ctx: OpenClawPluginCliContext) => {
    registerGoofTokenCli(ctx, deps)
  }
}
