# Getting started

ui-motion turns a short TypeScript (or JSON) description of an interface and what happens to it into a
deterministic timeline. One compiled file plays in the browser and exports to MP4, animated WebP, GIF, PNG
and SVG with identical frames.

```
source (.ts or .json)  ──compile──▶  production.json  ──▶  <ui-production> player
  props, stages, cues                 (explicit tracks)      MP4 · WebP · GIF · PNG · SVG · web page
```

## Install

Requirements: Node 20+, pnpm, and `ffmpeg` on your PATH (only for MP4).

```bash
pnpm install
```
```bash
pnpm test
```

## Your first production

`examples/hello.ts` is complete and runs as-is:

```ts
import { camera, column, cursor, production, reveal, sequence, state, type, wait } from '../src/author'
import { Headline, INTER, SearchBar, theme } from '../src/props'

const title = Headline({ id: 'title', text: 'Find anything.' })
const search = SearchBar({ id: 'search', placeholder: 'Search your files' })

export default production({
  size: [1280, 720],
  fonts: INTER,
  background: theme.canvas,
  stage: column({ align: 'center', justify: 'center', gap: 32 }, title, search),
  script: sequence(
    reveal(title, { by: 'word' }),
    reveal(search, { from: 'below' }),
    cursor.click(search.field),
    state(search, 'focused'),
    type(search.query, 'quarterly report'),
    camera.fit(search, { maxZoom: 1.6 }),
    wait(600),
    camera.reset(),
  ),
})
```

There are three parts:

- **Stage.** A tree of nodes laid out by stacks: `column`, `row`, a gap, padding, `align` on the cross axis, and `justify` on the main axis. Props such as `Headline` and `SearchBar` are functions that return nodes with named parts (`search.field`, `search.query`) and named states (`focused`).
- **Script.** Semantic cues such as `reveal`, `click`, `type`, `state`, `morph` and `camera.fit`, composed with `sequence`, `parallel` and `stagger`. You never write keyframes or positions. Cues aim at targets by id, and the compiler resolves where everything is, including after layout changes.
- **production().** Size, fps, fonts, background, theme and pacing.

## Compile and export

```bash
pnpm export examples/hello.ts --mp4 --out out/hello
```

This writes `out/hello/production.json` (the compiled timeline), `poster.png` and `video.mp4`. It prints a JSON report to stdout with diagnostics, duration and timings. It exits 1 on compile errors and 2 on bad arguments.

Other outputs, from the same source:

| Want | Flags |
|---|---|
| Animated WebP / GIF | `--webp`, `--gif` (add `--width 640 --fps 25` for smaller files) |
| Transparent video | `background: 'none'` in the production, then `--webm` (VP9 with alpha, for the web) or `--mov` (ProRes 4444, for video editors) |
| Stills | `--png 1200,4500` (ms), standalone SVG: `--svg 4500` |
| Contact sheet | `--sheet cues` (one frame per cue end) or `--sheet 12` (evenly spaced) |
| A web page | `--publish --title "Find anything"` (embed page + player + fonts + downloads, plus live parameters and a scroll-driven demo) |
| Inspect a moment | `--inspect 4500` (every named node's box, camera and cursor at that time) |

## Watch and rehearse

```bash
pnpm rehearse
```

This opens the **rehearsal inspector** on `out/follow/production.json`. For any other production, use `/inspector.html?src=/out/<name>/production.json`, or pick a file. It's read-only:

- a scrubber
- every cue as a marker on the timeline (click one to jump to it)
- overlays you can switch on and off: prop bounds, named anchors, and the camera frame (shown in a camera-free "world view")
- the cues active at the current time
- a node inspector
- the diagnostics

If a dev server for this project is already running, `pnpm rehearse` and `pnpm dev` reuse it.

## Embed

```html
<ui-production src="production.json" assets="./" autoplay loop aria-label="Searching for a report"></ui-production>
<script src="player.js"></script>
```

`--publish` writes this page next to the bundled player and fonts, with downloads of the formats you exported. The player renders every frame through the same `evaluate → renderSVG` path as export. If the viewer prefers reduced motion, it shows the poster and waits for play.

The same embed can do more:

- **Loop seamlessly** for a landing page: `direction: 'landing'` (restrained motion, `loop: true`), or `loop: true` with any direction. Everything eases back to its first frame, so the player, GIF, WebP and MP4 loop with no seam.
- **Sit on any background:** `background: 'none'` makes the film transparent in the player, PNG, WebP, WebM and MOV.
- **Play as the page scrolls:** add `scroll` to the embed, or `scroll="#section"` to follow a tall section around a sticky player. See `examples/embed/scroll.html`.
- **Change its words and colours live:** `data-param-product-name="Orbit"` on the embed, or `player.set({ productName: 'Orbit', accent: '#e5484d' })`, recompiles in the page in about 10 ms (the compiler loads on first use).

```bash
pnpm export examples/embed/live.ts --webm --webp --publish --title "Meet Orbit"
```

The published page shows the film, a form for its parameters, and a scroll-driven copy.

## Change it without touching the choreography

- **Parameters.** Any string can be a `{{placeholder}}` declared in `params`. Bind values at export time:
  ```bash
  pnpm export examples/follow.ts --params examples/brands/fernhill.json
  ```
  Text is re-measured and every cue re-aims.
- **Theme.** Every prop paints with `theme.*` tokens. Pass `theme: { accent: '#ff8a4c', … }` to `production()`, or the same keys as params.
- **Direction.** `direction: 'commercial' | 'tutorial' | 'landing'`, or your own `{ tempo, ease, reveal, hold, zoom, loop }`, changes pacing and motion treatment but never which cues happen:
  ```bash
  pnpm export examples/follow.ts --direction tutorial
  ```

## Next

- [API reference](api.md): every cue, helper, prop, CLI flag and player member.
- [Production format](production-format.md): the JSON you can write or generate directly.
- [What it simplifies / what remains hard](assessment.md): the evidence.
- Reference productions:
  - `examples/ref-commercial.ts` (cinematic)
  - `examples/ref-walkthrough.ts` (instructional)
  - `examples/ref-casestudy.ts` (design-system case study)
