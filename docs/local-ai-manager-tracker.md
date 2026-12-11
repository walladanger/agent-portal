# Local AI Manager tracker

Status: local review stage; not ready to publish. Portal was aligned to gateway `a6f60a8384a8d2633e8a6b560b12ce184fae3b44` by source inspection and deterministic mock responses. Gateway startup, real hardware and external access are not verified by this worktree.

- Six read endpoints, scoped owner-key authentication, idempotent writes, explicit confirmation, offline blocking, bounded reconnect, stale-connection protection and receipts are wired. Scope checks distinguish `local_ai:manage` and `agents:run`.
- The gateway has no remote token revocation or usable paired-token auth at this revision. Removing a token on the phone is local only. Persistent agent model routing, task model selection, download pause, and runtime context/GPU placement are not supported by the current gateway; the screen does not claim to apply them.
- The gateway currently advertises some capabilities more broadly than its adapters actually implement. Portal suppresses unverified streaming, tool calling, native Python/GGUF, context and split-GPU flags.
- The Unsloth endpoint does not supply a verified Hugging Face artifact catalog; the UI cannot populate one from this gateway.
- OpenCode submission requires an existing workspace within the gateway's configured roots. OpenBot needs local opt-in and an agent ID or configured default. A mutation timeout means its outcome can be unknown; refresh before retrying.
- The gateway listener is loopback-only; an authorized TLS tunnel is required for external use. Android pairing, certificate behavior, Cloudflare Access, phone install, app resume, connectivity transitions, host operations, and cellular/external Wi-Fi have not been tested on a device. No live inference or agent mutation was performed.
- `npm run gen:i18n`, lint (47 warnings), typecheck, typecheck:tests and Vitest (91 files, 835 tests) passed locally; both fake-server self-tests passed. The full browser suite on the earlier draft had 108 passes and one chat-options visibility timeout. That test passed 3/3 on both clean base `89f0bfa` and this worktree; the intermittent full-suite failure is not resolved and the complete suite must be rerun before publication. CI static passed on the final source (91 files, 835 tests).
- The checked-in Android development build script fails to launch `npx` via Node on Windows. A development debug build succeeded. The release-style build initially failed for armeabi-v7a with Ninja reporting `build.ninja` still dirty after 100 tries; a manual `assembleRelease -PreactNativeArchitectures=arm64-v8a` using the generated development configuration and debug key succeeded, with JavaScript bundled. This is not a production-signed release and has not been installed or launched on a phone. Final incremental build: `android/app/build/outputs/apk/release/app-release.apk`, 87,769,384 bytes; APK signature v2 verifies with the Android Debug certificate. Generated Android and module build outputs are untracked and must not be committed.


## Portal hardening follow-up

- Credentialed Local AI gateway requests require HTTPS unless the endpoint is a literal loopback address or localhost; private LAN and tailnet HTTP are rejected before credentials are sent. This does not change the separate OpenCode connection client. HTTPS indicates configuration, not a separately verified certificate.
- Provider cards send `auto` GPU placement and the model's reported context length on confirmed load/assignment mutations; the runtime-settings panel was removed because the current gateway does not apply GPU placement or context/split overrides, so those controls would be dishonest.
- Remote gateway settings no longer offer a paired-credential fallback: OpenCode uses HTTP Basic auth while the gateway accepts its own owner-key bearer token, so reusing the paired password would fail authentication. It will return only after a scoped gateway pairing contract exists.
- A synchronous single-flight guard covers confirmation taps and provider mutations. A failed local SecureStore deletion is surfaced; removal affects only the current Local AI route and does not touch other routes, OpenCode credentials, or revoke the gateway key.
- CI static checks: 92 Vitest files, 845 tests passed, lint 0 errors / 47 existing warnings, application and test typechecks passed. Scoped storage regression test and gateway parsing/TLS tests also passed. Fake OpenCode v1 and v2 self-tests passed.
- The development ARM64 APK remains debug-signed. Production signing, installation on an Android device, gateway pairing/revocation, TLS tunnel and external Wi-Fi/cellular behavior require separate verification.

- Hardening build: `gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a` succeeded with bundled JavaScript; `android/app/build/outputs/apk/release/app-release.apk` is 88,037,617 bytes and `apksigner verify --print-certs` confirms the Android Debug certificate. `adb devices` listed no devices.
- Hardening browser rerun: `npm run test:e2e:web` passed 109/109 in 7.9 minutes, including the previously intermittent chat-options case. One successful run does not establish that the intermittent failure is fixed.
## Slice 1 — Dashboard & stale/offline integrity (issue #27)

- Added pure Dashboard derivation in `providers/local-ai-dashboard.ts` exposed via `LocalAiProvider` so `HostTelemetryCard` always reflects connection lifecycle state (`PREVIEW (NO LIVE DATA)`, `STALE`, `OFFLINE`, `REVOKED`, `AUTH ERROR`) instead of showing `HEALTHY` on stale cached telemetry, and displays actual reported active models and active OpenCode/OpenBot sessions with zero fabricated readings.
- Added Vitest coverage in `tests/vitest/local-ai-dashboard.test.ts` and documented the Local AI Manager surfaces and state boundaries in `docs/component-inventory.md` and `docs/state-and-data.md`.
- Remaining blockers unchanged: production APK signing, physical Android device install, gateway paired-device token revocation (WP-05), and live cellular/host-restart verification.

Changing the gateway or credential clears readings from the previous host. Before the first successful poll, the dashboard shows the current connection or failure status. An unavailable agent endpoint leaves its own session or bridge summary unavailable while reported host metrics remain visible.

## Slice 2 follow-up — saved agent model assignments

Agent Portal recognizes assignment support when the gateway exposes an assignments array in its status response. With a live connection and the model-management scope, enter an agent ID in an online provider's card, select an installed or running model, and confirm. The gateway checks VRAM, loads the model and saves the assignment. The card shows saved assignments after refresh, including the gateway's target GPU when provided. This flow was matched against companion commit e650414 and does not change task submission or the host's context and GPU settings.
