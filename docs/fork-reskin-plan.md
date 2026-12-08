# Fork reskin plan: OpenCode fork (`walladanger/opencode`) in the Agent Portal style

Goal: the whole OpenCode fork gets the same color scheme and shell style as Agent Portal
(tile home menu, slate tool panels with blurred backdrops, composer icon rail, blur ramps,
collapsible settings panels, blend-orb background, mute-toggle sliders) without forking its
theming architecture apart.

Fork facts (verified via GitHub API, default branch `dev`): monorepo with
`packages/theme` (tokens), `packages/ui` (components), `packages/web` (web UI),
`packages/app`, `packages/session-ui`, `packages/console`, `packages/desktop`, `packages/tui`.
Because the fork already separates tokens (`theme`) from components (`ui`) from surfaces
(`web`/`desktop`/`tui`), the reskin is token-first: change the palette once, let surfaces inherit.

## Phase 0 — ground truth (½ day)

- Clone the fork, branch `reskin/portal-style` off `dev`.
- Inventory the theme mechanism in `packages/theme`: CSS variables? tailwind config? styled
  tokens? Record which one drives `packages/ui` and `packages/web`.
- Screenshot every surface (web routes, desktop shell, settings, chat, composer, session-ui)
  at the current look into `docs/reskin/before/` for later diffs.
- Decide scope questions with the owner: TUI ANSI palette in or out? scheme switcher
  (8 presets like the phone app) or single fixed palette? desktop window chrome included?

## Phase 1 — token bridge (1 day)

- Port the Agent Portal palette into `packages/theme` as `portal-tokens`: base/mid/accent per
  scheme, `chrome` (surface/raised/border/muted), bubble user/assistant fills + borders,
  `scrim` (alpha ≥ 0.5), slate `toolPanel` family (#1e293b-family, neutral to scheme).
- Expose as CSS variables on `:root` + `[data-theme=dark]`, plus tailwind theme extension if
  the fork uses tailwind. One source of truth; surfaces never hardcode hex.
- Fonts: match the phone stack (system UI + optional loaded families) via the fork's font
  loading path; text-scale slider maps to the same CSS variable.

## Phase 2 — component restyle in `packages/ui` (2–3 days)

Port these Agent Portal components, adapting RN primitives to web/DOM:

- `tile-grid` → 3-column tile grid for the home/menu surface (testIDs kept for e2e).
- `overlay-sheet variant="tools"` → slate sheet + blurred backdrop (web: `backdrop-filter`
  with opaque scrim fallback; respect a blur toggle token).
- Composer icon rail (small circular buttons) + slate tool panel; model summary pill.
- `collapsible-panel` for settings sections; `numeric-slider` off-circle mute toggle.
- Blur ramps at transcript top/bottom edges (web: stacked backdrop-filter strips).
- Blend-orb background layer: 3 morphing radial-gradient orbs, mix-blend only at overlaps;
  half-res not needed on web, but cap orb count and respect `prefers-reduced-motion`.

## Phase 3 — surface sweep ("the whole app") (2 days)

- `packages/web`: apply tokens to routes, chat, settings, approvals, projects.
- `packages/desktop`: window chrome + menu inherit the same variables.
- `packages/session-ui` + `packages/console`: token-driven touches only.
- `packages/tui`: optional; if in scope, map the slate palette to ANSI 16/256 colors.
- Keep every change inside `theme`/`ui`/CSS-variable layers so upstream merges stay clean.

## Phase 4 — validation & release (1 day)

- Screenshot diff `docs/reskin/before/` vs `after/` per surface; owner eyeballs each.
- Run the fork's own checks (turbo build, its test suite) and any Playwright specs; add
  testIDs where the phone app has them so the same selectors work.
- Commit per phase on `reskin/portal-style`; open one PR into the fork's `dev`; release via
  the fork's existing pipeline.

## Risks

- Theme mechanism unknown until Phase 0; if `packages/theme` is weaker than assumed, Phase 1
  grows a CSS-variable layer in `packages/web` instead (same tokens, different host).
- Web blur (`backdrop-filter`) cost on long transcripts: ramps are static strips, not per-frame.
- Upstream drift: token-first layering minimizes merge conflicts with sst/opencode.