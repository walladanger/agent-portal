import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { Linking, Platform } from 'react-native';

export type UpdatePhase = 'none' | 'available' | 'downloading' | 'downloaded' | 'installing';
export type UpdateSource = 'play' | 'github' | 'app-store';
export type GitHubUpdateAsset = { tag: string; name: string; sha256: string; versionName: string; versionCode: number; size: number };
export type UpdateSnapshot = { phase: UpdatePhase; version?: string; source?: UpdateSource; githubAsset?: GitHubUpdateAsset };
export type UpdateEvent = { phase: UpdatePhase | 'cancelled' | 'failed' };
export type AppUpdateApi = {
  nativeConsent?: boolean;
  supportsRecovery?: boolean;
  check: (options?: { recoveryOnly?: boolean }) => Promise<UpdateSnapshot>;
  start: () => Promise<boolean>;
  complete: () => Promise<void>;
  subscribe: (listener: (event: UpdateEvent) => void) => () => void;
};

type NativeUpdates = {
  check: AppUpdateApi['check'];
  startFlexibleUpdate: AppUpdateApi['start'];
  completeUpdate: AppUpdateApi['complete'];
  getAppStoreInstallation: () => Promise<{ eligible: boolean; bundleId?: string; installedVersion?: string }>;
  getGitHubInstallInfo: () => Promise<{ eligible: boolean; packageName?: string; installedVersionCode?: number; downloading?: boolean; pending?: { versionName: string; versionCode: number } }>;
  startGitHubUpdate: (asset: GitHubUpdateAsset) => Promise<boolean>;
  completeGitHubUpdate: () => Promise<void>;
  addListener: (event: 'status', callback: (event: UpdateEvent) => void) => { remove: () => void };
};

// Apple release versions are numeric components, not general semver or Android version codes.
export function isNewerStoreVersion(store: unknown, installed: unknown) {
  const parts = (value: unknown) => typeof value === 'string' && /^\d+(\.\d+){0,2}$/.test(value)
    ? value.split('.').map(Number) : undefined;
  const next = parts(store), current = parts(installed);
  if (!next || !current || [...next, ...current].some((value) => !Number.isSafeInteger(value))) return false;
  for (let i = 0; i < 3; i++) {
    const difference = (next[i] ?? 0) - (current[i] ?? 0);
    if (difference) return difference > 0;
  }
  return false;
}

export function appStoreCandidate(data: unknown, appId: string, bundleId: string, installedVersion: string): UpdateSnapshot {
  if (!data || typeof data !== 'object' || !('results' in data) || !Array.isArray(data.results)) return { phase: 'none' };
  const entry = data.results.find((item: unknown) => item && typeof item === 'object' &&
    'trackId' in item && String(item.trackId) === appId && 'bundleId' in item && item.bundleId === bundleId);
  return entry && isNewerStoreVersion(entry.version, installedVersion)
    ? { phase: 'available', version: entry.version } : { phase: 'none' };
}

type GitHubRelease = { tag_name?: unknown; draft?: unknown; prerelease?: unknown; assets?: unknown };
type GitHubReleaseAsset = { name?: unknown; browser_download_url?: unknown; digest?: unknown; size?: unknown };
type GitHubReleaseManifest = { packageName?: unknown; versionName?: unknown; versionCode?: unknown; apkAssetName?: unknown };

/** Resolves only stable, signed production APK assets from the configured repository. */
export function githubReleaseCandidate(release: unknown, manifest: unknown, owner: string, repo: string,
  packageName: string, installedVersionCode: number): UpdateSnapshot {
  if (!release || typeof release !== 'object' || !manifest || typeof manifest !== 'object') return { phase: 'none' };
  const data = release as GitHubRelease;
  const details = manifest as GitHubReleaseManifest;
  if (data.draft !== false || data.prerelease !== false || !Array.isArray(data.assets) ||
    typeof details.versionName !== 'string' || !/^\d+\.\d+\.\d+$/.test(details.versionName) ||
    data.tag_name !== `v${details.versionName}` || details.packageName !== packageName ||
    typeof details.apkAssetName !== 'string' || details.apkAssetName !== `agent-portal-production-v${details.versionName}.apk` ||
    typeof details.versionCode !== 'number' || !Number.isSafeInteger(details.versionCode) || details.versionCode <= installedVersionCode ||
    !Number.isSafeInteger(installedVersionCode) || !/^[a-zA-Z0-9-]+$/.test(owner) || !/^[a-zA-Z0-9-]+$/.test(repo)) return { phase: 'none' };
  const assets = data.assets as GitHubReleaseAsset[];
  const apk = assets.find((asset) => asset && typeof asset === 'object' && asset.name === details.apkAssetName);
  if (!apk || !Number.isSafeInteger(apk.size) || (apk.size as number) <= 0 || (apk.size as number) > 250 * 1024 * 1024 ||
    typeof apk.digest !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(apk.digest)) return { phase: 'none' };
  const expectedUrl = `https://github.com/${owner}/${repo}/releases/download/v${details.versionName}/${details.apkAssetName}`;
  if (apk.browser_download_url !== expectedUrl) return { phase: 'none' };
  return {
    phase: 'available', source: 'github', version: details.versionName,
    githubAsset: { tag: `v${details.versionName}`, name: details.apkAssetName,
      sha256: apk.digest.slice('sha256:'.length), versionName: details.versionName,
      versionCode: details.versionCode, size: apk.size as number },
  };
}

type UpdateTest = {
  snapshot: UpdateSnapshot; checks: number; events: string[];
  nativeConsent?: boolean; startResult?: boolean; startError?: boolean; completeError?: boolean;
  emit?: (event: UpdateEvent) => void;
};

export function loadAppUpdates(): AppUpdateApi | null {
  const config = Constants.expoConfig;
  const options = config?.extra?.updates;
  if (Platform.OS === 'web') {
    // Explicit development E2E builds only; ordinary web never resolves native modules.
    const test = config?.extra?.e2eMode && options?.testing
      ? (globalThis as typeof globalThis & { __appUpdateTest?: UpdateTest }).__appUpdateTest : undefined;
    if (!test) return null;
    return {
      nativeConsent: test.nativeConsent !== false,
      supportsRecovery: true,
      check: async () => { test.checks++; return { ...test.snapshot }; },
      start: async () => {
        test.events.push('start');
        if (test.startError) throw new Error('Store unavailable');
        if (test.startResult === false) return false;
        test.snapshot = { ...test.snapshot, phase: 'downloading' };
        test.emit?.({ phase: 'downloading' });
        return true;
      },
      complete: async () => {
        test.events.push('complete');
        if (test.completeError) throw new Error('Installation failed');
      },
      subscribe: (listener) => {
        test.emit = (event) => {
          if (event.phase !== 'failed' && event.phase !== 'cancelled') test.snapshot = { ...test.snapshot, phase: event.phase };
          listener(event);
        };
        return () => { delete test.emit; };
      },
    };
  }
  if (!options?.enabled || config?.extra?.foss || config?.extra?.e2eMode ||
    Constants.executionEnvironment === 'storeClient') return null;
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return null;
  const appId = options.appStoreId;
  const githubRelease = options.githubRelease;
  if (Platform.OS === 'ios' && (typeof appId !== 'string' || !/^[1-9]\d*$/.test(appId))) return null;
  const native = requireOptionalNativeModule<NativeUpdates>('OpencodeUpdates');
  if (!native) return null;
  if (Platform.OS === 'android') {
    let source: UpdateSource | undefined;
    let githubCandidate: GitHubUpdateAsset | undefined;
    const enabledGithub = githubRelease?.enabled === true &&
      typeof githubRelease.owner === 'string' && typeof githubRelease.repo === 'string';
    return {
      nativeConsent: true,
      supportsRecovery: true,
      check: async ({ recoveryOnly = false } = {}) => {
        const play = await native.check();
        if (play.phase !== 'none') { source = 'play'; githubCandidate = undefined; return { ...play, source: 'play' }; }
        source = undefined; githubCandidate = undefined;
        if (!enabledGithub || typeof native.getGitHubInstallInfo !== 'function') { source = undefined; return play; }
        if (!/^[a-zA-Z0-9-]+$/.test(githubRelease.owner) || !/^[a-zA-Z0-9-]+$/.test(githubRelease.repo)) return { phase: 'none' };
        const installation = await native.getGitHubInstallInfo();
        if (!installation.eligible || typeof installation.packageName !== 'string' ||
          typeof installation.installedVersionCode !== 'number' || !Number.isSafeInteger(installation.installedVersionCode)) {
          source = undefined; githubCandidate = undefined; return { phase: 'none' };
        }
        if (installation.downloading === true) {
          source = 'github'; githubCandidate = undefined;
          return { phase: 'downloading', source };
        }
        if (installation.pending && installation.pending.versionCode > installation.installedVersionCode) {
          source = 'github'; githubCandidate = undefined;
          return { phase: 'downloaded', source, version: installation.pending.versionName };
        }
        if (recoveryOnly) { source = undefined; githubCandidate = undefined; return { phase: 'none' }; }
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);
        try {
          const endpoint = `https://api.github.com/repos/${githubRelease.owner}/${githubRelease.repo}/releases/latest`;
          const response = await fetch(endpoint, { signal: controller.signal, headers: {
            Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
          } });
          if (!response.ok) return { phase: 'none' };
          const release = await response.json() as GitHubRelease;
          const metadataAsset = Array.isArray(release.assets)
            ? (release.assets as GitHubReleaseAsset[]).find((asset) => asset && typeof asset === 'object' && asset.name === 'agent-portal-release.json') : undefined;
          const expectedMetadataUrl = typeof release.tag_name === 'string'
            ? `https://github.com/${githubRelease.owner}/${githubRelease.repo}/releases/download/${release.tag_name}/agent-portal-release.json` : '';
          if (!metadataAsset || metadataAsset.browser_download_url !== expectedMetadataUrl ||
            !/^v\d+\.\d+\.\d+$/.test(String(release.tag_name))) return { phase: 'none' };
          const metadataResponse = await fetch(expectedMetadataUrl, { signal: controller.signal });
          if (!metadataResponse.ok) return { phase: 'none' };
          const candidate = githubReleaseCandidate(release, await metadataResponse.json(),
            githubRelease.owner, githubRelease.repo, installation.packageName, installation.installedVersionCode);
          source = candidate.source;
          githubCandidate = candidate.githubAsset;
          return candidate;
        } finally { clearTimeout(timeout); }
      },
      start: async () => {
        if (source === 'github') {
          if (!githubCandidate || typeof native.startGitHubUpdate !== 'function') return false;
          return native.startGitHubUpdate(githubCandidate);
        }
        return native.startFlexibleUpdate();
      },
      complete: () => source === 'github' && typeof native.completeGitHubUpdate === 'function'
        ? native.completeGitHubUpdate() : native.completeUpdate(),
      subscribe: (callback) => { const subscription = native.addListener('status', callback); return () => subscription.remove(); },
    };
  }

  const country = options.appStoreCountry;
  const lookup = `https://itunes.apple.com/lookup?id=${appId}${typeof country === 'string' && /^[a-z]{2}$/i.test(country) ? `&country=${country}` : ''}`;
  const destination = `https://apps.apple.com/app/id${appId}`;
  return {
    check: async () => {
      // Tolerate native rejections (e.g. StoreKit failures): an update check must
      // never surface an error or an unhandled rejection, only "no update".
      let installation: { eligible: boolean; bundleId?: string; installedVersion?: string };
      try {
        installation = await native.getAppStoreInstallation();
      } catch {
        return { phase: 'none' } as const;
      }
      if (!installation.eligible || typeof installation.bundleId !== 'string' || installation.bundleId !== config?.ios?.bundleIdentifier || !installation.installedVersion) return { phase: 'none' };
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      try {
        const response = await fetch(lookup, { signal: controller.signal });
        if (!response.ok) throw new Error('App Store lookup failed');
        const candidate = appStoreCandidate(await response.json(), appId, installation.bundleId, installation.installedVersion);
        return candidate.phase === 'available' ? { ...candidate, source: 'app-store' } : candidate;
      } finally { clearTimeout(timeout); }
    },
    start: async () => { await Linking.openURL(destination); return true; },
    complete: async () => {},
    subscribe: () => () => {},
  };
}
