/**
 * The app's custom URL schemes.
 *
 * New links use `agentportal://`. The legacy `opencodemobile://` scheme is
 * still registered and accepted so existing QR codes, session links, and
 * OAuth redirects keep working. The OpenCode pairing protocol (`type=opencode`,
 * query shape, one-time codes) is unchanged.
 */
export const APP_SCHEME = 'agentportal';
export const LEGACY_APP_SCHEMES = ['opencodemobile'] as const;
export const APP_SCHEMES = [APP_SCHEME, ...LEGACY_APP_SCHEMES] as const;
export type AppScheme = (typeof APP_SCHEMES)[number];

const SCHEME_ALT = APP_SCHEMES.join('|');

/** True when `url` starts with a registered app scheme and the optional path prefix (for example `session/`). */
export function isAppSchemeUrl(url: string, pathPrefix = ''): boolean {
  const path = pathPrefix.replace(/^\//, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^(?:${SCHEME_ALT})://${path}`, 'i').test(url);
}

/** Build a primary-scheme URL from a path and optional query (`session/id?x=1`). */
export function withAppScheme(pathAndQuery: string): string {
  return `${APP_SCHEME}://${pathAndQuery.replace(/^\/+/, '')}`;
}
