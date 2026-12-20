// The compiler for the browser, loaded by the player on its first `set()` (kept out of player.js so a
// player that never changes parameters stays small). Same compile as the CLI: fonts come in as bytes.
import { compile } from './compile'
import { createMeasurer, type Measurer } from './text'
import type { Compiled, Source } from './model'
import type { ParamValues } from './params'

let cached: { fonts: Record<string, Uint8Array>; m: Measurer } | undefined

/** Re-bind `params` and compile `source` (as exported to source.json); `fonts` maps each font `src` to its bytes. */
export function recompile(source: Source, params: ParamValues, fonts: Record<string, Uint8Array>): Compiled {
  if (cached?.fonts !== fonts) cached = { fonts, m: createMeasurer(source.fonts, '.', (src) => fonts[src]) } // parse each face once
  return compile(source, { baseDir: '.', params, measurer: cached.m })
}
