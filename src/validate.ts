// JSON Schema validation (R06) for portable productions. Schemas are generated from src/model.ts
// (`pnpm schema`), so the types and the published contract cannot drift; a test checks they're current.
// Sources are validated after parameters are bound (a numeric `{{w}}` is only a number once bound).
import { Ajv, type ErrorObject } from 'ajv'
import { readFileSync } from 'node:fs'
import { bind } from './params'
import type { Compiled, Diagnostic, Source } from './model'

const load = (name: string) => JSON.parse(readFileSync(new URL(`../schema/${name}.schema.json`, import.meta.url), 'utf8'))
const ajv = new Ajv({ allErrors: true, strict: false })
const checkSource = ajv.compile<Source>(load('source'))
const checkCompiled = ajv.compile<Compiled>(load('compiled'))

const toDiagnostics = (errors: ErrorObject[] | null | undefined): Diagnostic[] =>
  (errors ?? []).slice(0, 20).map((e) => ({ level: 'error', code: 'schema', message: `${e.instancePath || '/'} ${e.message}${e.params && 'additionalProperty' in e.params ? `: ${e.params.additionalProperty}` : ''}`, path: e.instancePath }))

export function validateSource(x: unknown): Diagnostic[] {
  if (!x || typeof x !== 'object' || !('stage' in x)) return [{ level: 'error', code: 'schema', message: 'not a production source' }]
  const b = bind(x as Source)
  if (b.diagnostics.length) return b.diagnostics
  return checkSource(b.source) ? [] : toDiagnostics(checkSource.errors)
}

export function validateCompiled(x: unknown): Diagnostic[] {
  return checkCompiled(x) ? [] : toDiagnostics(checkCompiled.errors)
}
