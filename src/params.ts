// Exposed parameters. A Source may contain `{{name}}` in any string; `params` declares each name's type and
// default. Binding happens before layout, so a longer product name re-measures, re-lays-out and re-aims
// every cue exactly like hand-edited source would. A string that is exactly one placeholder takes the
// value's type (so `"{{cardWidth}}"` can become a number); otherwise values are spliced into the text.
import type { Diagnostic, Source, Value } from './model'

export interface Param { type: 'string' | 'number' | 'color'; default: Value; description?: string; min?: number; max?: number }
export type ParamValues = Record<string, Value>

const ONE = /^\{\{([\w.-]+)\}\}$/
const ANY = /\{\{([\w.-]+)\}\}/g
const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/

/** A typed placeholder for authoring in TS: `width: p('cardWidth')`. */
export const p = <T = never>(name: string) => `{{${name}}}` as unknown as T

export function bind(src: Source, values: ParamValues = {}): { source: Source; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = []
  const err = (code: string, message: string, path?: string) => diagnostics.push({ level: 'error', code, message, path })
  const decl = src.params ?? {}
  for (const k of Object.keys(values)) if (!decl[k]) err('unknown-param', `"${k}" is not a parameter of this production (has: ${Object.keys(decl).join(', ') || 'none'})`, `params.${k}`)
  const resolved: ParamValues = {}
  for (const [k, d] of Object.entries(decl)) {
    const v = values[k] ?? d.default
    const bad = d.type === 'number' ? typeof v !== 'number' || (d.min !== undefined && v < d.min) || (d.max !== undefined && v > d.max)
      : d.type === 'color' ? typeof v !== 'string' || !HEX.test(v) : typeof v !== 'string'
    if (bad) { err('param-value', `"${k}" must be a ${d.type}${d.min !== undefined || d.max !== undefined ? ` in [${d.min ?? '-∞'}, ${d.max ?? '∞'}]` : ''}, got ${JSON.stringify(v)}`, `params.${k}`); resolved[k] = d.default }
    else resolved[k] = v
  }
  const get = (name: string, path: string) => {
    if (name in resolved) return resolved[name]
    err('missing-param', `"{{${name}}}" has no declaration in params`, path)
    return undefined
  }
  const walk = (x: unknown, path: string): unknown => {
    if (typeof x === 'string') {
      const one = ONE.exec(x)
      if (one) return get(one[1], path) ?? x
      return x.replace(ANY, (all, name) => String(get(name, path) ?? all))
    }
    if (Array.isArray(x)) return x.map((v, i) => walk(v, `${path}[${i}]`))
    if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v, `${path}.${k}`)]))
    return x
  }
  const { params, ...rest } = src
  const out = walk(rest, 'source') as Source
  return { source: { ...out, params }, diagnostics }
}
