# F-Droid and FOSS builds

Agent Portal ships a de-Googled **FOSS variant** so the app can be distributed
through F-Droid without the proprietary Android libraries F-Droid's inclusion
policy forbids.

## Why a variant exists

The Play/iOS build uses two proprietary Android components:

- `expo-camera` barcode scanning → Google ML Kit + `play-services-code-scanner` (`opencode pair` QR scanning)
- `expo-notifications` → `com.google.firebase:firebase-messaging` (pulled in even though the app only posts local notifications)

F-Droid forbids Google Play Services and Firebase in all apps, and requires
upstream to provide a build flavour without them. The FOSS variant:

- excludes `expo-camera` from autolinking and plugins, and redirects its JS
  import to a stub in `lib/foss/` via `metro.config.js`; connection setup offers
  manual address entry only
- keeps local task-completion notifications by compiling `expo-notifications`
  against F-Droid's free `firebase-stubs` classes instead of `firebase-messaging`

The self-hosted OpenCode experience (connections, sessions, project, terminal,
files, voice) is unchanged. Only QR scanning is absent.

## Building locally

```bash
npm run build:foss:android
```

This runs `scripts/build-android-release.mjs` with `OPENCODE_BUILD_FLAVOR=foss`.
The FOSS build downloads Firebase stub source revision
`ce90a956aacda17a85c60577ee443aeb83d876ef` into a temporary checkout, supplies it
through `FIREBASE_STUB_SRC_DIR`, and removes the checkout when it exits. An
existing source directory can be supplied through that environment variable.
It then applies `scripts/foss-prepare.mjs` and builds with the FOSS variant:

1. `scripts/foss-prepare.mjs` (shared with the fdroiddata recipe, so both builds
   get byte-identical dependency patches):
   - injects `expo.autolinking.exclude: ["expo-camera", "opencode-updates"]` into
     `package.json` for the duration of the build (the build script restores it)
   - swaps `expo-notifications`' `firebase-messaging` dependency for free stub
     sources supplied through `FIREBASE_STUB_SRC_DIR`; F-Droid supplies its
     pinned `firebase-stub` srclib at the same revision
   - removes `expo-application`'s proprietary `com.android.installreferrer`
     dependency and stubs its `getInstallReferrerAsync` to resolve empty
2. `expo prebuild` and Gradle run with `EXPO_APP_VARIANT=foss`,
   `EXPO_PUBLIC_FOSS=1`, and app id `com.walladanger.agentportal.fdroid`

Signing uses the same `ANDROID_KEYSTORE_*` environment variables as
`npm run build:android`. On CI the `foss-release` job builds the variant, asserts
the APK contains no Play Billing, ML Kit, install-referrer, or
`play-services-code-scanner` libraries, and attaches
`opencode-mobile-fdroid.apk` to `v*` GitHub releases.
The free stub classes keep the `com.google.firebase` package name; that namespace
alone does not indicate that proprietary Firebase code is present. The
preparation script fails if the supplied stub source classes are missing.

The FOSS package id is `com.walladanger.agentportal.fdroid`, so it can be installed
alongside a Play Store build.

## Distribution

There is no self-hosted F-Droid repo. The FOSS build is distributed two ways:

- **Main F-Droid repository** — submission requires a build recipe in an
  `fdroiddata` fork. Because the project does not commit `android/`, a recipe
  cannot use `subdir`; it should run `npm ci`, `scripts/foss-prepare.mjs`,
  `npx expo prebuild -p android --clean`, strip the release `signingConfig`, and
  run `gradle assembleRelease`. Reproducible builds are not enabled. See
  [F-Droid's reproducible-build guide](https://f-droid.org/docs/Reproducible_Builds/).
- **GitHub releases** — the `foss-release` CI job attaches
  `opencode-mobile-fdroid.apk` to `v*` releases for direct sideloading.

Anti-features: voice input relies on the device's system speech recognizer,
which on many devices is supplied by Google. If F-Droid reviewers apply
`NonFreeNet`, declare it rather than dropping voice.

## Keeping the variant working

When changing dependencies or native config:

- `npm run test:ci:static` and `npm run typecheck` must stay green
- `npm run test:vitest` guards the layering via `tests/vitest/architecture.test.ts`; FOSS stubs live in `lib/foss/`
- update the Firebase stub revision in `scripts/build-android-release.mjs`
  and the recipe's `firebase-stub` srclib together if `expo-notifications`
  needs a newer stub API

## Store metadata

F-Droid imports the English text and artwork from
`fastlane/metadata/android/en-US/` at the recipe's pinned source commit. It
contains the summary, full description, title, version-code changelogs, a
512 × 512 PNG icon, and five 1080 × 2424 PNG phone screenshots. Keep this content in the upstream repository; copy only the build
recipe to fdroiddata. A local or uncommitted asset is not available to F-Droid.

The shared FOSS preparation also excludes the local `opencode-updates` Expo module
from autolinking, so Google Play In-App Updates is absent from the FOSS artifact.
The JS boundary disables store update prompts for this flavor.
