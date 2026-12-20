// Build the npm package into dist/: the library and CLI as ES modules for Node (dependencies stay external),
// the browser player and compiler as one script each, and type declarations.   pnpm build (under tsx: it imports src/publish.ts)
import { build } from 'vite'
import { builtinModules } from 'node:module'
import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync, chmodSync } from 'node:fs'

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const external = [...builtinModules, ...builtinModules.map((m) => `node:${m}`), ...Object.keys({ ...pkg.dependencies, ...pkg.optionalDependencies, ...pkg.peerDependencies }), 'vite', 'playwright']
rmSync('dist', { recursive: true, force: true })
await build({ logLevel: 'warn', configFile: false, build: {
  outDir: 'dist', emptyOutDir: false, minify: false, target: 'node22', ssr: true,
  lib: { entry: { index: 'src/index.ts', props: 'src/props.ts', export: 'src/export.ts', publish: 'src/publish.ts', capture: 'src/capture.ts', generate: 'src/generate.ts', cli: 'src/cli.ts' }, formats: ['es'] },
  rollupOptions: { external: (id) => external.some((e) => id === e || id.startsWith(`${e}/`)) },
} })
await build({ logLevel: 'warn', configFile: false, build: { outDir: 'dist', emptyOutDir: false, minify: true, lib: { entry: 'src/player.ts', formats: ['iife'], name: 'UIMotion', fileName: () => 'player.js' } } })
// the browser compiler the player loads on its first set(): it must sit next to player.js
{ const { compilerBundle } = await import('../src/publish.ts'); writeFileSync('dist/compiler.js', await compilerBundle()) }
for (const bin of ['cli', 'capture', 'generate']) { const f = `dist/${bin}.js`, s = readFileSync(f, 'utf8'); if (!s.startsWith('#!')) writeFileSync(f, `#!/usr/bin/env node\n${s}`); chmodSync(f, 0o755) }
execFileSync('npx', ['tsc', '-p', 'tsconfig.build.json'], { stdio: 'inherit' })
console.log('dist/ built')
