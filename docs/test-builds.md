# Agent Portal test builds

Every manual **Android APK** workflow run publishes a numbered pre-release so sideload builds have a stable name, an always-increasing `versionCode`, and a download URL.

## Versioning

- **N** is the next unused `agent-portal-test-N` tag in the repository (starting at 1).
- **versionName** is `1.1.0-test.N` (for example `1.1.0-test.1`).
- **versionCode** is `89 + N`, so it stays above the last Agent Link combined test (89). Test #1 is `90`, test #2 is `91`, and so on.
- **Tag** is `agent-portal-test-N`.
- **Release title** is `Agent Portal test #N`.
- **Asset** is `agent-portal-test-N.apk`.
- Releases are marked as pre-release. They are debug-signed unless the repository release-keystore secrets are configured.

The Android package id is `com.walladanger.agentportal` and the display name is **Agent Portal**, unless you override them when dispatching. Official `v*` tag builds are unchanged: they use the version in `app.config.ts` and attach to that GitHub Release instead of creating a numbered test release.

Later official Play / App Store builds should use a `versionCode` higher than the latest test build.

## How to trigger a test build

From the GitHub UI:

1. Open [Actions → Android APK](https://github.com/walladanger/agent-portal/actions/workflows/android-apk.yml).
2. Choose **Run workflow**.
3. Select the branch (`test/combined-1` during development, or `main` once that is the release branch).
4. Set **variant** to `release`.
5. Leave package id, app name, and version overrides empty unless you need a side-by-side build.
6. Leave **Publish a numbered test pre-release** checked (the default).

Or from the CLI (after `gh auth`):

```bash
gh workflow run android-apk.yml --repo walladanger/agent-portal --ref test/combined-1 -f variant=release
```

The run takes about 30–40 minutes. When it finishes, the APK is at:

```
https://github.com/walladanger/agent-portal/releases/download/agent-portal-test-N/agent-portal-test-N.apk
```

Uncheck or set `publish_test=false` if you only want a workflow artifact and no GitHub pre-release. Development-variant dispatches upload an artifact but do not publish a numbered release.
