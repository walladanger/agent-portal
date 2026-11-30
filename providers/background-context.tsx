import AsyncStorage from '@react-native-async-storage/async-storage';
import * as React from 'react';

import { DEFAULT_APPEARANCE, normalizeAppearance, resolveThemeTokens, type AppearanceSettings } from '@/lib/backgrounds/appearance';
import { FONT_FAMILIES } from '@/lib/backgrounds/fonts';
import { schemeGradient, type SchemeId } from '@/lib/backgrounds/schemes';
import { syncAppIcon } from '@/lib/app-icon';
import {
  BACKGROUND_DEFAULTS,
  BACKGROUND_STORAGE_KEYS,
  deletePreset as deleteFromList,
  normalizePresets,
  normalizeSettings,
  renamePreset as renameInList,
  savePreset as saveToList,
  type BackgroundPreset,
  type BackgroundSettings,
} from '@/lib/backgrounds/settings';
import { useAppFonts } from '@/components/ui/app-fonts';
import { applyThemeTokens } from '@/theme/tokens';

type BackgroundContextValue = {
  settings: BackgroundSettings;
  appearance: AppearanceSettings;
  presets: BackgroundPreset[];
  fontsLoaded: boolean;
  updateAppearance: (patch: Partial<AppearanceSettings>) => void;
  selectScheme: (id: SchemeId) => void;
  savePreset: (name: string) => void;
  loadPreset: (id: string) => void;
  renamePreset: (id: string, name: string) => void;
  deletePreset: (id: string) => void;
};

const BackgroundContext = React.createContext<BackgroundContextValue | null>(null);

function settingsFor(appearance: AppearanceSettings): BackgroundSettings {
  return normalizeSettings({ ...BACKGROUND_DEFAULTS.gradient, ...schemeGradient(appearance.schemeId, appearance.brightness, appearance.motion, appearance.customColor) });
}

function applyAppearance(appearance: AppearanceSettings, fontsLoaded: boolean) {
  const ui = appearance.uiFont !== 'system' && fontsLoaded ? FONT_FAMILIES[appearance.uiFont] : undefined;
  const code = appearance.codeFont !== 'system' && fontsLoaded ? FONT_FAMILIES[appearance.codeFont] : undefined;
  applyThemeTokens({
    ...resolveThemeTokens(appearance),
    typography: { sans: ui?.regular, sansBold: ui?.bold, mono: code?.regular, scale: appearance.textScale },
    iconSettings: { pack: appearance.iconPack },
  });
}

export function BackgroundProvider({ children }: { children: React.ReactNode }) {
  const fontsLoaded = useAppFonts();
  const [settings, setSettings] = React.useState<BackgroundSettings>(() => settingsFor(DEFAULT_APPEARANCE));
  const [appearance, setAppearance] = React.useState<AppearanceSettings>(DEFAULT_APPEARANCE);
  const [presets, setPresets] = React.useState<BackgroundPreset[]>([]);
  const hydrated = React.useRef(false);
  const iconKey = React.useRef<string>('');

  React.useEffect(() => {
    let cancelled = false;
    void AsyncStorage.multiGet([BACKGROUND_STORAGE_KEYS.active, BACKGROUND_STORAGE_KEYS.presets, BACKGROUND_STORAGE_KEYS.appearance])
      .then(([[, active], [, stored], [, look]]) => {
        if (cancelled) return;
        const savedBg = active ? JSON.parse(active) : undefined;
        const savedLook = look ? JSON.parse(look) : undefined;
        const nextLook = normalizeAppearance(savedLook, savedBg);
        const nextBg = settingsFor(nextLook);
        setAppearance(nextLook);
        setSettings(nextBg);
        if (stored) setPresets(normalizePresets(JSON.parse(stored)));
        hydrated.current = true;
        void AsyncStorage.multiSet([
          [BACKGROUND_STORAGE_KEYS.appearance, JSON.stringify(nextLook)],
          [BACKGROUND_STORAGE_KEYS.active, JSON.stringify(nextBg)],
        ]).catch(() => undefined);
      })
      .catch(() => { hydrated.current = true; });
    return () => { cancelled = true; };
  }, []);

  React.useEffect(() => { applyAppearance(appearance, fontsLoaded); }, [appearance, fontsLoaded]);

  React.useEffect(() => {
    if (!hydrated.current) return;
    const key = `${appearance.matchIcon}:${appearance.schemeId}:${appearance.customColor}`;
    if (iconKey.current === key) return;
    iconKey.current = key;
    void syncAppIcon(appearance.schemeId, appearance.matchIcon, appearance.customColor);
  }, [appearance.schemeId, appearance.matchIcon, appearance.customColor]);

  const persist = React.useCallback((key: string, value: unknown) => {
    if (hydrated.current) void AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => undefined);
  }, []);

  const value = React.useMemo<BackgroundContextValue>(() => {
    const setLook = (next: AppearanceSettings) => {
      const look = normalizeAppearance(next);
      const bg = settingsFor(look);
      persist(BACKGROUND_STORAGE_KEYS.appearance, look);
      persist(BACKGROUND_STORAGE_KEYS.active, bg);
      setAppearance(look);
      setSettings(bg);
    };
    const setList = (next: BackgroundPreset[]) => { hydrated.current = true; persist(BACKGROUND_STORAGE_KEYS.presets, next); setPresets(next); };
    return {
      settings,
      appearance,
      presets,
      fontsLoaded,
      updateAppearance: (patch) => setLook({ ...appearance, ...patch }),
      selectScheme: (id) => setLook({ ...appearance, schemeId: id }),
      savePreset: (name) => setList(saveToList(presets, name, settings, undefined, appearance)),
      loadPreset: (id) => {
        const p = presets.find((x) => x.id === id);
        if (!p) return;
        if (p.appearance) setLook(normalizeAppearance(p.appearance, p.settings));
      },
      renamePreset: (id, name) => setList(renameInList(presets, id, name)),
      deletePreset: (id) => setList(deleteFromList(presets, id)),
    };
  }, [settings, appearance, presets, fontsLoaded, persist]);

  return <BackgroundContext.Provider value={value}>{children}</BackgroundContext.Provider>;
}

export function useBackground(): BackgroundContextValue {
  const ctx = React.useContext(BackgroundContext);
  if (!ctx) throw new Error('useBackground must be used inside BackgroundProvider');
  return ctx;
}

/** Like useBackground, but null outside the provider (for leaf components such as chat text). */
export function useOptionalBackground(): BackgroundContextValue | null {
  return React.useContext(BackgroundContext);
}
