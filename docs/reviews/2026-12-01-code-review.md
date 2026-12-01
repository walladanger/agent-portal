# Agent Portal code review — 2026-12-01

## Scope and evidence

Reviewed default branch `main` at `26278d20507131ac7dcab742a57597dd5a05e46d`. This is a review and implementation backlog only; application code, tests, dependencies and settings are unchanged.

Read repository instructions and architecture/state/testing documentation; inspected provider orchestration, connection profiles and credential storage, protocol adapters, HTTP/SSE/pairing, project/file/worktree operations, session caching, attachments/share parsing, terminal transport and selected components, scripts and CI. Retrieved 136 provider/protocol/helper files plus selected documentation, workflows and UI files. This is a broad static snapshot review, not a guarantee that every defect has been found or every asset/native screen audited.

Observed [Build](https://github.com/walladanger/agent-portal/actions/runs/46532871793) and [Push on main](https://github.com/walladanger/agent-portal/actions/runs/46532870280) successful for the reviewed SHA. Open PR and open issue queries returned empty at review time. The shared validation workflow runs static checks, fake-server self-tests and web Playwright flows. Existing CI success is evidence from GitHub, not a claim that this review reran those suites.

Two controlled checks used dummy credentials and local/mocked responses; no real credentials, external model service, production server or network listener was involved. Full Expo/native runtime, physical devices, installed APK/iOS packages, live OpenCode V1/V2 and actual Cloudflare Access deployment were not exercised. No fresh dependency-advisory audit was performed.

## Findings

| ID | Severity | Confidence | Evidence status | Summary |
|---|---|---|---|---|
| AP-01 | High | High | Static + controlled reproduction | Global Cloudflare Access credentials are attached to unrelated destinations |
| AP-02 | Medium | High | Static + direct helper reproduction | Access error classification buffers the complete body before limiting it |
| AP-03 | Medium | High | Static, acknowledged existing limitation | V2 file save can overwrite a concurrent server edit |

### AP-01 — Bind Cloudflare Access credentials to their trusted origin

**Evidence:** [lib/opencode/client/access.ts:10](https://github.com/walladanger/agent-portal/blob/26278d20507131ac7dcab742a57597dd5a05e46d/lib/opencode/client/access.ts#L10) stores one global credential pair; [lib/opencode/client/access.ts:21](https://github.com/walladanger/agent-portal/blob/26278d20507131ac7dcab742a57597dd5a05e46d/lib/opencode/client/access.ts#L21) returns it without destination information. [lib/opencode/client/fetch.ts:27](https://github.com/walladanger/agent-portal/blob/26278d20507131ac7dcab742a57597dd5a05e46d/lib/opencode/client/fetch.ts#L27) unconditionally adds those headers at line 38, before selecting or validating the destination. Pairing accepts HTTP/HTTPS server addresses at [lib/opencode/pairing.ts:14](https://github.com/walladanger/agent-portal/blob/26278d20507131ac7dcab742a57597dd5a05e46d/lib/opencode/pairing.ts#L14), filters only device-local addresses at lines 64–72, then calls that transport with a candidate address at [lib/opencode/pairing.ts:90](https://github.com/walladanger/agent-portal/blob/26278d20507131ac7dcab742a57597dd5a05e46d/lib/opencode/pairing.ts#L90). The scoped fetch wrappers also retain foreign origins and call the same transport ([lib/opencode/client/fetch.ts:68](https://github.com/walladanger/agent-portal/blob/26278d20507131ac7dcab742a57597dd5a05e46d/lib/opencode/client/fetch.ts#L68) and line 100).

**Trigger and consequence:** After configuring an Access service token for server A, connecting or importing a pairing payload for unrelated server B sends A's `CF-Access-Client-Id` and `CF-Access-Client-Secret` to B. A malicious pairing destination can collect the credentials; allowed HTTP destinations additionally lack transport encryption. Pairing's manual redirect policy does not prevent credentials reaching the initial candidate destination.

**Controlled reproduction:** Actual `access.ts` and a TypeScript-stripped copy of actual `fetch.ts`, with imports/dependencies injected and transport mocked, were used to set dummy Access credentials and call `fetchConnection('https://unrelated-review.invalid/auth/connect/dummy', { redirect: 'manual' })`. Captured outgoing headers contained the dummy Access secret. This verifies the header-selection logic, not native transport behavior or a full pairing UI flow.

**Smallest safe improvement:** Store credentials against a canonical approved origin/profile, pass that scope explicitly to every HTTP/SSE/WebSocket client, and attach them only when destination matches. Pairing discovery to a new origin must start without another origin's token. Do not derive trust solely from the URL supplied by a pairing payload.

**Verification:** With credentials scoped to A, capture requests for A and unrelated B across normal calls, probes, pairing, scoped/prefix adapters and socket reconnects. A receives the token; B never does. Cover server switching, redirects and HTTP candidates using dummy tokens. Include a native device test because browser and Expo redirect/header behavior differ.

### AP-02 — Bound Access error-body reads before buffering

**Evidence:** [lib/opencode/client/access.ts:68](https://github.com/walladanger/agent-portal/blob/26278d20507131ac7dcab742a57597dd5a05e46d/lib/opencode/client/access.ts#L68) inspects non-Access-header 403 responses and unexpected HTML. `readBody` at [lib/opencode/client/access.ts:82](https://github.com/walladanger/agent-portal/blob/26278d20507131ac7dcab742a57597dd5a05e46d/lib/opencode/client/access.ts#L82) awaits `response.clone().text()` before slicing to 64 KiB. Therefore 64 KiB limits the final string examined, not bytes fetched or memory allocated. The finite-read deadline wraps clone consumption ([lib/opencode/client/read-deadline.ts:21](https://github.com/walladanger/agent-portal/blob/26278d20507131ac7dcab742a57597dd5a05e46d/lib/opencode/client/read-deadline.ts#L21)), so this finding does **not** claim a timeout bypass for ordinary finite GET/HEAD reads.

**Trigger and consequence:** A proxy or server returns a large 403/HTML body. Classification downloads/decodes the entire clone, increasing memory pressure and duplicating response buffering on mobile before the actual consumer can handle the error.

**Direct reproduction:** Imported the original `access.ts` under Node 24 and called `isAccessBlockedResponse` with a local status-403 Response whose stream produced 160 chunks of 65,536 bytes. It consumed all 10,485,760 bytes and returned `false`; the intended classification slice is 65,536 bytes. No network was used.

**Smallest improvement:** Read at most the intended byte limit from the clone's stream, stop and cancel that reader at the limit, and decode only those bytes. Preserve cancellation and deadline semantics; retain header-only detection before reading.

**Verification:** Supply a multi-megabyte streaming 403 without Access markers and assert bounded classification consumption and reader cancellation. Cover a marker inside the prefix, a marker outside the limit, UTF-8 chunk boundaries, body-read failures and aborted/slow responses. Qualify the supported Expo Response stream behavior.

### AP-03 — Make V2 editor writes conflict-aware

**Evidence:** [providers/use-project-file-actions.ts:77](https://github.com/walladanger/agent-portal/blob/26278d20507131ac7dcab742a57597dd5a05e46d/providers/use-project-file-actions.ts#L77) reads the latest content and compares it to the editor's expected content (lines 80–83), then invokes `saveFile` at line 86. [providers/services/project-service.ts:28](https://github.com/walladanger/agent-portal/blob/26278d20507131ac7dcab742a57597dd5a05e46d/providers/services/project-service.ts#L28) uses a patch for V1 but performs an unconditional V2 full-file write at line 31. The source explicitly acknowledges the non-atomic check/write limitation at line 30.

**Trigger and consequence:** The mobile editor reads version A, its pre-save comparison succeeds, another agent writes B, and the mobile save then writes C. B is overwritten; the post-save read can return C and report success. This is a confirmed interleaving in the implementation, not a claim that a real user has already lost data.

**Smallest improvement:** Use an upstream conditional-write/revision/hash contract when supported and propagate a conflict response that retains the local draft. Until that exists, explicitly communicate the overwrite limitation and consider disabling unsafe V2 writes in shared active workspaces or offering a draft/diff export. Another client-side read cannot make this atomic.

**Verification:** Deterministically insert another write between the pre-read and write. A fixed conditional path must reject the stale save, preserve B and retain draft C for review. Exercise both V1 patch behavior and V2 capability/fallback handling.

## Additional improvement backlog

These are suggestions or unverified risks, not additional confirmed production failures.

| Priority | Suggestion and evidence | Acceptance criteria |
|---|---|---|
| Medium | Prefer non-forced worktree deletion, with a separate explicit discard action if needed. [providers/services/project-service.ts:48](https://github.com/walladanger/agent-portal/blob/26278d20507131ac7dcab742a57597dd5a05e46d/providers/services/project-service.ts#L48) always sends `force: true` for V2. Existing UI confirmation says removal cannot be undone, but does not explicitly mention uncommitted changes. Actual server dirty-worktree semantics were not tested. | A dirty worktree cannot lose edits through ordinary removal; any force action names the data loss and requires an explicit user choice. Cover V1/V2 differences. |
| Low | Remove or repair the unused V1 `listFiles` wrapper at [lib/opencode/compat/v1/project.ts:13](https://github.com/walladanger/agent-portal/blob/26278d20507131ac7dcab742a57597dd5a05e46d/lib/opencode/compat/v1/project.ts#L13). It passes an empty root to `projectEntries`; [lib/opencode/project.ts:7](https://github.com/walladanger/agent-portal/blob/26278d20507131ac7dcab742a57597dd5a05e46d/lib/opencode/project.ts#L7) rejects an empty root for nonempty entries. Current provider flow correctly bypasses this wrapper ([providers/services/project-service.ts:10](https://github.com/walladanger/agent-portal/blob/26278d20507131ac7dcab742a57597dd5a05e46d/providers/services/project-service.ts#L10)), so this is a latent API trap, not a current file-browser failure. | No misleading unused export remains, or its explicit root contract is correct and tested through a real caller. |
| Low | Make editor save wording capability-specific. [lib/i18n/locales/en/project.json:18](https://github.com/walladanger/agent-portal/blob/26278d20507131ac7dcab742a57597dd5a05e46d/lib/i18n/locales/en/project.json#L18) describes a VCS patch while the V2 path writes full file contents. | UI explains the actual operation and concurrency behavior for each server contract; update all supported translations consistently. |
| Low | Pin third-party CI actions to reviewed immutable SHAs and automate update PRs. [.github/workflows/validate.yml:27](https://github.com/walladanger/agent-portal/blob/26278d20507131ac7dcab742a57597dd5a05e46d/.github/workflows/validate.yml#L27) uses moving major action tags. This is supply-chain hardening, not evidence of a compromised action. | Build/validation workflows use immutable action refs with readable version comments; dependency automation maintains them. |
| Medium | Add focused real-device qualification to the existing web/fake-server suite, especially Access-token scoping, connection switching, SSE/terminal reconnect and cancellation. | A short release checklist records Android/iOS device results, selected server contract/version and reconnect outcomes; keep the existing shared CI gate rather than duplicating it. |

## Suggested implementation order

1. Fix and regression-test Access credential scoping before using additional remote servers or importing third-party pairing payloads.
2. Bound error-classification reads and qualify native stream handling.
3. Decide the V2 conditional-write/fallback product contract and preserve drafts on conflicts.
4. Address worktree safety and capability-specific copy, then remove the unused adapter trap and harden CI refs.

No application fixes were made as part of this review. Proposed tests describe acceptance criteria for future authorized implementation; no application test fixtures were changed.
