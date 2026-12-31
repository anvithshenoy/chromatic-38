# Build Chromatic 38 — Agent task

You are working in an existing React + Vite + TypeScript project. First read `AGENT_BUILD_SPEC.md`, `README.md`, and the agent-specific instructions (`CLAUDE.md` or `ANTIGRAVITY.md`).

Your task is to continue this project into a production-ready colour-system studio. Preserve the existing editorial visual style and existing features.

## Required work order

1. Audit the existing implementation and report any bugs or mismatches with the specification.
2. Add automated tests for HEX parsing, RGB/HSL conversion, hue wrapping, edge cases, and all harmony algorithms.
3. Review the Chromatic 38 formula against the supplied reference palette. Explicitly document whether saturation/brightness are HSV or HSL channels. Do not claim exact reproduction until verified.
4. Fix swatch locking so locked values survive regeneration and changes to base/rule in a predictable way. Add tests.
5. Implement a secure server-side `POST /api/scan` endpoint using Nitro and Playwright/Chromium (or a clearly justified equivalent). Do not implement browser-side arbitrary URL fetches.
6. Implement SSRF protections: DNS/IP validation, redirect and navigation revalidation, block private/loopback/link-local/metadata ranges, request interception, resource limits, timeouts, concurrency limits and rate limiting. Add security tests.
7. Extract visible computed CSS colours, gradients and SVG colours; normalize alpha; cluster perceptually similar colours; infer semantic roles with confidence; return the documented response schema.
8. Add scanner loading, timeout, retry, invalid URL, blocked URL, empty result and partial result states.
9. Add WCAG contrast matrix for actual foreground/background pairs, light/dark token variants, PNG export and design-token export.
10. Verify responsive layout, keyboard access, visible focus, reduced motion and non-hover interaction.
11. Run lint, tests and production build. Fix all failures. In the completion report, list exactly which commands passed and any remaining limitations.

## Non-negotiable constraints

- Do not remove or regress the seven harmony methods.
- Do not present scanner sample data as a real scan.
- Do not use an insecure public proxy.
- Do not trust URL validation based only on string parsing; resolve and validate IPs and revalidate redirects/navigation.
- Keep pure colour math outside React components.
- Avoid `any`, unexplained type suppressions, and hardcoded palette outputs.
- Never state that the scanner is production-ready until the security controls and tests exist.
