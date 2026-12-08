import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as React from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { OrbBackground } from '@/components/background/orb-background';
import { GradientLayer } from '@/components/background/gradient-layer';
import { SKIA_BACKGROUNDS, type SkiaKind } from '@/components/background/skia-backgrounds';
import { MOTION_BACKGROUND_SOURCE } from '@/constants/motion-background';
import { BACKGROUND_DEFAULTS, BACKGROUND_KINDS, type BackgroundKind, type BackgroundSettings } from '@/lib/backgrounds/settings';
import { useBackground } from '@/providers/background-context';
import { tokens } from '@/theme/tokens';

/** The active theme's deepest base as "r, g, b" (the readability wash under animated styles). */
const themeDeepRgb = () => { const n = parseInt(tokens.palette.bgDeep.slice(1), 16); return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`; };

type LayerProps = { settings: BackgroundSettings; width?: number; height?: number; paused: boolean };

function GradientFallback({ settings, animate = false }: { settings?: BackgroundSettings; animate?: boolean }) {
  if (settings && settings.kind === 'gradient') return <GradientLayer settings={settings} animate={animate} />;
  return <LinearGradient colors={[...tokens.overlay.gradient]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />;
}

function LoopingVideo({ source, paused }: { source: number; paused: boolean }) {
  const player = useVideoPlayer(source, (p) => {
    p.loop = true;
    p.muted = true;
  });
  React.useEffect(() => {
    if (paused) player.pause();
    else player.play();
  }, [paused, player]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} allowsPictureInPicture={false} />;
}

/**
 * Background registry. Each entry renders one background kind; anything that
 * cannot render (no video file, Skia unavailable on web) falls back to the gradient.
 */
export const BACKGROUND_REGISTRY: Record<BackgroundKind, (props: LayerProps) => React.ReactNode> = {
  gradient: ({ settings }) => <GradientFallback settings={settings} />,
  video: ({ paused, settings }) => (MOTION_BACKGROUND_SOURCE != null ? <View style={[StyleSheet.absoluteFill, { opacity: settings.opacity }]}><LoopingVideo source={MOTION_BACKGROUND_SOURCE} paused={paused} /></View> : null),
  ...(Object.fromEntries(BACKGROUND_KINDS.filter((k): k is SkiaKind => k !== 'gradient' && k !== 'video').map((k) => [k, (props: LayerProps) => renderSkia(k, props)])) as Record<SkiaKind, (props: LayerProps) => React.ReactNode>),
};

function renderSkia(kind: SkiaKind, { settings, width, height, paused }: LayerProps) {
  const Component = SKIA_BACKGROUNDS[kind];
  // Unmounting the canvas while paused stops its frame clock entirely.
  if (!Component || paused) return null;
  return <Component settings={settings} width={width} height={height} />;
}

function useAppActive() {
  const [active, setActive] = React.useState(AppState.currentState !== 'background');
  React.useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => sub.remove();
  }, []);
  return active;
}

/** Renders one background with tint; used full-screen and for the live preview. */
export function BackgroundLayer({ settings, width, height, tint = true }: { settings: BackgroundSettings; width?: number; height?: number; tint?: boolean }) {
  const reducedMotion = useReducedMotion();
  const appActive = useAppActive();
  const animated = !reducedMotion && settings.kind !== 'gradient';
  const content = animated ? BACKGROUND_REGISTRY[settings.kind]({ settings, width, height, paused: !appActive }) : null;
  // Gradients bake readability into their own veil; a fixed indigo wash would muddy other combos.
  const tintAlpha = settings.kind === 'gradient'
    ? undefined
    : settings.kind === 'video'
      ? tokens.overlay.tint
      : `rgba(${themeDeepRgb()}, ${(0.55 * (1 - settings.intensity * 0.6)).toFixed(2)})`;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* Subtle gradient drift stops when the app is backgrounded / screen off and under OS reduce motion. */}
      <GradientFallback settings={animated ? undefined : settings.kind === 'gradient' ? settings : BACKGROUND_DEFAULTS.gradient} animate={settings.kind === 'gradient' && !reducedMotion && appActive} />
      {content}
      {/* User-picked blend orbs glow over the backdrop; the readability wash still sits on top. */}
      <OrbBackground width={width} height={height} />
      {tint && tintAlpha ? <View style={[StyleSheet.absoluteFill, { backgroundColor: tintAlpha }]} /> : null}
    </View>
  );
}

/** Full-screen app background driven by the saved Appearance settings. */
export function MotionBackground() {
  const { settings } = useBackground();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="motion-background">
      <BackgroundLayer settings={settings} />
    </View>
  );
}
