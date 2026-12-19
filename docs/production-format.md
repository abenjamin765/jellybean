# Production format

Everything is plain JSON. There are two documents:

- **Source** (`schema/source.schema.json`): what a person or an agent writes. The TS helpers only build this object.
- **Compiled** (`schema/compiled.schema.json`): what the player and exporter read. Every value over time is explicit. Nothing is computed at playback beyond sampling.

Both schemas are generated from `src/model.ts` (`pnpm schema`). The CLI validates JSON input against them, and the renderer escapes every attribute, so a hostile package can't inject markup.

## Source

```jsonc
{
  "version": 1,
  "size": [1280, 720],
  "fps": 60,
  "background": "{{canvas}}",
  "seed": 1,                                   // typing jitter etc. are seeded: same seed → same timeline
  "fonts": [{ "family": "Inter", "weight": 600, "src": "assets/fonts/Inter-SemiBold.ttf" },
            { "family": "Brand Serif", "weight": 400, "style": "italic", "src": "assets/brand/Serif-Italic.ttf" }],  // any declared family; matched like CSS
  "params": { "headline": { "type": "string", "default": "Find anything." }, "canvas": { "type": "color", "default": "#eceef4" } },
  "direction": "commercial",                   // or { "name": "x", "tempo": 1.1, "hold": 250, "prosody": { "rest": 300, "punctuation": 250 }, … }
  "layouts": { "portrait": { "size": [1080, 1920], "nodes": { "guide": { "x": 90, "y": 1180 }, "guide.card.title": { "font": { "size": 30 } } } } },  // compile with layout: "portrait"
  "tail": 900,                                 // ms after the last cue
  "poster": 4200,                              // optional poster time (default: chosen by the compiler)
  "stage": { "type": "group", "children": [ … ] },
  "script": { "seq": [ … ] }
}
```

### Rules for the top-level fields

- **Fonts** are relative paths: no URLs, no absolute paths, no `..`. They're used for measuring and rendering, so layout is the same everywhere.
- **Placeholders.** `{{name}}` may appear in any string and is bound before layout.
  - A string that is exactly one placeholder takes the value's type, so `"width": "{{cardWidth}}"` can become a number.
  - Undeclared or ill-typed values are errors.
- **Colours** are `#rgb`, `#rrggbb`, `#rrggbbaa`, `none`, or a placeholder.

### Node

```jsonc
{
  "type": "group" | "rect" | "text" | "path" | "image",
  "src": "assets/img/maya.jpg", "fit": "cover",   // image only: relative png/jpg (fonts' path rules); cover | contain | fill
  "id": "field",                         // local; full ids are dotted paths (app.body.field)
  "layout": { "dir": "row" | "column", "gap": 12, "pad": [0, 18, 0, 18], "align": "center", "justify": "center" },
  "x": 0, "y": 0, "width": 640 | "fill", "height": 56,
  "fill": "#fff", "stroke": "#ddd", "strokeWidth": 1, "radius": 12, "opacity": 1,
  "shadow": { "y": 24, "blur": 60, "color": "#0b1020", "opacity": 0.16 },
  "clip": true, "hidden": false, "screen": false,
  "text": "Search", "font": { "size": 19, "weight": 500, "style": "normal", "family": "Inter", "lineHeight": 1.3 },
  "maxWidth": 320, "maxLines": 3, "textAlign": "start",   // text only: wrap (or a numeric width), clamp with "…", align lines
  "d": "M0 0L10 10",
  "states": { "focused": { "": { "stroke": "{{accent}}" }, "input.caret": { "opacity": 1 } } },
  "score": [{ "at": "never", "cues": ["rest", "stress"] }, { "at": ["have", "chase"], "cues": ["rush"], "ms": 0 }],  // text only (docs/api.md, Text score)
  "children": [ … ]
}
```

#### Layout

- A node with `layout` stacks its children. Without it, children sit at their `x`/`y`.
- One `fill` child per row shares the leftover width.
- A `hidden` child keeps a box but takes no space and isn't drawn. Making it visible in a state opens its slot, and the change animates.
- Content that no longer fits produces an `overflow` warning instead of being clipped silently.

#### Screen layers

`screen: true` on a direct child of the stage draws that layer over the camera, unaffected by it. Use it for title cards, captions and fixed panels.

#### States

States map a part path to overrides: paint (`fill`, `stroke`, `opacity`, `radius`) and layout (`width`, `height`, `x`, `y`, `hidden`, `layout`). Only one state per node is active at a time.

### Script (Cue)

Composition:

```jsonc
{ "seq": [ …cues ] }                         // one after another
{ "par": [ …cues ], "stagger": 80 }          // together (optionally staggered)
{ "wait": 400 }
```

Actions (targets are full ids or unique suffixes):

```jsonc
{ "action": "reveal", "target": "title", "by": "word", "from": "below", "duration": 600, "stagger": 70 }
{ "action": "type", "target": "composer.input.query", "text": "…", "interval": 42, "score": [{ "at": "week?", "cues": ["hold"], "ms": 900 }] }
{ "action": "hide", "target": "title", "duration": 300 }
{ "action": "state", "target": "search", "state": "focused", "duration": 200 }
{ "action": "type", "target": "search.field.input.query", "text": "quarterly report", "interval": 55 }
{ "action": "morph", "target": "card", "to": "row", "duration": 900, "ease": "house" }
{ "action": "set", "target": "invite", "prop": "strokeWidth", "to": 3, "duration": 250 }
{ "action": "move" | "click", "target": "search.field" }
{ "action": "drag", "target": "pro", "to": "widget", "carry": true, "duration": 1200 }
{ "action": "cursor", "visible": false, "duration": 0 }
{ "action": "camera", "fit": ["app", "widget"], "pad": 40, "maxZoom": 1.5, "area": [0, 0, 900, 720], "duration": 1100 }
{ "action": "camera", "reset": true }
```

## Compiled

```jsonc
{
  "version": 1, "size": [1280, 720], "fps": 60, "duration": 9750, "background": "#eceef4", "poster": 4200,
  "fonts": [ … ],
  "scene": { "id": "stage", "type": "group", "box": { "x": 0, "y": 0, "w": 1280, "h": 720 }, "children": [ … ] },
  "cursor": { "start": [1040, 620] },
  "tracks": {
    "camera:zoom": { "base": 1, "segments": [{ "t0": 1500, "t1": 2600, "from": 1, "to": 1.6, "ease": "house", "cue": "c5" }] },
    "search:stroke": { "base": "#dfe1ea", "segments": [ … ] },
    "search.field.input.query:chars": { "base": 0, "segments": [ … ] }
  },
  "cues": [{ "id": "c3", "action": "click", "target": "search.field", "t0": 1980, "t1": 2600 }],
  "diagnostics": [],
  "direction": { "name": "commercial", "tempo": 0.8, … }
}
```

### What the compiled fields mean

- **`images`** lists every image `src` in the scene (the player preloads them, `publish` copies them).
- **`scene`** is the laid-out tree with absolute boxes, full ids and text metrics (graphemes, advances, baseline of the first line, and for wrapped text `wrap: { width, lineHeight, align }`; renderers break the shown graphemes into lines with `src/lines.ts`).
- **`tracks`** are keyed `<node id>:<prop>`, or `camera:cx|cy|zoom` and `cursor:x|y|opacity|press`.
  - Each track has a `base` value and time-ordered `segments`.
  - The value at t comes from the latest-started segment covering or preceding t, eased between `from` and `to`. That is `evaluate()`.
  - Relayouts appear as `bx/by/bw/bh/vis` tracks. Morphs add `lift` (draw above the scene), `so` (surface opacity), and `cs/ctx/cty/co` (content transform).
- **`cues`** list where every script cue landed in time. This is what the inspector's timeline and contact sheets show.
- **`diagnostics`** are errors and warnings with a `path` to the offending node or param.

Playback and export only call `evaluate(c, t)` and `renderSVG(c, frame)`. Both are pure, so a frame at any t can be computed without playing up to it.
