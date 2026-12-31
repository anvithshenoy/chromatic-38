# Claude Code instructions

Before making changes, read `AGENT_BUILD_SPEC.md` and `README.md` completely. Treat `AGENT_BUILD_SPEC.md` as the product and engineering contract.

Preserve the React + Vite + TypeScript architecture and the editorial visual direction. Keep colour math pure in `src/colorEngine.ts`. Never implement arbitrary website scanning in the browser or through an untrusted public proxy. Live scanning must use a server-side browser with the SSRF protections in the spec. Run `npm run build` and tests after changes, and report only commands actually executed.
