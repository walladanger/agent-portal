# Agent Portal — production list (single source of truth)

This file is the one production list for Agent Portal (this repo) and the OpenCode
fork reskin it drives. It lives in the GitHub folder locally and online:
`walladanger/agent-portal` → `docs/PRODUCTION.md` (branch `main`).

Rules:

- Do not create another production/backlog list anywhere (no side .md files, no
  issue dumps). New production work gets a row here first.
- Update the row in place when status, owner, or criteria change.
- Mark Done only after the validation gate passes: typecheck + lint + vitest +
  `npm run test:e2e:web` (112 tests) for app work; the fork's `bun run check` for
  fork work.
- Conventional commit titles; PRs target `main` (agent-portal) or `dev` (fork).

## Active

| ID  | Task | Owner | Status | Acceptance criteria / validation | Notes |
|-----|------|-------|--------|----------------------------------|-------|
| P1  | Model row in chat options: provider line-art icon + model name only | Warwick / build agent | Done 2026-12-08 | Options sheet shows the provider's themed line-art mark with the model name; no provider name; e2e + static gates green | Icon in `chat-composer.tsx` |
| P2  | Prompt library: 10 built-in editable prompts | Warwick / build agent | Done 2026-12-08 | Chat + menu = pick only (tap = append to draft, arrow = send now); Settings → Prompts = edit / add / delete / restore defaults; gates green | `lib/chat-prompts.ts`, `prompt-picker.tsx`, `prompts-section.tsx`; 8-locale keys |
| P3  | Edge blur ramps: stronger, skin-independent, faint→strong, tunable | Warwick / build agent | Done 2026-12-08 | Ramp renders regardless of skin (Android 12+/iOS); ~120px, 6 strips, max ~45, dark wash; Appearance slider with off toggle | `components/ui/blur-ramp.tsx`, `background-section.tsx` |
| P4  | Bubble transparency ~10% | Warwick / build agent | Done 2026-12-08 | Appearance token + slider with off toggle; both bubble fills; `resolveThemeTokens` pure and testable | `lib/backgrounds/appearance.ts` |
| P5  | Inline code: no chip box, soft accent-tinted text, subtle monospace face | Warwick / build agent | Done 2026-12-16 | `backgroundColor`/`borderColor` transparent, text = 42% accent mix, JetBrains Mono when loaded; codeBlock untouched; gates green | Updated from earlier accented chip tint |
| P6  | Bold emphasis: full accent color | OpenBot "GitHub Lead Coder and Maintainer" | Done 2026-12-08 | `strongColor = mixHex(color, theme.accent, 1)`; gates green | Merged via PR #39 |
| P7  | OpenCode fork reskin in Agent Portal style | Warwick / build agent | In progress (scope decided 2026-12-11) | Every P7.x row Done; one PR from `reskin-portal-style` into fork `dev`; `bun run check` green | Scope (owner, 2026-12-11): one fixed palette, the `portal` scheme (accent `#ff7a45`); no scheme switcher; TUI theme out; native desktop window controls out. Phases in `docs/fork-reskin-plan.md`; work split into P7.1 to P7.22 |
| P7.1| Reskin: create branch `reskin-portal-style` off fork `origin/dev` | Warwick / build agent | Todo | Branch exists on GitHub, based on current `dev` | Fork PR #7 (desktop port 2.4.3) also targets `dev`; rebase once it merges |
| P7.2| Reskin Phase 0: before screenshots of every surface | Warwick / build agent | Todo | PNGs in `docs/reskin/before/` for home, chat, composer, settings, session view, desktop shell, dark and light | Needs the app running (desktop build on Windows or the web dev server) |
| P7.3| Reskin Phase 1: add `portal` theme file (dark) | Warwick / build agent | Todo | `packages/ui/src/theme/themes/portal.json` shows in the theme picker as "Agent Portal"; palette seeds: neutral from portal base, primary/interactive `#ff7a45`, ink `#ececec`; `bun typecheck` in `packages/ui` | Theme files load via `import.meta.glob` in `theme/context.tsx`; add `portal` to its `names` map |
| P7.4| Reskin Phase 1: chrome and bubble overrides | Warwick / build agent | Todo | `overrides` in `portal.json` set surface, raised, border and muted from Agent Portal `CHROME` (`#1f1f1f`, `#454545`, `#a3a3a3`) plus user/assistant bubble fills and borders; emitted as CSS variables; no hex in components | Source: `lib/backgrounds/schemes.ts` `CHROME`, `theme/tokens.ts` `bubble` |
| P7.5| Reskin Phase 1: scrim and slate tool-panel tokens | Warwick / build agent | Todo | New override keys for scrim (alpha at least 0.5, `rgba(15, 23, 42, 0.55)`) and the `toolPanel` slate family, emitted as CSS variables | Neutral to scheme; used by Phase 2 sheets and panels |
| P7.6| Reskin Phase 1: light variant of `portal.json` | Warwick / build agent | Todo | Light mode uses the portal accent on stock light neutrals; body text contrast at least 4.5:1 | Agent Portal is dark-only; owner confirms the light look in P7.10 |
| P7.7| Reskin Phase 1: make `portal` the default theme | Warwick / build agent | Todo | A fresh profile opens in Agent Portal; a theme the user already picked is kept; `packages/app/src/theme-preload.test.ts` updated and green | Fallback `oc-2` is hardcoded in `packages/ui/src/theme/context.tsx` and `packages/app/public/oc-theme-preload.js` |
| P7.8| Reskin Phase 1: fonts and text scale | Warwick / build agent | Todo | Sans and mono go through `var(--font-family-sans)` and `var(--font-family-mono)` set to the phone's system UI stack; no new font files unless the owner asks | Plan Phase 1, fonts bullet |
| P7.9| Reskin Phase 1: gate and commit | Warwick / build agent | Todo | `bun run check` at the root plus `bun typecheck` in `packages/ui` and `packages/app` pass; commit `feat(ui): add Agent Portal theme` | Fork Actions has not run since Nov 3, so run checks locally |
| P7.10| Reskin Phase 1: owner review screenshots | Warwick / build agent | Todo | After PNGs per surface in `docs/reskin/after/phase1/`; owner OK before Phase 2 |  |
| P7.11| Reskin Phase 2: tile grid for home/menu | Warwick / build agent | Todo | 3-column tile grid in `packages/ui`; testIDs kept for e2e |  |
| P7.12| Reskin Phase 2: tools sheet with blurred backdrop | Warwick / build agent | Todo | Slate sheet with `backdrop-filter`, opaque scrim fallback, blur toggle token |  |
| P7.13| Reskin Phase 2: composer icon rail, slate tool panel, model pill | Warwick / build agent | Todo | Small circular buttons; slate panel; model summary pill; new copy through i18n keys | Fork PR #5 (enlarge composer) touches the same area; land or close it first |
| P7.14| Reskin Phase 2: collapsible settings panels | Warwick / build agent | Todo | Settings sections use `collapsible-panel`; i18n keys for new copy |  |
| P7.15| Reskin Phase 2: mute-toggle slider | Warwick / build agent | Todo | `numeric-slider` with off circle |  |
| P7.16| Reskin Phase 2: transcript edge blur ramps | Warwick / build agent | Todo | Static stacked `backdrop-filter` strips at top and bottom, not per-frame |  |
| P7.17| Reskin Phase 2: blend-orb background | Warwick / build agent | Todo | At most 3 morphing orbs; respects `prefers-reduced-motion` |  |
| P7.18| Reskin Phase 3: app surfaces sweep | Warwick / build agent | Todo | Routes, chat, settings, approvals, projects in `packages/app` use tokens only; no hardcoded hex | Plan says `packages/web`, but that is the marketing site; the app is `packages/app` |
| P7.19| Reskin Phase 3: session-ui and console touches | Warwick / build agent | Todo | `packages/session-ui` and `packages/console` take token-driven changes only |  |
| P7.20| Reskin Phase 3: desktop shell check | Warwick / build agent | Todo | App-drawn titlebar and window background follow the theme on Windows and macOS | Native min/max/close buttons stay default (out of scope) |
| P7.21| Reskin Phase 4: before/after screenshot diff | Warwick / build agent | Todo | Per-surface diff of `before/` and `after/`; owner checks each |  |
| P7.22| Reskin Phase 4: final checks and PR | Warwick / build agent | Todo | `bun run check` and Playwright specs pass; one PR from `reskin-portal-style` into fork `dev` |  |
| P8  | Production list maintained as single source of truth | Warwick / ChatGPT | In progress | This file is the only list; rows kept current; committed + pushed | ChatGPT maintains per production prompt |

## Done (last 30 days)

| ID | Task | Completed | Validation |
|----|------|-----------|------------|
| D1 | Shell restyle: tile home grid, slate tool panels, composer rail, provider panels, blur ramps, live preview, mute toggles | 2026-12-08 | typecheck, lint, 858 vitest, 112 e2e |
| D2 | Blend orbs background (≤3 user colors, morphing) | 2026-12-08 | typecheck, lint, 858 vitest, 112 e2e |
| D3 | Fork reskin Phase 0: clone, theme inventory, token-bridge mapping | 2026-12-08 | inventory recorded in `docs/fork-reskin-plan.md` |
| D4 | Chat quick menu: kebab on every library row (rename, favorite, move to project folder, delete); move re-groups the chat under a chosen project folder (app-side, persisted) | 2026-12-08 | typecheck, lint, 864 vitest, 112 e2e |
| D5 | Edge blur ramp: skin-independent, ~120px, 6 strips, max ~45, dark wash, tunable in Appearance with off toggle | 2026-12-08 | typecheck, lint, 864 vitest |
| D6 | Bubble transparency ~10% by default, tunable in Appearance with off toggle | 2026-12-08 | typecheck, lint, 864 vitest |
