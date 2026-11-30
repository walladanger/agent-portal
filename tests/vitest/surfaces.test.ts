import { describe, expect, it } from 'vitest';

import { CHROME } from '../../lib/backgrounds/schemes';

describe('chat chrome surfaces', () => {
  it('is always Grok Bot grey with a brighter rim', () => {
    expect(CHROME).toMatchObject({ fill: '#1f1f1f', border: '#454545', userFill: '#262626', userBorder: '#4a4a4a', text: '#ececec', muted: '#a3a3a3' });
  });
});
