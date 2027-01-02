# Chromatic 38 — Product & Engineering Brief

This document is the implementation contract for Claude Code, Claude Desktop, Antigravity, and other coding agents. Read it before modifying the project.

## Product vision

Build **Chromatic 38**, a polished colour-system tool with three connected capabilities:

1. Generate palettes from a chosen base colour using selectable colour-harmony rules.
2. Scan a public website and extract its existing visual colour system.
3. Save, compare, refine, validate, and export palettes.

The 38% method is the signature feature, not the only supported rule. Do not reduce the product to a generic random palette generator.

## Current stack

- React 18 + Vite + TypeScript.
- Native CSS; do not introduce Tailwind.
- `lucide-react` for icons, `motion` for animation, `three` for the hero (lazy-loaded), `react-router` 7 for routes (8 needs React 19).
- `playwright-core` for the scanner service in `server/`.
- Browser `localStorage` for the initial saved-palette library.
- Pure colour math lives in `src/colorEngine.ts`.
- UI lives in `src/App.tsx`; styling in `src/style.css`.
- Keep the app deployable as a static Vite frontend while the scanner API is developed separately.

## Current implemented features

- Palette generator with seven selectable rules: Chromatic 38, monochromatic, complementary, analogous, triadic, split-complementary, tetradic.
- HEX input, native colour picker, random base colour.
- Palette size selector (3/4/5/6/8). Every rule except Chromatic 38 must return exactly that many: once its hues run out, the rest are tints and shades of the same hues.
- Individual swatch lock/unlock. Locks outlive a new base, a new rule and Random. A new base releases only the first swatch's lock; if all are locked, a new rule or Random releases them.
- Previous steps back through every palette of the visit.
- Photo to palette in the browser (`extractColours`), with draggable pins. Pictures are never uploaded.
- Hue wheel, colour notations, tints and shades, and a deterministic name and character for each palette (`describePalette`).
- Contrast matrix with explanations and fixes, and colour vision simulations (`Check.tsx`).
- Art page: generated artwork and gradients, exported as PNG or CSS.
- Copy HEX values.
- Contrast ratio readout against white (informational only; not a full accessibility audit).
- Save palettes to localStorage; load and delete saved palettes.
- Export palette as CSS variables or JSON.
- Website scanner UI with live API mode and an explicit sample-data preview mode.
- Scanned colour can be selected as a generator base.
- Theme-aware colour audit. The server measures (`collect.ts`, `themes.ts`), the browser judges (`src/audit.ts`, pure). Rules are entries in `RULES`, chosen by the user and separate from the harmony rules. Opinions never report an error, text that cannot be measured is never a pass, and nothing claims WCAG compliance.
- Layout checks: 8 point grid (4 as the half step), length of the spacing scale, near-miss left edges. Always opinions. The preview has an 8px overlay.
- Audit report as PDF (print window), Markdown, JSON and HTML, all from `reportData` in `src/report.ts`. Text from the scanned site is untrusted: escape it in every format.
- Suggested light theme with every pairing checked, a component preview, and CSS, JSON and Tailwind export.
- Responsive layout and Space shortcut for random base colour.

## Colour theory requirements

### General
- Normalize HEX input (3- and 6-digit) to uppercase six-digit HEX.
- Use deterministic, tested colour conversions. Avoid mixing HSL and HSV concepts without clearly naming them.
- Keep generation functions pure and independently testable.
- Preserve the user's base colour exactly as the first swatch unless a rule explicitly specifies otherwise.
- Hue arithmetic must wrap modulo 360.

### Chromatic 38
- Main: exact input colour.
- Accent: rotate hue by 38% of 360 degrees = 136.8 degrees. The current implementation rotates backward (−136.8°), matching the direction suggested by the reel's blue-to-lime example. Keep this consistent unless the product owner changes it.
- Neutral bases (black, white, grey) have no hue to rotate: Accent moves 38% in lightness instead, and Light or Dark step the other way when they would land on Main. Other rules become an even ladder of greys.
- Light: preserve hue; multiply HSL saturation by 0.38 and increase lightness in a controlled way. This is an implementation interpretation because the source description says “keep 38% saturation” but does not define lightness. Document the chosen treatment in UI/help text.
- Dark: preserve hue; multiply HSL lightness by 0.38. The reel says brightness, which is commonly HSV Value; if changing to HSV Value, label it explicitly and update tests. Do not silently conflate brightness and HSL lightness.
- Chromatic 38 outputs four named colours: Main, Accent, Light, Dark. The general palette-size selector must not distort this signature four-colour method.
- Validate the published example `#2477F2` and document any differences caused by colour-space interpretation. Never hardcode the example output as the algorithm.

### Other harmony rules
- Monochromatic: one hue, several lightness/saturation variations.
- Complementary: base and hue +180°.
- Analogous: neighbouring hues around the base (default spread ±30° and ±60°).
- Triadic: base, +120°, +240°.
- Split complementary: base, +150°, +210°.
- Tetradic: base, +90°, +180°, +270°.
- Generate usable tonal variants when a rule has fewer hue anchors than requested swatch count. Do not duplicate swatches to fill the count.
- Provide unit tests for hue wraparound, black/white/grey edge cases, short HEX, conversion round trips, and each harmony's hue positions.

## Website scanner — required production behaviour

The current UI calls `POST /api/scan` with `{ "url": "https://..." }`. It is implemented in `server/` and mounted by Vite in dev and preview. Do not attempt to fetch arbitrary websites directly from the browser because of CORS and security constraints.

### Recommended scanner architecture
- Nitro server route (for example `server/api/scan.post.ts`) or a dedicated Node service.
- Playwright + Chromium for rendering public websites and inspecting computed styles after page load.
- Keep the browser and scan execution on the server. Return a normalized JSON result only.
- Suggested response:
  ```json
  {
    "url": "https://example.com",
    "colors": [
      { "hex": "#123456", "role": "Primary / brand", "count": 12 }
    ]
  }
  ```
- Extract from computed `color`, `background-color`, `border-color`, `outline-color`, `text-decoration-color`, gradients, SVG `fill`/`stroke`, and relevant pseudo-elements where practical.
- Capture colour samples from visible rendered UI, not every hidden DOM node.
- Normalize alpha/transparency by compositing against the actual background when possible.
- Cluster near-identical colours (e.g. perceptual distance in OKLab/Delta E, not only string equality).
- Rank by frequency, area, semantic location, and contrast; avoid calling the most frequent neutral the brand colour by default.
- Infer semantic roles cautiously: logo/brand, primary CTA, link, heading/body text, page background, surface/card, border, status. Mark uncertain roles as “unclassified”.
- Include source counts and confidence/role metadata where available.
- Add screenshot-derived colour sampling as a secondary fallback, not the only extraction method.
- Add bounded scan duration, page size, navigation count, request count, and memory/CPU limits.
- Do not store scanned page content or screenshots unless explicitly required by a future feature.

### Mandatory security controls (SSRF)
- Accept only `http:` and `https:` URLs.
- Resolve DNS and reject loopback, private, link-local, multicast, reserved, and metadata-service IP ranges for IPv4 and IPv6.
- Revalidate every redirect and every navigation/request destination; DNS rebinding must not bypass validation.
- Block requests to localhost, internal hostnames, cloud metadata endpoints, and private network ranges.
- Restrict browser network access with request interception and ideally network/container egress policy.
- Reject credentials in URLs, unusual ports unless explicitly allowed, malformed URLs, and excessively long URLs.
- Apply rate limits, per-user quotas if accounts are introduced, concurrency limits, and request timeouts.
- Do not expose arbitrary browser debugging endpoints or allow user-supplied Playwright code.
- Return safe, generic errors; log diagnostic details server-side without leaking internal addresses.
- Add tests for localhost, private IPv4/IPv6, redirects to private hosts, DNS rebinding strategy, metadata endpoints, invalid schemes, and oversized requests.

## UX and design direction

- Deliberately distinct from the owner's portfolio: a dark light-stage, Instrument Sans and small radii. The interface takes its colours from the current palette (`interfaceTone`, contrast-checked), and a graffiti mode, on by default, puts it on a painted brick wall where a can sprays headings, swatches and frames on scroll. Body text and controls stay in Instrument Sans. The palette lives in the address (`encodeRecipe`), so links reproduce it. The hero's camera follows the scroll (`src/shot.ts`) and must keep a static version for reduced motion. Dragging always has a tap and keyboard equivalent. The hero is a three.js scene of realistic objects painted with the palette; form controls are custom but keep native keyboard and screen-reader behaviour; motion uses `motion/react` layout morphs.
- Strong typographic hierarchy; compact technical labels; large colour swatches.
- Keep the interface feeling like a creative tool, not an admin dashboard.
- Maintain keyboard support, visible focus states, semantic labels, and reduced-motion support.
- Make mobile controls usable without hover. Swatch copy must also be available by tap/click.
- Keep the navigation clear: Generator, Art, Scanner, Library. The generator page runs in working order: find colours, bend them, apply them to a site, check them.
- Explain that a harmonious palette is not automatically accessible. Accessibility checks should test actual foreground/background pairs using WCAG 2.2 contrast thresholds (4.5:1 normal text, 3:1 large text; UI component/non-text contrast as applicable).

## Product upgrades to implement next

### P0 — correctness and reliability
1. Add automated unit tests for colour conversions and every harmony rule.
2. Fix locked swatch behaviour so a locked colour remains stable when the base colour or rule changes, and define what happens when palette size changes.
3. Improve Chromatic 38's colour-space documentation and test the reel's sample palette.
4. Add proper error, loading, timeout, empty-result, and retry states to website scanning.
5. Validate imported/saved localStorage data before rendering; handle corrupted and oversized storage safely.
6. Add full keyboard focus states and non-hover copy affordances.

### P1 — scanner quality
1. Implement the secure server-side scanner described above.
2. Add scan history and scan result provenance (URL, scan time, method, confidence).
3. Group results into Brand, Accent, Background, Surface, Text, Border, and Status roles.
4. Allow selecting multiple extracted colours as palette anchors.
5. Compare current website palette with generated alternatives.

### P2 — design-system utilities
1. WCAG contrast matrix for text/background combinations, with AA/AAA status.
2. Light and dark theme token generation.
3. Export CSS variables, JSON design tokens, Tailwind config (optional), and PNG palette sheet.
4. Palette naming and tags; duplicate and compare palettes.
5. Shareable palette URL using query/hash state; no account required initially.
6. Image upload and dominant-colour extraction, processed locally where possible.
7. UI preview with sample components (buttons, cards, text, inputs) rendered using the chosen palette.

## Engineering rules for agents
- Inspect existing code before editing. Do not blindly replace working files.
- Keep `src/colorEngine.ts` independent of React and browser APIs.
- Do not add a backend dependency unless the scanner route is actually implemented and documented.
- Do not claim website scanning works in production until `/api/scan` is connected to a secure server-side scanner. The sample-data preview is explicitly not a real scan.
- Do not use an insecure public proxy or browser-side `fetch(url)` workaround.
- Keep TypeScript strict; avoid `any` and avoid suppressing compiler errors.
- Add tests for new colour logic and security validation.
- Keep the project easy to deploy; document environment variables and deployment topology.
- Run `npm run build` and tests after changes. Report commands that were not run; never claim success without evidence.

## Acceptance criteria
- A user can choose a base colour and switch among all seven harmony rules.
- Chromatic 38 consistently produces Main, Accent, Light, Dark from the documented formula.
- Other rules produce correct hue relationships and useful tonal variants.
- A user can lock, copy, save, reload, delete, and export palettes.
- Scanner preview mode is clearly labelled as sample data.
- Live scanning calls `/api/scan`; no unsafe client-side arbitrary URL fetch exists.
- Production scanner blocks SSRF and has bounded resource usage.
- Layout works at 320px mobile width through large desktop widths.
- Colour calculations are covered by automated tests.
- README documents setup, scripts, scanner setup, deployment, and known limitations.
