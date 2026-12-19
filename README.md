# ui-motion

Describe an interface and what happens to it. Get a deterministic, seekable film that plays in the browser and exports to MP4, animated WebP, GIF, PNG, SVG and a ready-to-host web page, frame-identical everywhere.

```ts
script: sequence(
  reveal(title, { by: 'word' }),
  cursor.click(search.field),
  type(search.query, 'quarterly report'),
  camera.fit(search, { maxZoom: 1.6 }),
)
```

```bash
pnpm install
```
```bash
pnpm export examples/hello.ts --mp4 --out out/hello
```
```bash
pnpm rehearse
```

`pnpm rehearse` opens the inspector: a scrubber, cue markers, and bounds/anchors/camera overlays.

## Docs

- [Getting started](docs/getting-started.md)
- [API reference](docs/api.md)
- [Production format](docs/production-format.md)
- [What it simplifies / what remains hard](docs/assessment.md)
- [Status, evidence and risks](docs/STATUS.md) · [Architecture decisions](docs/adr/0001-architecture.md)

## Reference productions

| | |
|---|---|
| `examples/ref-commercial.ts` | Cinematic software commercial: dark, no cursor, camera cuts, title and end cards |
| `examples/ref-walkthrough.ts` | Instructional walkthrough: cursor-led, highlight rings, a step list that ticks off |
| `examples/ref-casestudy.ts` | Design-system case study: an editorial board, lateral pans, a component travelling into the product |
