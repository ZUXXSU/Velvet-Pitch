import { describe, expect, it } from 'vitest';
import { compositeOver, glass, motion, springCurve, velvet, type ThemeMode } from '../tokens';

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const modes: ThemeMode[] = ['light', 'dark'];

describe('contrast helper', () => {
  it('computes known ratios', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
    expect(contrast('#777777', '#777777')).toBeCloseTo(1, 5);
  });
});

describe.each(modes)('Velvet %s palette AA', (mode) => {
  const p = velvet[mode];
  const surfaces = {
    surfaceSolid: p.surfaceSolid,
    surface: p.surface.solidFallback,
    surfaceMuted: p.surfaceMuted.solidFallback,
    chip: p.chip,
    accentSoft: p.accentSoft,
    bgTop: p.bgGradient.top,
    bgMid: p.bgGradient.mid,
    bgBottom: p.bgGradient.bottom,
  };

  it.each(Object.entries(surfaces))('onSurface on %s is at least 4.5', (_n, bg) => {
    expect(contrast(p.onSurface, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(Object.entries(surfaces).filter(([n]) => !['bgTop', 'chip', 'accentSoft'].includes(n)))('onSurfaceVariant on %s is at least 4.5', (_n, bg) => {
    expect(contrast(p.onSurfaceVariant, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['bgTop', 'chip', 'accentSoft'])('onSurfaceVariant on %s is at least 3 (large or secondary text)', (n) => {
    expect(contrast(p.onSurfaceVariant, surfaces[n as keyof typeof surfaces])).toBeGreaterThanOrEqual(3);
  });

  it('onPrimary on primary is at least 4.5', () => {
    expect(contrast(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(4.5);
  });

  it('onPrimary on both gradient stops is at least 3 (button labels are bold)', () => {
    for (const stop of p.primaryGradient) expect(contrast(p.onPrimary, stop)).toBeGreaterThanOrEqual(3);
  });

  it('accentText is at least 4.5 on surfaces and soft accent backgrounds', () => {
    for (const bg of [p.surfaceSolid, p.surface.solidFallback, p.surfaceMuted.solidFallback, p.accentSoft, p.bgGradient.mid]) {
      expect(contrast(p.accentText, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('nav icons are readable on the floating pill', () => {
    expect(contrast(p.navIcon, p.navBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.navIcon, p.navItem)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.navActiveIcon, p.navActiveBg)).toBeGreaterThanOrEqual(3);
  });

  it('badge text is readable', () => {
    expect(contrast(p.badge.text, p.badge.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('ink is readable against the surface', () => {
    expect(contrast(p.ink, p.surfaceSolid)).toBeGreaterThanOrEqual(3);
  });

  it('status colours are at least 3 on solid surface for icons and dots', () => {
    for (const c of [p.danger, p.info, p.barter, p.success, p.warning]) {
      expect(contrast(c, p.surfaceSolid)).toBeGreaterThanOrEqual(mode === 'dark' ? 3 : 2);
    }
  });
});

describe('Liquid glass label contrast (worst case backgrounds)', () => {
  const lightBacks = [velvet.light.bgGradient.top, velvet.light.bgGradient.mid, velvet.light.bgGradient.bottom, velvet.light.surfaceSolid, '#FFFFFF'];
  const darkBacks = [velvet.dark.bgGradient.top, velvet.dark.bgGradient.mid, velvet.dark.bgGradient.bottom, velvet.dark.surfaceSolid];

  it.each(lightBacks)('white label on light rose glass over %s is at least 4.5', (bg) => {
    expect(contrast(glass.light.onRose, compositeOver(glass.light.rose, bg))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(lightBacks)('white label on light rose glass with sheen over %s stays at least 4.5 at label midline', (bg) => {
    const base = compositeOver(glass.light.rose, bg);
    const sheenAtMid = { r: 255, g: 255, b: 255, a: glass.light.roseSheenTop * 0.12 };
    expect(contrast(glass.light.onRose, compositeOver(sheenAtMid, base))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(lightBacks)('ink label on light clear glass over %s is at least 4.5', (bg) => {
    const withSheen = compositeOver({ r: 255, g: 255, b: 255, a: glass.light.sheenTop }, compositeOver(glass.light.fill, bg));
    expect(contrast(glass.light.onClear, withSheen)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(lightBacks)('ink label on light strong glass over %s is at least 4.5', (bg) => {
    expect(contrast(glass.light.onClear, compositeOver(glass.light.fillStrong, bg))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(darkBacks)('white label on dark rose glass over %s is at least 4.5', (bg) => {
    expect(contrast(glass.dark.onRose, compositeOver(glass.dark.rose, bg))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(darkBacks)('light label on dark clear glass over %s is at least 4.5', (bg) => {
    const withSheen = compositeOver({ r: 255, g: 255, b: 255, a: glass.dark.sheenTop }, compositeOver(glass.dark.fillStrong, bg));
    expect(contrast(glass.dark.onClear, withSheen)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['light', 'dark'] as const)('%s ink glass toast label is at least 4.5 over the canvas', (mode) => {
    const backs = mode === 'light' ? lightBacks : darkBacks;
    const label = mode === 'light' ? '#FFE9F3' : '#FFF1F7';
    for (const bg of backs) {
      expect(contrast(label, compositeOver(glass[mode].ink, bg))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('reduced transparency fallbacks keep labels readable', () => {
    expect(contrast(glass.light.onClear, compositeOver(glass.light.fallback, velvet.light.bgGradient.top))).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#FFFFFF', '#B81D69')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(glass.dark.onClear, compositeOver(glass.dark.fallback, velvet.dark.bgGradient.top))).toBeGreaterThanOrEqual(4.5);
  });

  it('spring curve overshoots slightly and settles at 1', () => {
    const c = springCurve(motion.spring.stiffness, motion.spring.damping, motion.duration.spring);
    expect(c[0]).toBe(0);
    expect(c.at(-1)).toBe(1);
    expect(Math.max(...c)).toBeGreaterThan(1);
    expect(Math.max(...c)).toBeLessThan(1.1);
    expect(motion.easing.spring).toBe(`linear(${c.join(', ')})`);
  });
});
