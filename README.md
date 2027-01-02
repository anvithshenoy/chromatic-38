# Chromatic 38

A colour-system studio for generating palettes with colour harmony rules and extracting colours from public websites.

## Features

- Seven harmony methods: Chromatic 38, monochromatic, complementary, analogous, triadic, split-complementary, and tetradic.
- HEX input, colour picker, random base, adjustable palette size, swatch locking, and copy-to-clipboard.
- Your base colour is always the first swatch. Locks survive a new base, rule or random palette, and **Previous** steps back.
- Palettes from a photo: choose, drop or paste a picture, then drag the pins. It is read in the browser and never uploaded.
- A hue wheel to bend the palette by hand, with HEX, RGB, HSL, HSV and OKLCH values and a tint scale.
- Each palette gets a name, a character and a fingerprint, worked out from its colours alone.
- Contrast for every pairing, with the reason and a fix, and a view of the palette with colour vision deficiencies.
- Art page: three kinds of generated artwork (up to 3840 × 2160), a gradient editor with CSS and image export, and a poster maker that uses your fonts, pattern and shape.
- Save palettes locally; reopen or delete them.
- Export CSS variables and JSON.
- Live website scanner (server-side Chromium), plus a clearly labelled sample-data preview.
- Colour audit of a scanned site, in light and dark when it has both: every text colour against what is really behind it, field edges, focus rings, surfaces, accents and status colours. It also checks spacing against the 8 point grid (4 as the half step), the number of different spacings, and left edges that nearly line up; the preview can lay that grid over the page. Seventeen checks, chosen one by one, by group or as a set (Standard, Measured only, Everything), each showing its own result. Measured failures are kept apart from opinions.
- A report of the audit to download: PDF (through the browser's print window), Markdown checklist for developers and coding agents, JSON, or one web page.
- Scans and previews in a desktop window (1280 wide) or a phone's (390 wide), since many sites show other text sizes, menus and colours on a phone.
- Ready-made CSS for the contrast problems a colour change fixes, one at a time or all together, and in every report. A place is left for you to change by hand when a rule for it would also recolour something else. **See before and after** lays the fixes over a copy of the page in the scanner's browser, says which of them worked, and lets you turn each one off or change its colour before you copy the result. The real site is not touched.
- Animations are handled: fades are waited for, parts still waiting to scroll into view are read as they will look, and icons that are never drawn with reduced motion on are listed.
- A proposed light theme from the scanned colours, previewed on sample components, checked for contrast, and exported as CSS, JSON or Tailwind v4.
- Sample website preview in four templates, coloured by the current palette or by a scan, with contrast checks.
- 3D hero: one realistic spray can per swatch, painted and labelled with its colour. The cans unfold on load, turn when the palette changes and tilt with the pointer.
- Spray paint: click a hero can, or the one docked in the corner of every page, and drag to paint. Paint sticks to the page and is lost on reload. Spraying the scanner preview recolours the colour you hit instead.
- A hero shot like a film: the headline stands behind the cans, and scrolling moves the camera in on one can, which then comes apart to explain the tool. Reduced motion and short windows skip the camera move.
- A builder for the sample site: drag cans onto its background, text, button and accent (or tap them), watch the contrast, and copy the result as 16 semantic CSS variables, from background to error.
- The palette is kept in the address, so a link or a reload brings it back, with locked colours and the painted sample site. Older links, which have no `v=2`, keep the colours they were shared with.
- Exports: CSS, CSS for light and dark, SCSS, Tailwind v4, shadcn/ui, Figma design tokens, SwiftUI, Android XML and JSON.
- Compare two saved palettes, see the colours they share, and open a mix of both.
- Tools (`/tools`): shadows, font pairs that suit the palette's mood, a fluid text and spacing scale, component styles, background patterns, and blob and wave shapes in the palette's colours. Shapes also copy as SVG. Copy link shares the palette with these settings (`tools=` in the address). Motion sets how things arrive, with a plain fade for people who ask for less movement. Everything copies as plain CSS or for Tailwind 4. Two one-file downloads use all of it: a finished starter page and a brand sheet to print. Save setup keeps the palette and these settings in the library. Each has a few modes, previews in light and dark, and copies as CSS with both.
- Tooltips on controls, by pointer, keyboard or touch.
- Recoloured previews can be compared with the original, and warn about text that became hard to read, with a colour that fixes it.
- Spray tools: four nozzles (one throws drops), mixing with paint already there, spraying behind the words, undo and redo (Ctrl+Z, Ctrl+Shift+Z), wipe, sound (off at first), save the wall as an image, two-finger scrolling on touch.
- Light and dark themes that take their colours from the current palette, with contrast kept to WCAG AA.
- Graffiti mode (on by default, switch in the header and footer): a painted brick wall and hand-tagged headings. As you scroll, the can sprays set places: headings, swatches, the sample site's frame and the rule names. When the palette changes, it sprays the new colours over the old ones. Switching between light and dark sprays the whole window in the new theme's colour, and the page changes behind it. With reduced motion they are already painted. The clean look has none of this.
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

Static hosting cannot scan: the scanner runs a real browser and keeps previews open between requests. Without it the site says scanning is not switched on.

[HOSTING.md](HOSTING.md) has step-by-step instructions for Google Cloud Run, its costs and limits, and what another host needs. `.github/workflows/scanner.yml` builds the container on GitHub and scans a page with it whenever the scanner changes.

## Tests

```bash
npm test   # needs Node 22.18+, which runs TypeScript directly
```

## Website scanner

`npm run dev` and `npm run preview` serve `POST /api/scan` themselves. The page is opened in a sandboxed headless Chromium whose only network route is a local proxy (`server/network.ts`). The proxy resolves each host once, refuses private, loopback, link-local and metadata addresses, and connects to the address it checked. Redirects, subresources and DNS rebinding all go through the same check.

The **Live preview** tab keeps that browser open (`POST /api/preview`) and shows the whole page (up to 10,000px) as an image to scroll, full screen if you like, so a site's theme or palette can be switched before scanning. It accepts only clicks, scrolling, light/dark, the listed theme controls, HEX colour changes and the audit's own fixes (a place, a kind and a colour, never CSS): no typing or scripts, and form posts are blocked. Three previews can be open at once; each ends after 90 seconds idle or 5 minutes. Sessions live in memory, so all of a visitor's requests must reach the same instance.

In a preview, colours are grouped into families of shades. Changing one repaints the page, and **Copy CSS variables** gives the site's own `:root` variables with their new values, plus named tokens for changed colours that no variable covers. Images, iframes and shadow DOM are not repainted, and variables stored as bare channels (`210 40% 98%`) are exported as tokens instead of by name.

### The audit

1. `server/collect.ts` measures the open page: text and its backdrop after every layer, opacity and gradient; edges, surfaces, focus changes and CSS variables. It scrolls through once and waits for fades first.
2. `server/themes.ts` treats that report as untrusted and checks it, judges light or dark by what covers the page, then looks for the other theme: first with the device set to dark, then by pressing the page's own switch (three tries at most). Meanwhile the page cannot navigate or load images. If the second theme fails or time runs out, the first is still returned, with a note.
3. `src/audit.ts` runs the chosen checks in the browser, so changing them needs no new scan. To add a check, add an entry to `RULES`.

The response keeps `url` and `colors`, and adds `schemaVersion` (2), `scannedAt`, `ms`, `notes` and `themes`. The site also works with a scan service that does not send them yet: it then shows colours only. **Publish the scanner again to get the audit** ([HOSTING.md](HOSTING.md)).

Reports (`src/report.ts`) cover every scanned theme with the chosen checks. They quote text from the scanned site, so that text is escaped, and the Markdown and JSON tell agents to treat it as data.

It is a colour, contrast and spacing check, not an accessibility certificate. What it does not do:

- Text over pictures, video or gradient lettering is listed as not measured.
- Where layers overlap it reads the page's structure, not its pixels, so those results say "Check". Coverage is an estimate too.
- Layout checks are opinions. They read padding, margins and gaps in pixels, not heights, line heights or type sizes. Spacing that scales with the window or the text may fall off the grid on purpose.
- Hover, pressed and selected states are not tried, and focus is tried on 15 kinds of element at most.
- It uses one window size, 1280 × 800. Iframes and shadow DOM are counted, not read.
- A theme switch that loads a new page is not followed. Switch it in a preview, then press **Scan this view**.

Limits per scan: 30 seconds, 30 MB, 400 requests, 5 navigations. Per service: 2 scans at once, 10 a minute per client address and `SCANS_PER_DAY` (1000) in total.

Known limitations:

- Rate limits are in memory and use the socket address. Behind a reverse proxy, or with several instances, rate-limit at the gateway.
- Memory and CPU are not capped by the code. Set container limits, and restrict egress to public addresses as a second layer.
- Sites that block automated browsers return an error. Roles are inferred from the page and carry a confidence, so check the low ones.
- There is no screenshot-based fallback.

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
  shot.ts          How far the hero's camera move scrolls
  Guard.tsx        Keeps one failing part from blanking the page
  Wheel.tsx        Hue wheel, colour values, palette character
  Photo.tsx        Photo to palette
  Check.tsx        Contrast matrix and colour vision
  Art.tsx, art.ts  Artwork and gradients
  Audit.tsx, audit.ts  The scanner's checks and the proposed light theme
  FixPreview.tsx   The site before and after those fixes
  fix.ts           CSS that fixes what the audit measured
  report.ts        The audit as Markdown, JSON and a printable page
  Compare.tsx      Two saved palettes side by side
  Tools.tsx, css.ts  Shadows, sizes, components, patterns and shapes, as CSS
  pairs.ts         Fonts, pairs, and whether two fonts get along
  starter.ts       The starter page, as one HTML file
  sheet.ts         The brand sheet, as one HTML file
  fontFiles.ts     Font files for the page, or built into a download
  poster.ts        Posters
  Tip.tsx          Tooltips (`data-tip`) and help buttons
  wall.ts          Saves the wall as an image
  sound.ts         Hiss and rattle
  paint.ts         Paint strokes, drips and the places the can sprays by itself
  textures/        Painted brick (Poly Haven, CC0; see CREDITS.txt)
  Controls.tsx     Custom select and colour picker
  models/          Spray can (Poly Haven, CC0; see CREDITS.txt)
  Sampler.tsx      Sample website preview
  fonts/           Twelve fonts (OFL), self-hosted. The site itself uses Instrument Sans and Sedgwick Ave Display
  colorEngine.ts   Pure colour conversions and harmony algorithms
  style.css        Responsive visual system
  main.tsx         React entry point
server/
  index.ts         Standalone scan service
  scan.ts          Request handling, browser, limits, colour ranking
  themes.ts        Reads each theme of a page and checks its report
  preview.ts       Interactive preview sessions
  collect.ts       Colour and theme-control collection that runs inside the scanned page
  network.ts       Address checks and the filtering proxy
AGENT_BUILD_SPEC.md  Full build specification for coding agents
```

## Colour model note

The 38% rule comes from [a reel by @designwithbr](https://www.instagram.com/reel/DhkqEjlI1SG/), who takes the number from the golden ratio.

Chromatic 38 uses HSL for the implementation's saturation and tonal variants. The reel's terms "saturation" and "brightness" can refer to different channels in HSL and HSV; the exact reference output therefore needs to be validated against the creator's intended colour-space interpretation before treating it as a strict reproduction.
