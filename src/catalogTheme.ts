import type { CSSProperties } from 'react';
import { BadgePercent, BookOpen, Box, Coffee, Dumbbell, Gamepad2, type LucideIcon, Shirt, Sofa, Smartphone, Sparkles, Star, Tag } from 'lucide-react';

/** 棚やタイルの色。bg は面、accent は帯や印、ink は bg の上の文字（4.5:1 以上）。onAccent は accent の上の印（既定は白） */
export type Tone = { bg: string; accent: string; ink: string; icon: LucideIcon; onAccent?: string };

export const categoryTones: Record<string, Tone> = {
  電子機器: { bg: '#e3edfb', accent: '#2f6fd6', ink: '#173a6e', icon: Smartphone },
  衣類: { bg: '#fbe6ee', accent: '#d4487e', ink: '#6d1f3f', icon: Shirt },
  本: { bg: '#f5ebda', accent: '#b7772a', ink: '#5c3a12', icon: BookOpen },
  スポーツ: { bg: '#e0f3e8', accent: '#1f9a5a', ink: '#12532f', icon: Dumbbell },
  おもちゃ: { bg: '#fff0d2', accent: '#f0a020', ink: '#6b4300', icon: Gamepad2, onAccent: '#3d2600' },
  インテリア: { bg: '#eee6f8', accent: '#7a55c7', ink: '#3d2670', icon: Sofa },
  食品: { bg: '#fde6da', accent: '#e0612f', ink: '#6e2a10', icon: Coffee },
  その他: { bg: '#e0f0f2', accent: '#2a8c98', ink: '#134a52', icon: Box },
};

export const themeTones: Record<'under1000' | 'topRated' | 'fresh' | 'featured', Tone> = {
  under1000: { bg: '#fff3c9', accent: '#e8b100', ink: '#5e4500', icon: BadgePercent, onAccent: '#3a2b00' },
  topRated: { bg: '#fde3dc', accent: '#c8452a', ink: '#6b2312', icon: Star },
  fresh: { bg: '#dcf2ee', accent: '#16917c', ink: '#0d4c41', icon: Sparkles },
  featured: { bg: '#e3ecdf', accent: '#204636', ink: '#192c24', icon: Tag },
};

const fallback = categoryTones['その他'];
export const toneOf = (category?: string) => (category && categoryTones[category]) || fallback;

/** CSS 変数として渡す */
export const toneVars = (tone: Pick<Tone, 'bg' | 'accent' | 'ink' | 'onAccent'>) =>
  ({ '--tone-bg': tone.bg, '--tone-accent': tone.accent, '--tone-ink': tone.ink, '--tone-on-accent': tone.onAccent ?? '#fff' }) as CSSProperties;

/** ストアのブランドカラーから棚の色を作る。色が無い・読めないときは落ち着いた緑 */
export function storeTone(brand?: string | null) {
  if (!brand || !/^#[0-9a-f]{6}$/i.test(brand)) return { bg: '#ecebe2', accent: '#204636', ink: '#192c24' };
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(brand.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.32;
  return {
    bg: `color-mix(in oklab, ${brand} 15%, #fffdf8)`,
    accent: brand,
    ink: '#192c24',
    onAccent: light ? '#192c24' : '#fff',
  };
}
