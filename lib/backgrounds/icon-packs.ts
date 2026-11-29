export const ICON_PACKS = ['material', 'lucide', 'phosphor', 'tabler'] as const;
export type IconPack = (typeof ICON_PACKS)[number];
