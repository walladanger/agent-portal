import { describe, expect, it } from 'vitest';

import { normalizeAppearance } from '../../lib/backgrounds/appearance';
import { SCHEMES } from '../../lib/backgrounds/schemes';
import { BACKGROUND_DEFAULTS, migratePreset, normalizePresets, normalizeSettings, PRESET_SCHEMA } from '../../lib/backgrounds/settings';

describe('preset migration to schema 5 (unified schemes)', () => {
  it('is the current schema and defaults a bare look to the Portal gradient', () => {
    expect(PRESET_SCHEMA).toBe(5);
    expect(normalizeSettings(null)).toEqual(BACKGROUND_DEFAULTS.gradient);
    expect(BACKGROUND_DEFAULTS.gradient).toMatchObject({ kind: 'gradient', colorA: '#ff5a1f', glowPosition: 'bottom' });
  });

  it('maps a legacy indigo theme + swirl background onto the Purple scheme', () => {
    const [p] = normalizePresets([{
      id: 'old', name: 'Old look', schema: 2,
      settings: { kind: 'swirl', colorA: '#6d5cff', colorB: '#1a1446', colorBack: '#0b0a2a', speed: 1, density: 0.5, intensity: 0.5, blur: 0, opacity: 1 },
      appearance: { themeId: 'deepIndigo', skinId: 'glass', uiFont: 'system', codeFont: 'system', textScale: 1, iconPack: 'material' },
    }]);
    expect(p.schema).toBe(5);
    expect(p.appearance?.schemeId).toBe('purple');
    expect(p.appearance?.text).toEqual(normalizeAppearance({}).text);
    expect(p.settings).toMatchObject({ kind: 'gradient', glowPosition: 'bottom', colorA: SCHEMES.purple.accent, colorBack: SCHEMES.purple.base });
  });

  it('maps stored Portal colors onto the Portal scheme and anchors the glow at the bottom', () => {
    const p = migratePreset({
      id: 'mine', name: 'Orange night', schema: 4,
      settings: normalizeSettings({ kind: 'gradient', colorA: '#ff5a1f', colorB: '#3d1a0b', colorBack: '#170a05', glowPosition: 'bottomRight' }),
      appearance: { themeId: 'portal' },
    } as never);
    expect(p.schema).toBe(5);
    expect(p.appearance?.schemeId).toBe('portal');
    expect(p.settings.glowPosition).toBe('bottom');
    expect(p.settings.colorBack).toBe(SCHEMES.portal.base);
  });

  it('is idempotent for already-migrated presets', () => {
    const once = normalizePresets([{ id: 'b', name: 'Mine', schema: PRESET_SCHEMA, settings: BACKGROUND_DEFAULTS.gradient, appearance: normalizeAppearance({ schemeId: 'green' }) }]);
    expect(normalizePresets(once)).toEqual(once);
    expect(once[0].appearance?.schemeId).toBe('green');
  });

  it('survives garbage by falling back to the Portal gradient', () => {
    expect(normalizePresets([{ id: 'x', name: 'x', settings: 'nope' }])[0].settings.kind).toBe('gradient');
  });
});
