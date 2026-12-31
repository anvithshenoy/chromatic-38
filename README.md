# Chromatic 38

A colour-system studio for generating palettes with colour harmony rules and extracting colours from public websites.

## Features

- Seven harmony methods: Chromatic 38, monochromatic, complementary, analogous, triadic, split-complementary, and tetradic.
- HEX input, colour picker, random base, adjustable palette size, swatch locking, and copy-to-clipboard.
- Save palettes locally; reopen or delete them.
- Export CSS variables and JSON.
- Website scanner interface with a clearly labelled sample-data preview.
- Light and dark themes.
- Responsive layout and keyboard shortcut (`Space`) for a random base colour.

## Run locally

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
npm run preview
```

## Tests

```bash
npm test   # needs Node 22.18+, which runs TypeScript directly
```

## Website scanning status

The scanner UI is implemented, but live scanning requires a secure server-side `POST /api/scan` endpoint. It is not safe or reliable to fetch arbitrary websites directly from the browser because of CORS and server-side request forgery risks. Enable **Preview with sample data** to inspect the scanner results UI without a backend.

Read [`AGENT_BUILD_SPEC.md`](./AGENT_BUILD_SPEC.md) for the complete scanner architecture, SSRF controls, colour math, product roadmap, and agent instructions.

## Project structure

```text
src/
  App.tsx          React application and feature views
  Deck.tsx         Draggable tray showing the live palette
  fonts/           KEMONE, Schibsted Grotesk and ginger, self-hosted
  colorEngine.ts   Pure colour conversions and harmony algorithms
  style.css        Responsive visual system
  main.tsx         React entry point
AGENT_BUILD_SPEC.md  Full build specification for coding agents
```

## Colour model note

Chromatic 38 uses HSL for the implementation's saturation and tonal variants. The reel's terms “saturation” and “brightness” can refer to different channels in HSL and HSV; the exact reference output therefore needs to be validated against the creator's intended colour-space interpretation before treating it as a strict reproduction.
