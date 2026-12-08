/**
 * The user-picked "blend orbs" layer (appearance.orbColors): one morphing polar
 * blob per color, drifting on slow Lissajous paths. Overlaps mix where they cross
 * (alpha overdraw) but stay distinct elsewhere. Drawn at half resolution and
 * scaled up, like the shader styles, to keep fill cost low on mid-range Android.
 */
import { Blur, Canvas, Group, Paint, Path, RadialGradient, Skia, vec } from '@shopify/react-native-skia';
import * as React from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useDerivedValue, useFrameCallback, useReducedMotion, useSharedValue, type SharedValue } from 'react-native-reanimated';

import { useOptionalBackground } from '@/providers/background-context';

const SEGMENTS = 44;

/** Polar silhouette of one orb: three harmonics morph the shape over time. */
function morphRadius(theta: number, t: number, phase: number, r: number) {
  return r * (1
    + 0.16 * Math.sin(2 * theta + t * 0.9 + phase)
    + 0.11 * Math.sin(3 * theta - t * 0.6 + phase * 1.7)
    + 0.07 * Math.sin(5 * theta + t * 1.3 + phase * 2.3));
}

function Orb({ color, index, w, h, time, radius }: {
  color: string;
  index: number;
  w: number;
  h: number;
  time: SharedValue<number>;
  radius: number;
}) {
  const shape = useDerivedValue(() => {
    const t = time.value;
    const path = Skia.Path.Make();
    const cx = w * (0.5 + 0.34 * Math.sin(t * 0.10 + index * 2.1));
    const cy = h * (0.5 + 0.30 * Math.cos(t * 0.08 + index * 1.3));
    const r = radius * (1 + 0.10 * Math.sin(t * 0.23 + index * 1.9));
    for (let i = 0; i <= SEGMENTS; i += 1) {
      const theta = (i / SEGMENTS) * Math.PI * 2;
      const rr = morphRadius(theta, t, index * 2.4, r);
      const x = cx + rr * Math.cos(theta);
      const y = cy + rr * Math.sin(theta) * 0.82;
      if (i === 0) path.moveTo(x, y); else path.lineTo(x, y);
    }
    path.close();
    return { path, cx, cy };
  });
  const path = useDerivedValue(() => shape.value.path);
  const center = useDerivedValue(() => vec(shape.value.cx, shape.value.cy));
  return (
    <Path path={path}>
      <RadialGradient c={center} r={radius * 1.2} colors={[color, `${color}00`]} />
    </Path>
  );
}

export function OrbBackground({ width, height }: { width?: number; height?: number }) {
  const bg = useOptionalBackground();
  const win = useWindowDimensions();
  const reduced = useReducedMotion();
  const time = useSharedValue(0);
  const colors = bg?.appearance.orbColors ?? [];
  const speed = bg?.settings.speed ?? 1;
  const blur = Math.max(14, bg?.settings.blur ?? 0);
  const scale = bg?.settings.scale ?? 0.5;
  const opacity = bg?.settings.opacity ?? 1;

  useFrameCallback((frame) => {
    'worklet';
    // Frozen at zero under OS reduce motion: the orbs stay as a still bloom.
    if (!reduced) time.value = (frame.timestamp / 1000) * speed;
  });

  if (colors.length === 0) {
    return null;
  }
  const w = width ?? win.width;
  const h = height ?? win.height;
  // Half resolution, scaled back up: the blur hides the upscale and fill cost drops 4x.
  const hw = Math.max(1, Math.ceil(w / 2));
  const hh = Math.max(1, Math.ceil(h / 2));
  const radius = Math.min(hw, hh) * (0.42 + 0.25 * scale);
  return (
    <View style={{ width: w, height: h, overflow: 'hidden' }} pointerEvents="none">
      <Canvas style={{ position: 'absolute', left: 0, top: 0, width: hw, height: hh, transform: [{ scale: 2 }] }}>
        <Group opacity={opacity} layer={blur > 0 ? <Paint><Blur blur={blur} /></Paint> : undefined}>
          {colors.map((color, index) => (
            <Orb key={index} color={color} index={index} w={hw} h={hh} time={time} radius={radius} />
          ))}
        </Group>
      </Canvas>
    </View>
  );
}