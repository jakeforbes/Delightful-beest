# A Delightful Beest

A touch-first browser game prototype: a virtual pet with opaque rules, raised in a void, drawn
from Bosch and Bruegel through a PS1-era renderer.

- Design and rules: [`docs/design.md`](docs/design.md)
- Notes for Claude sessions: [`CLAUDE.md`](CLAUDE.md)

## Run it

```
npm install
npm run dev        # then open the address it prints; on a phone, use the "Network" one
npm run build      # production build into dist/
```

## Hosting and preview links

Connect the repo to Netlify, Vercel or Cloudflare Pages. They detect Vite on their own; if asked:

- Build command: `npm run build`
- Output directory: `dist`

Each pull request then gets its own preview link to play on a phone.

## Debug tools

- `?debug=1` opens the debug panel (or tap **dbg** in the top-right corner).
- `?start=box` (or `title`, `cutscene`, `egg`, `hatchling`, `death`) jumps to a stage.
- `?start=hatchling&traits=manic` hatches a beest with a preset (also `sickly`, `weak`, `derpy`,
  `clever`, `lopsided`, `stumbling`, `wretched`, `stillborn`, `healthy`, `pale%20blue`, `dark%20red`).
- `?speed=5` starts at 5× game time.
