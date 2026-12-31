# Chromatic 38

A colour-system studio for generating palettes with colour harmony rules and extracting colours from public websites.

## Features

- Seven harmony methods: Chromatic 38, monochromatic, complementary, analogous, triadic, split-complementary, and tetradic.
- HEX input, colour picker, random base, adjustable palette size, swatch locking, and copy-to-clipboard.
- Save palettes locally; reopen or delete them.
- Export CSS variables and JSON.
- Live website scanner (server-side Chromium), plus a clearly labelled sample-data preview.
- Sample website preview in three templates, coloured by the current palette or by a scan, with contrast checks.
- 3D hero: one realistic spray can per swatch, painted and labelled with its colour. The cans unfold on load, turn when the palette changes and tilt with the pointer.
- Spray paint: click a hero can, or the one docked in the corner of every page, and drag to paint. Paint sticks to the page and is lost on reload. Spraying the scanner preview recolours the colour you hit instead.
- The palette is kept in the address, so a link or a reload brings it back, locked colours included.
- Exports: CSS, CSS for light and dark, Tailwind v4, shadcn/ui, Figma design tokens and JSON.
- Recoloured previews can be compared with the original, and warn about text that became hard to read, with a colour that fixes it.
- Spray tools: three nozzles, undo (Ctrl+Z), wipe, sound (off at first), save the wall as an image, two-finger scrolling on touch.
- Light and dark themes that take their colours from the current palette, with contrast kept to WCAG AA.
- Graffiti mode (on by default, switch in the header and footer): a painted brick wall and hand-tagged headings. As you scroll, the can sprays set places: headings, swatches, the sample site's frame and the rule names. When the palette changes, it sprays the new colours over the old ones. With reduced motion they are already painted. The clean look has none of this.
- Responsive layout and keyboard shortcut (`Space`) for a random base colour.

## Run locally

```bash
npm install
npx playwright-core install chromium-headless-shell   # browser used by the scanner
npm run dev
```

## Production build

```bash
npm run build
npm run preview   # serves dist/ and the scan API, for checking locally
npm run scanner   # the scan API alone, on PORT (default 8787)
```

`dist/` can go on any static host. `vercel.json` already sends unknown paths to `index.html`, so `/scanner` and `/library` open directly.

### Hosting the scanner

Static hosting cannot scan: the scanner runs a real browser and keeps previews open between requests. Without it the site says scanning is not switched on. To add it:

1. Run the `Dockerfile` on a container host, as **one** instance with at least 2 GB of memory. Previews and rate limits live in memory, so several instances would lose them.
2. Chromium's sandbox must stay on, and it needs unprivileged user namespaces. If the browser does not start, allow those on the host (for Docker, a seccomp profile that permits them) rather than turning the sandbox off.
3. Put its address first in `vercel.json`, before the existing rewrite:
   `{ "source": "/api/:path*", "destination": "https://YOUR-SCANNER/api/:path*" }`
4. Set `TRUSTED_PROXIES` to the number of proxies that add to `X-Forwarded-For` (2 for Vercel plus one load balancer), so rate limits count visitors rather than the proxy. A visitor who finds the container's own address can then forge theirs, so restrict who can reach it, for example with the host's firewall.

## Tests

```bash
npm test   # needs Node 22.18+, which runs TypeScript directly
```

## Website scanner

`npm run dev` and `npm run preview` serve `POST /api/scan` themselves. The page is opened in a sandboxed headless Chromium whose only network route is a local proxy (`server/network.ts`). The proxy resolves each host once, refuses private, loopback, link-local and metadata addresses, and connects to the address it checked. Redirects, subresources and DNS rebinding all go through the same check.

**Open preview** keeps that browser open (`POST /api/preview`) and shows it as an image, so a site's theme or palette can be switched before scanning. It accepts only clicks, scrolling, light/dark, the listed theme controls and HEX colour changes: no typing or scripts, and form posts are blocked. Three previews can be open at once; each ends after 90 seconds idle or 5 minutes. Sessions live in memory, so all of a visitor's requests must reach the same instance.

In a preview, colours are grouped into families of shades. Changing one repaints the page, and **Copy CSS variables** gives the site's own `:root` variables with their new values, plus named tokens for changed colours that no variable covers. Images, iframes and shadow DOM are not repainted, and variables stored as bare channels (`210 40% 98%`) are exported as tokens instead of by name.

Limits per scan: 30 seconds, 30 MB, 400 requests, 5 navigations. Per service: 2 scans at once and 10 a minute per client address.

Known limitations:

- Rate limits are in memory and use the socket address. Behind a reverse proxy, or with several instances, rate-limit at the gateway.
- Memory and CPU are not capped by the code. Set container limits, and restrict egress to public addresses as a second layer.
- Sites that block automated browsers return an error. Roles are inferred from the page, so check them.
- There is no screenshot-based fallback, and no confidence score.

Read [`AGENT_BUILD_SPEC.md`](./AGENT_BUILD_SPEC.md) for the complete scanner architecture, SSRF controls, colour math, product roadmap, and agent instructions.

## Project structure

```text
src/
  App.tsx          React application and routes
  Hero.tsx         Hero layout, reveal and scroll hand-off
  Stage.tsx        three.js scene (loaded after the headline)
  Spray.tsx        The can you hold: dock, pointer and toolbar
  CanModel.tsx     Its three.js canvas
  can.ts           Can model, paint shader and studio light, shared with the hero
  wall.ts          Saves the wall as an image
  sound.ts         Hiss and rattle
  paint.ts         Paint strokes, drips and the places the can sprays by itself
  textures/        Painted brick (Poly Haven, CC0; see CREDITS.txt)
  Controls.tsx     Custom select and colour picker
  models/          Spray can (Poly Haven, CC0; see CREDITS.txt)
  Sampler.tsx      Sample website preview
  fonts/           Instrument Sans and Sedgwick Ave Display (OFL), self-hosted
  colorEngine.ts   Pure colour conversions and harmony algorithms
  style.css        Responsive visual system
  main.tsx         React entry point
server/
  index.ts         Standalone scan service
  scan.ts          Request handling, browser, limits, colour ranking
  preview.ts       Interactive preview sessions
  collect.ts       Colour and theme-control collection that runs inside the scanned page
  network.ts       Address checks and the filtering proxy
AGENT_BUILD_SPEC.md  Full build specification for coding agents
```

## Colour model note

Chromatic 38 uses HSL for the implementation's saturation and tonal variants. The reel's terms “saturation” and “brightness” can refer to different channels in HSL and HSV; the exact reference output therefore needs to be validated against the creator's intended colour-space interpretation before treating it as a strict reproduction.
