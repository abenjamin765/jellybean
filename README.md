# JellyBean

Describe an interface and what happens to it. Get a deterministic, seekable film that plays in the browser and exports to MP4, animated WebP, GIF, PNG, SVG and a ready-to-host web page, frame-identical everywhere.

```ts
script: sequence(
  reveal(title, { by: 'word' }),
  cursor.click(search.field),
  type(search.query, 'quarterly report'),
  camera.fit(search, { maxZoom: 1.6 }),
)
```

Site, gallery and docs: [shapeslab.dev/jellybean](https://shapeslab.dev/jellybean/). MIT licensed.

## Install from npm

Node 22.18 or later (it runs your `.ts` production directly), and `ffmpeg` on your PATH for MP4.

```bash
npm install shapes-jellybean
```

Your project's `package.json` needs `"type": "module"`. A production imports from the package:

```ts
import { column, production, reveal, sequence } from 'shapes-jellybean'
import { Headline, INTER, theme } from 'shapes-jellybean/props'
```

```bash
npx jellybean film.ts --mp4 --publish --title "My film" --out out/film
```

`jellybean-capture` and `jellybean-generate` turn a web page into props (capture needs `playwright` installed).

## Work in this repository

`pnpm build` writes the npm package to `dist/`.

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
