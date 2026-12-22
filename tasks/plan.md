# Agent Portal open issue completion plan

## Overview

Finish the remaining verifiable work for Agent Portal issues [#35](https://github.com/walladanger/agent-portal/issues/35) and [#27](https://github.com/walladanger/agent-portal/issues/27), then close each only when its recorded acceptance criteria are satisfied. The GitHub issues remain the task tracker; this file records the implementation order and external verification dependencies.

## Current state

- Issue #35's client-side stall fix is merged in PR #36. PR #42 is open and explicitly remains untouched. Real Android plus authenticated-tunnel validation is still required by the issue.
- Issue #27's dashboard slice is merged in PR #40 and model-capability work in PR #41. Pairing/revocation, deterministic Local AI E2E coverage, a production-signed release, and off-network device verification remain.
- The mixer crash fix is carried onto this branch from `triage/portal-mixer-theme`.

## Task list

### Phase 1: Deterministic Local AI behavior

- [ ] Add focused web E2E coverage for the Local AI dashboard's preview/offline states and mutation safety, using the existing fake gateway seam or Playwright interception.
- [ ] Keep all fake gateway responses explicit and verify that no mutation is sent while offline or without the required scope.
- [ ] Run the focused E2E, `npm run test:ci:static`, `npm run test:fake-server:self`, and the full `npm run test:e2e:web` suite.
- [ ] Perform the repository-required human validation of any `tests/e2e/` changes.

### Phase 2: Pairing and remote operation

- [ ] Compare the latest Agent Link Companion and OpenBot gateway contracts with the Portal client; implement only behavior supported by those contracts.
- [ ] Complete paired-token issuance/revocation and verify TLS, route switching, reconnect, and host-restart behavior across the dependent repositories.

### Phase 3: Android release and issue closure

- [ ] Build and install a production-signed ARM64 APK without removing existing app data.
- [ ] Validate issue #35 on an ARM64 Android device with a real authenticated host route and long-running session.
- [ ] Validate issue #27 from outside the home network with Wi-Fi off, including model selection, a harmless agent task, reconnect after host restart, and actual operation receipts.
- [ ] Update both GitHub issues with evidence and close them only after their acceptance criteria pass.

## Constraints and dependencies

- Do not modify, rerun checks for, comment on, or synchronize PR #42.
- The current machine has no ADB device connected. Physical device validation, a configured production signing key, and an authenticated external route are required before issue closure.
- Do not publish host addresses, credentials, or hardware identifiers in repository output.
