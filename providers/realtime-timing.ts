const E2E_MODE = typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_E2E_MODE === '1';
export const SSE_STALENESS_MS = E2E_MODE ? 3000 : 90_000;
export const SSE_FOREGROUND_CYCLE_MS = E2E_MODE ? 1000 : 15_000;
export const WATCHDOG_TICK_MS = 7000;
// A safety pass may only wait this long on any single refresh. Longer than the
// per-request read deadline is unnecessary because a stalled read already
// settles at that bound; a non-fetch refresh (for example a native surface
// call) can stay pending much longer, and that must not be allowed to hold
// the reconcile in-flight guard and strand the polls, the foreground re-assert,
// and a queued full rebuild. E2E builds shorten it so a stuck refresh is
// recoverable inside a test.
export const RECONCILE_REFRESH_BOUND_MS = E2E_MODE ? 2000 : 30_000;
