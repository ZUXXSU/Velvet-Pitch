export type ThemeMode = 'light' | 'dark';

export interface VelvetPalette {
  bgGradient: { top: string; mid: string; bottom: string; midStop: number };
  bgGlow: { color: string; opacity: number };
  surface: { color: string; opacity: number; solidFallback: string };
  surfaceSolid: string;
  surfaceMuted: { color: string; opacity: number; solidFallback: string };
  chip: string;
  onSurface: string;
  onSurfaceVariant: string;
  outline: string;
  primary: string;
  primaryGradient: readonly [string, string];
  onPrimary: string;
  ink: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  secondary: string;
  gold: string;
  live: string;
  danger: string;
  success: string;
  warning: string;
  info: string;
  barter: string;
  navBg: string;
  navItem: string;
  navIcon: string;
  navActiveBg: string;
  navActiveIcon: string;
  badge: { bg: string; text: string };
  shadowSoft: string;
  chart: readonly [string, string, string, string, string];
}

export const velvet: Record<ThemeMode, VelvetPalette> = {
  light: {
    bgGradient: { top: '#FFB3D1', mid: '#FFDDEB', bottom: '#EFE2FF', midStop: 0.45 },
    bgGlow: { color: '#FF5FA2', opacity: 0.3 },
    surface: { color: '#FFFFFF', opacity: 0.78, solidFallback: '#FFF8FB' },
    surfaceSolid: '#FFFFFF',
    surfaceMuted: { color: '#FFFFFF', opacity: 0.62, solidFallback: '#FFF0F6' },
    chip: '#FFD0E4',
    onSurface: '#2B0F20',
    onSurfaceVariant: '#7E5C70',
    outline: '#F3D3E3',
    primary: '#D6277F',
    primaryGradient: ['#FF4D9D', '#D6277F'],
    onPrimary: '#FFFFFF',
    ink: '#3A0F2E',
    accent: '#FF4D9D',
    accentSoft: '#FFD9EA',
    accentText: '#B81D69',
    secondary: '#B79CFF',
    gold: '#F2C46D',
    live: '#F43F5E',
    danger: '#F43F5E',
    success: '#17B26A',
    warning: '#F59E0B',
    info: '#6C8CFF',
    barter: '#A855F7',
    navBg: '#3A0F2E',
    navItem: '#55203F',
    navIcon: '#FFE9F3',
    navActiveBg: '#FFFFFF',
    navActiveIcon: '#D6277F',
    badge: { bg: '#3A0F2E', text: '#FFE9F3' },
    shadowSoft: '0 14px 36px rgba(255,77,157,.22)',
    chart: ['#FF4D9D', '#B79CFF', '#F2C46D', '#17B26A', '#6C8CFF'],
  },
  dark: {
    bgGradient: { top: '#2B0E24', mid: '#1B0D26', bottom: '#140B2A', midStop: 0.45 },
    bgGlow: { color: '#FF5FA2', opacity: 0.22 },
    surface: { color: '#2E1830', opacity: 0.85, solidFallback: '#2E1830' },
    surfaceSolid: '#3A2040',
    surfaceMuted: { color: '#3A2040', opacity: 1, solidFallback: '#3A2040' },
    chip: '#5A2646',
    onSurface: '#FFF1F7',
    onSurfaceVariant: '#C9A9BB',
    outline: '#4A2C48',
    primary: '#FF7DB8',
    primaryGradient: ['#FF8DC2', '#FF5FA2'],
    onPrimary: '#2B0A20',
    ink: '#FFE9F3',
    accent: '#FF7DB8',
    accentSoft: '#5A2646',
    accentText: '#FF7DB8',
    secondary: '#C4B0FF',
    gold: '#F7D488',
    live: '#FF6B86',
    danger: '#FF6B86',
    success: '#34D399',
    warning: '#FBBF24',
    info: '#8FA8FF',
    barter: '#C084FC',
    navBg: '#FFE9F3',
    navItem: '#F3CFE0',
    navIcon: '#3A0F2E',
    navActiveBg: '#FF7DB8',
    navActiveIcon: '#2B0A20',
    badge: { bg: '#FFE9F3', text: '#3A0F2E' },
    shadowSoft: '0 14px 36px rgba(0,0,0,.5)',
    chart: ['#FF7DB8', '#C4B0FF', '#F7D488', '#34D399', '#8FA8FF'],
  },
};

export const radii = {
  cardXl: 32,
  card: 28,
  media: 24,
  input: 28,
  pill: 999,
  iconBtn: '50%',
} as const;

export const sizes = {
  iconButton: 52,
  icon: 22,
  ctaHeight: 60,
  ctaChip: 48,
  inputHeight: 60,
  navHeight: 76,
  navItem: 56,
  countBadge: 20,
  avatar: 56,
  gap: 8,
  cardPadding: 20,
  screenPadding: 20,
  navBottomOffset: 16,
} as const;

export const glass = {
  blur: 24,
  blurSm: 20,
  blurLg: 28,
  saturate: 1.8,
  light: {
    fill: { r: 255, g: 255, b: 255, a: 0.28 },
    fillStrong: { r: 255, g: 255, b: 255, a: 0.62 },
    rose: { r: 184, g: 29, b: 105, a: 0.88 },
    ink: { r: 58, g: 15, b: 46, a: 0.78 },
    fallback: { r: 255, g: 255, b: 255, a: 0.86 },
    onRose: '#FFFFFF',
    onClear: '#2B0F20',
    sheenTop: 0.45,
    roseSheenTop: 0.3,
  },
  dark: {
    fill: { r: 255, g: 255, b: 255, a: 0.1 },
    fillStrong: { r: 255, g: 255, b: 255, a: 0.16 },
    rose: { r: 255, g: 125, b: 184, a: 0.45 },
    ink: { r: 255, g: 233, b: 243, a: 0.14 },
    fallback: { r: 58, g: 32, b: 64, a: 0.92 },
    onRose: '#FFFFFF',
    onClear: '#FFF1F7',
    sheenTop: 0.16,
    roseSheenTop: 0.22,
  },
} as const;

export const motion = {
  duration: { tap: 110, hover: 160, enterSm: 220, enterLg: 320, page: 360, spring: 420, shimmer: 1400, countUp: 900 },
  staggerStep: 40,
  staggerMax: 8,
  pressScale: 0.96,
  pressSink: 1,
  hoverLift: -2,
  tiltMax: 3,
  tiltPerspective: 600,
  pageOffset: 12,
  riseOffset: 8,
  spring: { stiffness: 520, damping: 30, mass: 1 },
  easing: {
    release: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    enter: 'cubic-bezier(0.16, 1, 0.3, 1)',
    exit: 'cubic-bezier(0.4, 0, 1, 1)',
    spring:
      'linear(0, 0.0665, 0.22, 0.4061, 0.5888, 0.7472, 0.8718, 0.9612, 1.0188, 1.0506, 1.0632, 1.0629, 1.0551, 1.0437, 1.0316, 1.0206, 1.0116, 1.0048, 1.0002, 0.9975, 0.9962, 0.9959, 0.9962, 0.9968, 1)',
  },
} as const;

export function springCurve(stiffness: number, damping: number, durationMs: number, samples = 24): number[] {
  const w = Math.sqrt(stiffness);
  const z = damping / (2 * w);
  const wd = w * Math.sqrt(Math.max(1 - z * z, 1e-6));
  const out: number[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = (durationMs / 1000) * (i / samples);
    const x = 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
    out.push(i === samples ? 1 : Math.round(x * 10000) / 10000);
  }
  return out;
}

export function compositeOver(fg: { r: number; g: number; b: number; a: number }, bgHex: string): string {
  const h = bgHex.replace('#', '');
  const ch = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const f = [fg.r, fg.g, fg.b];
  return `#${ch.map((c, i) => Math.round((f[i] as number) * fg.a + c * (1 - fg.a)).toString(16).padStart(2, '0')).join('')}`;
}

export const typography = {
  fontFamily: 'Figtree',
  headingFamily: 'Fraunces',
  brandFamily: 'Great Vibes',
  display: { size: 40, lineHeight: 44, weight: 600 },
  h1: { size: 28, lineHeight: 34, weight: 600 },
  h2: { size: 22, lineHeight: 28, weight: 600 },
  title: { size: 18, lineHeight: 24, weight: 600 },
  body: { size: 15, lineHeight: 22, weight: 400 },
  bodyStrong: { size: 15, lineHeight: 22, weight: 500 },
  label: { size: 13, lineHeight: 18, weight: 500 },
  caption: { size: 12, lineHeight: 16, weight: 400 },
} as const;

export const cssVar = {
  surface: 'var(--surface)',
  surfaceSolid: 'var(--surface-solid)',
  surfaceMuted: 'var(--surface-muted)',
  onSurface: 'var(--on-surface)',
  onSurfaceVariant: 'var(--on-surface-variant)',
  outline: 'var(--outline)',
  primary: 'var(--primary)',
  accent: 'var(--accent)',
  secondary: 'var(--secondary)',
  live: 'var(--live)',
  success: 'var(--success)',
  warning: 'var(--warning)',
  info: 'var(--info)',
  barter: 'var(--barter)',
  chart: ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)'],
} as const;

export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function canvasBackground(mode: ThemeMode): string {
  const p = velvet[mode];
  const glow = withAlpha(p.bgGlow.color, p.bgGlow.opacity);
  return `radial-gradient(60% 50% at 0% 0%, ${glow} 0%, transparent 70%), linear-gradient(180deg, ${p.bgGradient.top} 0%, ${p.bgGradient.mid} ${p.bgGradient.midStop * 100}%, ${p.bgGradient.bottom} 100%)`;
}

export const themeIds = ['velvet'] as const;
export type ThemeId = (typeof themeIds)[number];
export const defaultThemeId: ThemeId = 'velvet';
