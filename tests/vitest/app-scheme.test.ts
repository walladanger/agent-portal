import { describe, expect, it } from 'vitest';

import { APP_SCHEME, APP_SCHEMES, isAppSchemeUrl, withAppScheme } from '@/lib/app-scheme';

describe('app scheme', () => {
  it('uses agentportal as the primary scheme and still lists the legacy scheme', () => {
    expect(APP_SCHEME).toBe('agentportal');
    expect(APP_SCHEMES).toEqual(['agentportal', 'opencodemobile']);
    expect(withAppScheme('session/abc?x=1')).toBe('agentportal://session/abc?x=1');
  });

  it('recognizes both schemes for session links and rejects others', () => {
    expect(isAppSchemeUrl('agentportal://session/one', 'session/')).toBe(true);
    expect(isAppSchemeUrl('opencodemobile://session/one', 'session/')).toBe(true);
    expect(isAppSchemeUrl('https://example.com/session/one', 'session/')).toBe(false);
    expect(isAppSchemeUrl('agentportal://connect', 'session/')).toBe(false);
  });
});
