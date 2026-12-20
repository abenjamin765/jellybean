// Where a production's font or image file is. Paths are relative to the project (baseDir); a file the project
// doesn't have is looked for in this package, so the bundled Inter (`INTER`) works from an installed copy too.
// Only node:fs and node:path, which the browser compiler bundle stubs (src/stub-node.ts).
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

// src/ in the repo, dist/ when installed: both one level down. (Not node:url: the browser bundle has no stub for it.)
const pkg = decodeURIComponent(new URL('..', import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1')

export const assetPath = (baseDir: string, src: string) => {
  const own = resolve(baseDir, src)
  return existsSync(own) ? own : existsSync(resolve(pkg, src)) ? resolve(pkg, src) : own
}
