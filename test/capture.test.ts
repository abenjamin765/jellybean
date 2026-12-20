// Product capture → generated prop library: tokens, named parts, measured states, actions, manifest, fidelity.
import { describe, expect, it, beforeAll } from 'vitest'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { capture, robotsAllows, type ProductSpec } from '../src/capture'
import { writeLibrary } from '../src/generate'
import { compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { renderPNG } from '../src/export'
import { column, cursor, production, sequence, state, wait } from '../src/author'
import { INTER } from '../src/props'

describe('robots.txt', () => {
  it('generic group, longest match wins', () => {
    const r = 'User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /private\nAllow: /private/ok\n'
    expect(robotsAllows(r, '/jobs')).toBe(true)
    expect(robotsAllows(r, '/private/x')).toBe(false)
    expect(robotsAllows(r, '/private/ok/1')).toBe(true)
    expect(robotsAllows('User-agent: *\nDisallow: /\n', '/anything')).toBe(false)
    expect(robotsAllows('', '/x')).toBe(true)
  })
  it('a URL whose robots.txt disallows generic agents is refused before the page is loaded', async () => {
    let pageHits = 0
    const srv = createServer((req, res) => { if (req.url === '/robots.txt') res.end('User-agent: *\nDisallow: /\n'); else { pageHits++; res.end('<p>hi</p>') } })
    await new Promise<void>((ok) => srv.listen(0, ok))
    const port = (srv.address() as { port: number }).port
    try { await expect(capture(`http://127.0.0.1:${port}/page`)).rejects.toThrow(/robots\.txt/) } finally { srv.close() }
    expect(pageHits).toBe(0)
  })
})

describe('capture + generate (fixture product, set in Inter)', () => {
  let spec: ProductSpec, dir: string, lib: Record<string, (o?: object) => any>, manifest: any
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'capture-'))
    spec = await capture('test/fixtures/product/inter.html', { outDir: dir })
    const r = writeLibrary(spec, join(dir, 'lib'), { product: 'Fieldnote' })
    // the generated module imports the engine relatively: put it where that import resolves
    const mod = join(process.cwd(), 'out', `capture-test-${process.pid}.ts`)
    writeFileSync(mod, readFileSync(r.moduleFile, 'utf8').replace(/from '[./]+\/src\//g, "from '../src/"))
    lib = await import(mod)
    manifest = r.manifest
  }, 60_000)

  it('tokens: page, surface, ink, muted, line and primary roles', () => {
    expect(spec.tokens.roles).toMatchObject({ page: '#f3f1ec', surface: '#ffffff', muted: '#666666', line: '#e3e1dc', primary: '#1d5bd8', primaryInk: '#ffffff' })
    expect(spec.fonts.map((f) => f.family)).toContain('Inter')
  })
  it('components and named parts from BEM classes, test ids and aria labels', () => {
    expect(spec.components.map((c) => c.name)).toEqual(['nav', 'toast', 'role-card', 'role-card-list', 'role-detail'])
    const detail = manifest.props.find((p: any) => p.name === 'role-detail')
    expect(detail.parts.map((p: any) => p.path)).toEqual(expect.arrayContaining(['title', 'meta', 'actions.quick-apply', 'actions.quick-apply.label', 'actions.more', 'about']))
  })
  it('measured states: hover / pressed / focus, forced without clicking', () => {
    const detail = manifest.props.find((p: any) => p.name === 'role-detail')
    expect(detail.states).toEqual(expect.arrayContaining([
      { part: 'actions.quick-apply', state: 'hover', changes: ['fill'] },
      { part: 'actions.quick-apply', state: 'pressed', changes: ['fill'] },
      { part: 'actions.quick-apply', state: 'focus', changes: ['stroke'] },
    ]))
    const search = spec.components[0].tree.children.find((c) => c.name === 'search')!
    expect(search.states?.focus?.['']).toMatchObject({ fill: '#ffffff', stroke: '#1d5bd8' })
  })
  it('semantic actions with the cue that performs them', () => {
    const acts = manifest.props.flatMap((p: any) => p.actions.map((a: any) => `${p.name}:${a.part}:${a.verb}`))
    expect(acts).toEqual(expect.arrayContaining(['nav:search:type', 'nav:item-2:click', 'role-detail:actions.quick-apply:click', 'role-detail:actions.more:open', 'role-card::select', 'role-detail:actions.save:click']))
  })
  it('generated props compile, take text and state overrides, and animate states', () => {
    const film = compile(production({ size: [800, 300], fonts: INTER, tail: 100, stage: column({}, lib.RoleDetail({ id: 'job', text: { title: 'Staff Designer' } })), script: sequence(wait(100), state('job.actions.quick-apply', 'hover', { duration: 200 })) }), { baseDir: '.' })
    expect(film.diagnostics).toEqual([])
    const v = evaluate(film, film.duration).values
    expect(v['job.actions.quick-apply:fill']).toBe('#1647ab')
    expect(JSON.stringify(film.scene)).toContain('Staff Designer')
  })
  it('fidelity: generated props render close to the captured elements (SSIM)', () => {
    const ssim = (a: string, b: string) => +execFileSync('sh', ['-c', `ffmpeg -hide_banner -i "${a}" -i "${b}" -lavfi '[0]format=rgb24[x];[1]format=rgb24[y];[x][y]ssim' -f null - 2>&1 | grep -o 'All:[0-9.]*' | cut -c5-`], { encoding: 'utf8' })
    const scores: Record<string, number> = {}
    for (const [name, factory] of [['role-card', 'RoleCard'], ['role-card-list', 'RoleCardList'], ['role-detail', 'RoleDetail']]) {
      const p = manifest.props.find((x: any) => x.name === name)
      const c = compile(production({ size: p.size, fonts: INTER, background: spec.tokens.roles.page, tail: 10, stage: column({}, lib[factory]()), script: sequence(cursor.hide({ duration: 0 }), wait(1)) }), { baseDir: '.' })
      writeFileSync(join(dir, `gen-${name}.png`), renderPNG(c, 1, '.'))
      scores[name] = ssim(join(dir, `gen-${name}.png`), join(dir, `${name}.png`))
    }
    console.info('prop fidelity SSIM', scores)
    for (const v of Object.values(scores)) expect(v).toBeGreaterThan(0.96)
  })
})

describe('capture: flexible spacing (space-between, margin-left: auto)', () => {
  it('rows become flexible spacers, so longer text and every state lay out without overflow', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'capture-flex-'))
    const spec = await capture('test/fixtures/product/flex-space.html', { outDir: dir, components: { list: '.list' } })
    const r = writeLibrary(spec, join(dir, 'lib'), { product: 'Larkspur' })
    const mod = join(process.cwd(), 'out', `capture-flex-${process.pid}.ts`)
    writeFileSync(mod, readFileSync(r.moduleFile, 'utf8').replace(/from '[./]+\/src\//g, "from '../src/"))
    const lib = await import(mod)
    const src = readFileSync(mod, 'utf8')
    expect(src).toMatch(/width: 'fill', height: 1/) // a flexible spacer, not a measured 200-odd px gap
    const rows = ['list.between', 'list.between-2', 'list.item']
    for (const st of [undefined, 'hover', 'pressed']) {
      const c = compile(production({ size: [600, 400], fonts: INTER, tail: 100,
        stage: column({}, lib.List({ id: 'list', text: { 'list.between.by': 'Margarethe Okafor-Lindqvist' } })),
        script: sequence(wait(10), ...(st ? rows.map((row) => state(`list.${row}`, st, { duration: 0 })) : [])) }), { baseDir: '.' })
      expect(c.diagnostics.filter((d) => d.level === 'error' || d.code === 'overflow').map((d) => d.message)).toEqual([])
    }
  }, 60_000)
})
