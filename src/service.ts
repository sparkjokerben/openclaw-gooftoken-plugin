import {
  GoofTokenService,
  silentLogger,
  type Logger,
} from '../../gooftoken-harness-core/src/index.js'
import { HARNESS_ID } from './constants.js'
import type { PluginLogger, PluginServiceDeps } from './openclaw-types.js'
import { coreConfigOverrides, type GoofTokenPluginConfig } from './plugin-config.js'

function formatArgs(args: unknown[]): string {
  return args.map(arg => (typeof arg === 'string' ? arg : String(arg))).join(' ')
}

export function toCoreLogger(logger?: PluginLogger): Logger {
  if (!logger) return silentLogger
  return {
    debug: logger.debug ? (...args) => logger.debug!(formatArgs(args)) : () => undefined,
    info: (...args) => logger.info(formatArgs(args)),
    warn: (...args) => logger.warn(formatArgs(args)),
    error: (...args) => logger.error(formatArgs(args)),
  }
}

export function createGoofTokenService(
  config: GoofTokenPluginConfig,
  deps: PluginServiceDeps = {},
): GoofTokenService {
  if (deps.service) return deps.service
  return new GoofTokenService({
    harness: HARNESS_ID,
    statePath: config.statePath,
    config: { ...coreConfigOverrides(config), ...deps.configOverrides },
    logger: deps.coreLogger ?? toCoreLogger(deps.logger),
    fetch: deps.fetch,
    now: deps.now,
    sleep: deps.sleep,
  })
}
