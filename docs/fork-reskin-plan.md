# Fork reskin plan: OpenCode fork (`walladanger/opencode`) in the Agent Portal style

Goal: the whole OpenCode fork gets the same color scheme and shell style as Agent Portal
(tile home menu, slate tool panels with blurred backdrops, composer icon rail, blur ramps,
collapsible settings panels, blend-orb background, mute-toggle sliders) without forking its
theming architecture apart.

Fork facts (verified via GitHub API, default branch `dev`): monorepo with
`packages/theme` (TUI ANSI themes only), `packages/ui` (Solid components + the web theme
engine), `packages/web` (Astro marketing site), `packages/app` (the app itself: Solid+Vite,
Playwright component/e2e specs), `packages/session-ui`, `packages/desktop`, `packages/tui`.
Because the fork already separates tokens (`theme`) from components (`ui`) from surfaces
(`web`/`desktop`/`tui`), the reskin is token-first: change the palette once, let surfaces inherit.

## Phase 0 findings (inventory, 2026-12-08)

Web theme mechanism, all in `packages/ui/src/theme`:

- `color.ts`: oklch utilities; `generateScale(seed, isDark)` yields a 12-step ramp;
  `generateNeutralScale(seed, isDark, ink?)`; `blend`/`withAlpha`/`shift`.
- `resolve.ts`: `resolveThemeVariant(variant, isDark)` turns one `ThemeVariant`
  (`{ palette }` compact or `{ seeds }`) into the semantic `ResolvedTheme` map
  (`background-*`, `surface-*`, `input-*`, `text-*`, `border-*`, `icon-*`, `button-*`,
  `syntax-*`, `markdown-*`); `themeToCss()` emits `--<token>: value` variables that every
  component consumes via `var(--token)`.
- `styles/theme.css` + `colors.css`: base metrics (fonts, radii, shadows, spacing) and
  legacy hue aliases.

The bridge is therefore exact, not guessed: the Agent Portal scheme maps onto a
`ThemeVariant.palette` seed set (neutral ← scheme base, primary/accent/interactive ← scheme
accent, ink ← chrome text when using the compact variant), and portal-specific semantics
(scrim alpha, slate tool panel, bubble fills, orb colors) ride the variant's `overrides`
map, which flows into the same CSS variables — new semantic tokens without schema surgery.

Constraints from the fork's AGENTS.md, binding for every fork edit:

- Conventional commit/PR titles `type(scope): summary`; branch names ≤ 3 words, hyphens only
  (this reskin uses `reskin-portal-style`); base off `origin/dev`, PRs target `dev`.
- User-visible copy in `packages/ui` goes through i18n keys (English source strings only);
  count-sensitive copy via `plural(baseKey, count, params)`.
- Typography uses the shared metrics variables; fonts via `var(--font-family-sans|mono)`.
- Checks: `bun run check` at the root; `bun typecheck` from the affected package directory;
  tests run from package directories after reading `.opencode/skills`.

Scope decided by the owner (2026-12-11): one fixed palette, the `portal` scheme (accent
`#ff7a45`); no scheme switcher; TUI ANSI theme out; native desktop window controls out
(the titlebar is drawn by the app and inherits the tokens). Tasks: P7.1 to P7.22 in
`docs/PRODUCTION.md`.

## Phase 0 — ground truth (½ day)

- Clone the fork, branch `reskin-portal-style` off `dev` (the fork forbids slashes in branch
  names; its AGENTS.md also sets the conventions listed above).
- Inventory the theme mechanism in `packages/theme`: CSS variables? tailwind config? styled
  tokens? Record which one drives `packages/ui` and `packages/web`.
- Screenshot every surface (web routes, desktop shell, settings, chat, composer, session-ui)
  at the current look into `docs/reskin/before/` for later diffs.
- Scope questions decided 2026-12-11 (see above): fixed `portal` palette, TUI out,
  native window controls out.

## Phase 1 — token bridge (1 day)

- Port the Agent Portal `portal` palette into `packages/ui/src/theme/themes/portal.json`
  (`packages/theme` holds TUI themes only): base/mid/accent, `chrome`
  (surface/raised/border/muted), bubble user/assistant fills + borders,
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

- `packages/app`: apply tokens to routes, chat, settings, approvals, projects (`packages/web`
  is the marketing site).
- `packages/desktop`: app-drawn titlebar + menu inherit the same variables; native window
  controls stay default (out of scope).
- `packages/session-ui` + `packages/console`: token-driven touches only.
- `packages/tui`: out of scope (owner decision, 2026-12-11).
- Keep every change inside `theme`/`ui`/CSS-variable layers so upstream merges stay clean.

## Phase 4 — validation & release (1 day)

- Screenshot diff `docs/reskin/before/` vs `after/` per surface; owner eyeballs each.
- Run the fork's own checks (turbo build, its test suite) and any Playwright specs; add
  testIDs where the phone app has them so the same selectors work.
- Commit per phase on `reskin-portal-style`; open one PR into the fork's `dev`; release via
  the fork's existing pipeline.

## Risks

- Theme mechanism unknown until Phase 0; if `packages/theme` is weaker than assumed, Phase 1
  grows a CSS-variable layer in `packages/web` instead (same tokens, different host).
- Web blur (`backdrop-filter`) cost on long transcripts: ramps are static strips, not per-frame.
- Upstream drift: token-first layering minimizes merge conflicts with sst/opencode.