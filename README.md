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

- **The shared build:** every push to `main` is built and published to GitHub Pages by
  `.github/workflows/pages.yml`: <https://jakeforbes.github.io/Delightful-beest/>. Anyone with the
  link can play it (search engines are asked not to list it). In the repo's Settings → Pages,
  Source must be "GitHub Actions".
- **Before merging:** there are no per-branch preview links. To try a branch on a phone, run
  `npm run dev -- --host` on a computer and open the "Network" address it prints on a phone on the
  same Wi-Fi.

Any other static host works too (Vercel, Cloudflare Pages…): they detect Vite on their own; if asked:

- Build command: `npm run build`
- Output directory: `dist`

## Debug tools

- `?debug=1` opens the debug panel (or tap **dbg** in the top-right corner).
- `?start=box` (or `title`, `cutscene`, `egg`, `hatchling`, `death`) jumps to a stage.
- `?start=hatchling&traits=manic` hatches a beest with a preset (also `sickly`, `weak`, `derpy`,
  `clever`, `lopsided`, `stumbling`, `wretched`, `stillborn`, `healthy`, `pale%20blue`, `dark%20red`).
- `?speed=5` starts at 5× game time.
