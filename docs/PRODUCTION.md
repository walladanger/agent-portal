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
| P5  | Inline code: no chip box, near-invisible themed tint | OpenBot "GitHub Lead Coder and Maintainer" | Delegated (handoff prompt ready) | `backgroundColor` = accent 8% alpha, `borderColor` transparent; codeBlock untouched; gates green | Spec in handoff prompt |
| P6  | Bold emphasis: full accent color | OpenBot "GitHub Lead Coder and Maintainer" | Delegated (handoff prompt ready) | `strongColor = mixHex(color, theme.accent, 1)`; gates green | `lib/backgrounds/text-effects.ts:97` |
| P7  | OpenCode fork reskin in Agent Portal style | Warwick / build agent | Ready (scope calls open) | Phase 1 token bridge in `walladanger/opencode` `packages/ui` theme; `bun run check` green | Phases 0-4 + branch/i18n/commit rules in `docs/fork-reskin-plan.md` |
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
