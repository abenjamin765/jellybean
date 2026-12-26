# API reference

Imports used by the examples:

- `src/author` (building nodes and cues)
- `src/props` (the prop library and theme)
- `src/compile`, `src/timeline`, `src/render-svg`, `src/export` (programmatic use)

`src/index.ts` re-exports the model, the authoring helpers, `compile`, `evaluate` and `renderSVG`.

## Nodes (`src/author`)

| Helper | Makes |
|---|---|
| `column(opts, ...children)` / `row(opts, ...children)` | A stack. `gap`, `pad` (number or `[t, r, b, l]`), `align` (cross axis: start/center/end), `justify` (main axis: start/center/end), `kind: 'rect'` to paint it |
| `group(opts, ...children)` | No layout: children sit at their own `x`/`y` |
| `rect(opts, ...children)` | A painted box |
| `text({ text, font: { size, weight, style, family, lineHeight }, fill })` | Text, measured at compile time with the production's fonts. One line unless it wraps: `maxWidth` wraps and shrinks the box to the widest line; a numeric `width` wraps to exactly that width. `textAlign` (start/center/end), `maxLines` (clamps with an ellipsis), `\n` forces a break. Line breaks match Chrome (`white-space: pre-line`) |
| `path({ d, width, height, stroke })` | SVG path data in the node's own box |
| `image({ src, width, height, fit, radius })` | A bundled PNG or JPEG (relative path inside the project, like fonts: no URLs, absolute paths or `..`; resvg can't decode WebP). `fit`: `cover` (default, crops to the centre), `contain` (letterbox), `fill` (stretch). `radius` rounds the corners; radius ≥ half the size is a circle. Export embeds the bytes as data URIs; the player loads them from `assets` and `publish` copies them |
| `ref(node)` | A handle with `.id` and `.part('a.b')` for targeting parts |

Common options for any node:

- `id`
- `width` (a number or `'fill'`), `height`, `x`, `y`
- `fill`, `stroke`, `strokeWidth`, `radius`, `shadow: { y, blur, color, opacity }`, `opacity`
- `clip`, `hidden`
- `blend: 'screen' | 'multiply'`: how the node mixes with what is under it. `screen` adds light, `multiply` darkens. Inside a clipped, blurred or translucent group it only sees that group's own content, so keep the backdrop in the same group
- `screen` (top-level layers only: drawn over the camera)
- `states`

**ids** are local. The compiler prefixes each one with its ancestors' ids, so a node's full id looks like `app.body.nav.i2`. A target string may be any unique suffix (`'i2'`, `'nav.i2'`). An ambiguous suffix is a compile error that lists the candidates.

**States** are named overrides by part path. `''` means the node itself:

```ts
states: { focused: { field: { stroke: theme.accent }, 'field.input.caret': { opacity: 1 } } }
```

- Paint props (`fill`, `stroke`, `opacity`, `radius`) animate.
- Layout props (`width`, `height`, `x`, `y`, `hidden`, `layout`) trigger a relayout. Every affected box then animates to its new place.
- `anchor: 'center'` with a numeric `width` or `height` resizes about the centre (for nodes placed by `x`/`y`; a stack places its own children).

## Cues (`src/author`)

| Cue | Meaning |
|---|---|
| `sequence(...cues)` / `parallel(...cues)` / `stagger(gap, cues)` / `wait(ms)` | Composition |
| `grid(bpm, { from, perBar })` | A beat grid for picture and sound: `const b = grid(100)`, `b(4.5)` is a time, `b.len(1.5)` a duration, `b.bar(2, 1)` bar 2 beat 1, `b.at(4, ...cues)` starts cues on a beat, `b.every(4, 16, 0.5, (beat, k) => cue)` repeats one up to (not including) beat 16. Counts from 0, never drifts, and back-to-back moves don't collide |
| `reveal(t, { by: 'node' \| 'word', from: 'below' \| 'fade' \| 'scale', duration, stagger })` | Bring something in (it is invisible until its reveal) |
| `hide(t, { duration })` | Fade something out |
| `state(t, name, { duration })` | Switch a node to a named state (relayouts animate) |
| `type(t, text, { interval })` | Type into a text node; a sibling `caret` follows (`tx`, and `ty` across lines) and a sibling `placeholder` clears. Into wrapping text, each new line relayouts the scene, so a composer and everything below it grow smoothly |
| `morph(from, to, { duration, ease })` | Shared-element transition: `from` becomes `to` (usually hidden), across the scene. When both trees hold keyed items (`key` on a node), it is a **keyed list morph**: items match by key, not position. Kept items slide to their new place, changed text crossfades, removed items fade out where they stand while the rest close up, and new items fade in once their space opens. Parts outside keyed items match by their path. |
| `set(t, prop, value, { duration, ease })` | Animate any track directly (escape hatch) |
| `set(t, 'width', v, { anchor: 'center' })` | Resize about the centre (also `height`) |
| `highlight(t, { on, color, width, duration })` | A ring via the target's stroke. `on: false` removes it (for targets without their own stroke) |
| `cursor.move(t)` / `cursor.click(t)` / `cursor.drag(from, to, { carry })` | The cursor actor. With `carry`, the dragged thing becomes `to` on the way |
| `cursor.hide()` / `cursor.show()` | Fade the cursor out or in |
| `cursor.hold(t, ms, { who })` | The cursor goes wherever `t` goes, then is let go there. Named cursors hold too |
| `production({ cursors: { mika: { color, label, start, ease } } })` | Named cursors: every cursor cue takes `who: 'mika'`. `ease` (one, or `{ x, y }`) is how that person moves. Drawn in the flat and depth renderers |
| `camera.fit(t \| t[], { pad, maxZoom, area, duration, ease })` | Frame one or several targets. It keeps framing them through later relayouts until the next camera cue. `area: [x, y, w, h]` frames into part of the screen (beside a screen-space panel) |
| `camera.fit(t, { raised: true })` | **WebGL depth only.** Aim at the target's height (its `z` when the move lands), so it stays centred while the camera orbits. The next fit or reset aims at the page again; `set('camera', 'z', v)` drives it by hand |
| `camera.reset({ duration })` | Back to the full stage (and level, if the camera was orbited) |
| `camera.orbit({ yaw, pitch, duration, ease })` | **WebGL depth only.** Turn the camera around what it frames (degrees; `yaw` left/right, `pitch` up/down). Any camera cue also takes `yaw`/`pitch`. The SVG renderer ignores it |

**Depth (WebGL renderer, opt-in).** A node with `z` (px toward the viewer) becomes a layer: it and its subtree are drawn on their own plane, which separates from the scene when the camera orbits and casts a shadow that grows with its height. Animate it with `set(t, 'z', v)`. The SVG renderer draws such films flat and unchanged. Render with `pnpm export film.ts --mp4 --depth` (headless Chromium + SwiftShader, deterministic), or in code with `renderDepthMP4` / `openDepth` from `src/depth-export`. See `docs/adr/0002-webgl.md` for costs and limits.

**Solids.** `extrude: 60` on a rect or path gives it thickness in the depth renderer: walls from its face (at `z`; by default `extrude`, so it stands on the page) down, never below the page, with one shadow. Animate `z` from 0 to make it rise. `side` sets the wall colour (default: the fill, darkened); walls are shaded by the way they face, and solids hide each other correctly from any angle. The node's own `shadow` is not drawn on a solid.

Durations are milliseconds. If a cue doesn't give one, it takes the house default (e.g. camera 1100 ms). A duration of 0 is a cut.

**Eases** are `linear`, `in`, `out`, `inOut`, `house`, `settle`, `trip`, `layout` and `step`, or a cubic-bezier `[x1, y1, x2, y2]`.

## Text score

A score says how a text's words are performed: when each arrives in a word reveal, and the cadence when it is typed. The text stays plain, readable text with or without one (and in the poster frame, which is what reduced motion shows). Put it on the text node (`text({ …, score })`, used by `reveal(t, { by: 'word' })` and `type`), or on a type cue (`type(t, text, { score })`, which wins).

```ts
score: [
  { at: 'Your', cues: ['rest'], ms: 650 },        // a hesitation before the word
  { at: ['stood', 'team.'], cues: ['rush'] },      // a burst through the range
  { at: 'quick', cues: ['stress'] },               // emphasis
  { at: 'week?', cues: ['hold'], ms: 900 },        // a dwell after it (the last word: the pause before what's next)
]
```

- **`at`:** a word (`'never'`, or `'never#2'` for its second occurrence; matched ignoring case and surrounding punctuation), a word index, or an inclusive `[from, to]` range of either. Words are whitespace-separated; word `i` is the token `w{i}`, and `head.w3` is a target (for `camera.fit`, `highlight`, …) even before a reveal.
- **Cues:** `rest` (pause before), `hold` (pause after), `rush` (quicker through the range), `stress`, `soften`, `reveal` (the range arrives as one unit), `enter` (with `enter: 'below' | 'fade' | 'scale'`, the entrance for those words).

| Cue | In a word reveal | In typing |
|---|---|---|
| `rest` / `hold` | Gap before / after the word | Pause before its first character / after its last |
| `rush` | Stagger × `prosody.rush` | Intervals × `prosody.rush` |
| `stress` | Larger lift, overshoots to 1.08× and settles | Intervals × `prosody.stress` (deliberate) |
| `soften` | Half the lift; settles at 0.72 opacity | No effect (`score-ignored` warning) |
| `reveal` | The range starts together | The range lands at once (like autocomplete) |
| `enter` | Overrides the reveal's `from` | No effect (`score-ignored` warning) |

Amounts come from the direction's `prosody` (`{ hold, rest, rush, stress, punctuation }`; defaults 420 ms, 300 ms, 0.5, 1.6, 0; `commercial` and `tutorial` set their own). `punctuation: 250` adds a pause after sentence-ending words (half after commas) to every scored-or-not word reveal and typed run. Without a score and with `punctuation` 0, nothing changes. See `examples/score.ts`.

## Layout variants

One film for several frame sizes. `layouts` names alternates; each has a `size` and node changes by address (anything a state can change, plus `font` size/weight/lineHeight, `text`, `maxWidth`, `maxLines`, `textAlign`). The script is unchanged: targets, `camera.fit` and the cursor re-aim at the new layout. Select one with `compile(src, { layout: 'portrait' })` or `--layout portrait`.

```ts
layouts: {
  portrait: { size: [1080, 1920], nodes: {
    world: { width: 1080, height: 1180 }, 'world.app': { width: 960, height: 760 },
    guide: { x: 90, y: 1180, width: 900, height: 700 },
    'guide.card.title': { font: { size: 30 } },
  } },
}
```

`camera.fit(t, { area: 'world' })` frames into a node's box instead of a fixed rect, so it follows the layout. A tighter end frame at the same size is a state on a container (layout, gap, hidden parts) plus `camera.fit`; states can't change font size. Unknown layouts (`unknown-layout`) and addresses (`layout-target`) are errors. See `examples/ref-walkthrough.ts`.

## production(opts)

```ts
production({ size, layouts?, fps?, background?, seed?, fonts, stage, script, tail?, loop?, poster?, params?, direction?, theme? })
```

- **`background: 'none'`** is transparent. PNG, animated WebP, WebM (VP9) and MOV (ProRes 4444) keep the alpha, and so does the player; MP4 has none (black), GIF only on/off.
- **`loop: true`** makes a seamless loop. After `tail`, every value that moved eases back to its start over 700 ms, so the last frame flows into the first. The player loops it without the `loop` attribute, and exports leave out the repeated frame. A value that can't ease (text, a `'none'` paint) snaps at the loop point and is reported as `loop-seam`.
- **`theme`** is a partial override of `THEME` (src/theme.ts). Every token is also exposed as a colour param.
- **`params`** is `{ name: { type: 'string' | 'number' | 'color', default, description?, min?, max? } }`. Use `p<T>('name')` for a typed placeholder in TS.
- **`direction`** is `'commercial'`, `'tutorial'`, `'landing'`, or an object `{ name, tempo?, ease?, reveal?: { from?, stagger? }, hold?, zoom?, loop? }`.
  - `landing` is for a landing-page hero: fades, soft eases, small staggers, gentler camera zoom, and `loop: true`.
  - `tempo` scales every time.
  - `hold` adds stillness after clicks, states, drags and typing.
  - `zoom` scales camera zoom limits.
  - A direction only fills in what cues leave unset.

## Props (`src/props`)

| Prop | Parts / states |
|---|---|
| `Avatar({ id, src, size })` | A round, cover-fitted profile picture (default 48 px) |
| `Headline({ id, text, size })` | Text, splittable by word for `reveal(…, { by: 'word' })` |
| `SearchBar({ id, placeholder, width })` | `.field`, `.query`; state `focused` |
| `Results({ id, items, width })` | `.row(i)`; row state `picked` |
| `OrderCard({ id, number, customer, items, total, … })` | `summary`, `detail`, `detail.fulfill`, `confirm`; states `expanded`, `fulfilled` |
| `AppWindow({ id, title, width, height }, ...content)` | A clipped desktop window |
| `Phone({ id, width, height }, ...content)` | A device with a clipped screen |
| `ShipRow`, `Notice` | List row and notification representations of an order |
| `StatCard({ id, label, value, hidden })` | `.value` (type into it) |
| `BarChart({ id, title, values, height, hidden })` | State `filled` grows the bars |
| `SideNav({ id, items, width, hidden })` | `.item(i)`; states `at0..atN` move the selection |
| `Button({ id, label, variant: 'primary' \| 'secondary' })` | `label` |
| `Block({ id, width, height })` | A placeholder block (raw material for assembly) |

Fonts: `fonts` lists every face a production uses, `{ family, weight, style?, src }`, with `src` a relative path inside the project. Any family name works: the browser player registers it as declared, and export renames each run to the name inside the file it resolves to, so resvg finds it. Matching is like CSS: family, then style, then the nearest weight. A glyph missing from the face gives a `missing-glyph` warning; there is no fallback chain, so add a face that covers it. A state can change a text node's weight (`states: { on: { '': { font: { weight: 700 } } } }`): it switches at the middle of the transition and the text reflows.

The `INTER` font set, `THEME` defaults and `theme.*` tokens also come from here.

## Product capture → prop library

Turn a real product's UI into editable props.

```bash
pnpm capture <url | saved-page.html> [--out dir] [--component name=css …] [--state storage.json] [--no-states]   # → dir/spec.json + element screenshots
pnpm generate dir/spec.json --product Name [--out dir/lib] [--fiction map.json] [--only a,b] # → lib/props.ts + lib/manifest.json
```

- **Sources.**
  - A URL is loaded only if its `robots.txt` allows generic agents.
  - A page saved from your own browser ("Webpage, Complete") loads offline: every non-file request is blocked.
  - Images are recorded as slots, never downloaded. Inline SVGs (logos, icons) are kept as transparent PNGs in `assets/`.
  - `--state` takes a Playwright storage-state file, for signed-in screens of your own app on localhost. `capture(…, { css })` injects CSS first, for example to force a font.
  - Each component also gets a **backdrop plate** (`<name>.backdrop.png`): the same rectangle with the component hidden. The manifest lists it as `backdrop`, ready to use as the stage behind the prop.
- **Spec** (`src/capture.ts`, `ProductSpec`):
  - **Tokens:** colour roles `page`, `surface`, `ink`, `muted`, `line`, `primary`, `primaryInk`, plus histograms of colours, type scale, radii, shadows and spacing.
  - **Fonts:** each with its nearest bundled substitute.
  - **Components:** the ones you pass with `--component`, or detected ones: nav, dialogs, status toasts, repeated list items, main sections.
  - **Component trees:**
    - Parts are named from test ids, BEM elements, aria labels or a control's own label.
    - Layout comes from measured geometry.
    - **States** (`hover`, `focus`, `pressed`) are forced through the DevTools protocol, so nothing is clicked.
    - **Actions** are `click`, `type`, `select`, `open` and `toggle`.
- **Props** (`src/generate.ts`): ordinary JellyBean code you can edit.
  - Rows and columns keep measured gaps and padding; uneven gaps become exact spacers.
  - A child that spans its parent gets `'fill'`.
  - One-sided borders become divider rects.
  - Hover backgrounds start from the backdrop colour, so they animate. Translucent fills (glass) stay `#rrggbbaa`.
  - Boxes keep 0.01 px precision. `flex-grow` children become `width: 'fill'`. A row that hugs its content gets no width, and stacks get no height unless the content wouldn't produce it, so text overrides grow buttons and hidden rows shrink cards.
  - States are read with transitions off. List rows (`li`, row/listitem/option) get their own `hover`/`pressed`, and "pressed" also forces `:active` on the row's main control.
  - A "current" marker (`aria-current`) among same-tag siblings gives one state per sibling, listed under `current` in the manifest: `state('<id>.island-bar', 'current-shoots')`.
  - Each page also yields `backdrop.png` (the viewport with everything smaller than 60% of it made transparent). Each prop lists it as `pageBackdrop`.
  - **After-states:** drive the app (through its API or the page), then capture again with component names `base--state`. The manifest marks them `variantOf: { prop, state }`; join the two with `morph`.
  - List items (`li`, `tr`, row/listitem/option) get a `key`: `data-key`, `data-id`, a stable `id`, the link they open, else their text. So `morph(prop, prop--after)` removes, inserts and reorders rows instead of editing them in place.
  - Shrink-to-fit elements (as wide as with `width: max-content`: islands, pills, buttons) get no width, so a pixel of difference between our text metrics and the browser's can't overflow them. A fixed-height centred row drops its top/bottom padding.
  - `::before`/`::after` hairlines and inset ring shadows become borders; `letter-spacing`, centred and balanced wrapping (`text-wrap: balance`) are reproduced; screen-reader-only text is dropped.
  - Each factory takes `{ id, text: { 'part.path': '…' }, images: { slot: 'file.png' } }`.
  - `--fiction` swaps exact strings, for example real names → fictional ones.
- **Manifest:** for each prop, its size, parts (path, kind, box, text), text slots, image slots, measured states and actions. Each action comes with the cue that performs it; `${id}` in a cue is the prop's id.

## Programmatic use

```ts
import { compile, assertValid } from './src/compile'
import { evaluate } from './src/timeline'
import { renderSVG } from './src/render-svg'
import { renderPNG, renderMP4, renderVideo, renderAnimation, renderContactSheet, renderStandaloneSVG } from './src/export'

const c = assertValid(compile(source, { baseDir, params: { headline: 'Hi' }, direction: 'tutorial' }))
const frame = evaluate(c, 4200)          // { t, values: { 'app.title:opacity': 1, 'camera:zoom': 1.3, … }, active: [cues] }
const svg = renderSVG(c, frame)          // pure string
const png = renderPNG(c, 4200, baseDir, 640)
await renderMP4(c, 'out.mp4', baseDir, { fps: 30, workers: 8 })
await renderVideo(c, 'out.webm', baseDir, { format: 'webm' })   // 'mp4' | 'webm' (VP9, alpha) | 'mov' (ProRes 4444, alpha)
await renderAnimation(c, 'out.webp', baseDir, { format: 'webp', width: 640 })
await renderContactSheet(c, 'sheet.png', baseDir, { at: 'cues' })
```

- **compile** never throws for authoring mistakes. It returns `diagnostics`, and `assertValid` throws if any of them is an error.
- **evaluate** is pure, with random access to any time.
- **Export** is deterministic: the same source gives byte-identical MP4s at any worker count.

## CLI

```bash
pnpm export <file.ts|file.json> [--out dir] [--params file.json|{json}] [--direction name] [--png ms,…] [--svg ms,…] [--mp4] [--webm] [--mov] [--webp] [--gif] [--publish] [--title t] [--sheet cues|N] [--width px] [--fps n] [--workers n] [--inspect ms]
```

It prints a JSON report. Exit codes: 1 on compile errors, 2 on unknown arguments. JSON input is schema-validated first.

## Player (`<ui-production>`)

- **Attributes:** `src`, `assets` (base URL for fonts), `autoplay`, `loop`, `aria-label`, `scroll`, `data-param-*`, `source`, `compiler`.
- **Properties:** `production` (get or set a compiled object), `duration`, `currentTime`, `paused`, `scrollRange`, `scrollProgress`, `lastCompileMs`.
- **Methods:** `play()`, `pause()`, `seek(ms)`, `set(params)`.
- **Events:** `load`, `timeupdate`, `paramschange`.
- **Scroll-driven playback.** `scroll` makes time follow the page instead of the clock: 0 when the element's top enters at the bottom of the viewport, the end when its bottom leaves at the top. `scroll="#track"` follows another element, such as a tall section around a sticky player. In JS, `player.scrollRange = { start, end }` uses document scroll offsets in px, and `null` hands time back to the clock. The frame is a pure function of the scroll position, so scrolling up rewinds. The controls hide meanwhile; with reduced motion, the poster frame stays.
- **Live parameters.** `await player.set({ productName: 'Orbit', accent: '#e5484d' })` re-binds the production's `params` and recompiles in the page, with the same compile as the CLI, so text re-measures and cues re-aim. The current time is kept, and it resolves to the compile time in ms. `data-param-product-name="Orbit"` does the same on load and when the attribute changes. The first call loads `compiler.js` (beside the assets, or the `compiler` attribute) and `source.json` (beside `src`, or the `source` attribute), both written by `--publish`. Measured in Chromium: about 220 ms for the first call including loading, then about 10 ms per change. player.js is about 6 KB gzipped; compiler.js about 180 KB gzipped, fetched only on first `set()`.
- **Keys:**
  - Space or K: play/pause
  - ← and →: 1 s (with Shift: 100 ms)
  - Home and End: the start and end

## Jank report

Every `--mp4` export lists, as `jank`, the frames that change at least four times more than those around them. Each has `nodes`: up to three `{ id, prop, cue }`, the ones that jumped beyond how they were already moving, biggest on screen first. An empty list means nothing on the timeline jumped (look for a change of draw order).

## Diagnostics

| Code | Level | Meaning |
|---|---|---|
| `loop-seam` | warning | A looping production has a value that can't ease back to its start (it snaps at the loop point) |
| `missing-target`, `ambiguous-target` | error | A cue's target id matches nothing, or several things |
| `missing-state` | error | `state(t, name)` where the node has no such state |
| `type-target` | error | `type` on a node that is not text |
| `image-src` | error | An image `src` that is not a relative `.png`/`.jpg` path inside the project |
| `image-size` | error | An image without a numeric width and height |
| `missing-image` | warning | An image file that isn't in the project folder |
| `score-token` | error | A score mark names a word the text doesn't have, or a range that runs backwards |
| `score-cue` | error | An unknown score cue |
| `score-ignored` | warning | `soften` or `enter` in a typing score (they only shape reveals) |
| `missing-glyph` | warning | The text's font has no glyph for some characters; renderers would substitute and measurement would be off |
| `conflict` | error | Two cues write the same property at overlapping times |
| `duplicate-id`, `schema`, `version`, `fps` | error | Malformed source |
| `missing-param`, `unknown-param`, `param-value` | error | Parameter binding |
| `overflow` | warning | Content no longer fits its stack (in a named state, it says which) |
| `hidden-target` | warning | A cue aims at something hidden at that time |
| `hidden-cursor` | warning | A click or drag while the cursor is hidden |
| `morph-source` | warning | A cue animates a morph's source while the morph runs. The morph draws its destination, so aim the cue there |
| `extrude-type` | error | `extrude` on something other than a rect or path |
| `set-prop`, `set-anchor` | error | `set` on an unknown property; `anchor` without a numeric width or height |
| `layout-order` | warning | A layout change earlier in time but later in the script |
| `screen-nested` | warning | `screen: true` below the top level (it would move with the camera) |
