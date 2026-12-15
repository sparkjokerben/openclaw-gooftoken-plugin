import { existsSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')

async function loadEsbuild() {
  try {
    return await import('esbuild')
  } catch {
    // Local checkouts may not have installed this package's node_modules yet.
  }
  const candidates = []
  if (process.env.ESBUILD_MODULE) candidates.push(process.env.ESBUILD_MODULE)
  let dir = packageDir
  while (true) {
    candidates.push(join(dir, 'node_modules/esbuild/lib/main.js'))
    const pnpmDir = join(dir, 'node_modules/.pnpm')
    if (existsSync(pnpmDir)) {
      for (const entry of readdirSync(pnpmDir).filter(name => name.startsWith('esbuild@')).sort()) {
        candidates.push(join(pnpmDir, entry, 'node_modules/esbuild/lib/main.js'))
      }
    }
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue
    return await import(pathToFileURL(candidate).href)
  }
  throw new Error('esbuild not found; install dependencies or set ESBUILD_MODULE to esbuild lib/main.js')
}

const esbuild = await loadEsbuild()
await esbuild.build({
  absWorkingDir: packageDir,
  entryPoints: ['src/index.ts'],
  outfile: 'dist/index.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: ['openclaw/plugin-sdk/*'],
  logLevel: 'info',
})
