import { readFileSync } from 'node:fs'

const C = JSON.parse(readFileSync(new URL('../../../branding/logo_colors.json', import.meta.url), 'utf8'))

export const logoColors = C
export const logo = { magenta: C.background, white: C.glyph, star: C.star }

export const wordmarkGradients = {
  light: C.wordmark.light,
  dark: C.wordmark.dark
}

export const palettes = {
  light: {
    mode: 'light',
    bg: ['#FFB3D1', '#FFDDEB', '#EFE2FF'],
    bgStops: [0, 0.45, 1],
    glow: 'rgba(255,95,162,0.30)',
    surface: 'rgba(255,255,255,0.78)',
    surfaceSolid: '#FFFFFF',
    surfaceMuted: 'rgba(255,255,255,0.62)',
    chip: '#FFD0E4',
    ink: '#3A0F2E',
    onSurface: '#2B0F20',
    onSurfaceVariant: '#7E5C70',
    outline: '#F3D3E3',
    primary: '#D6277F',
    primaryGradient: ['#FF4D9D', '#D6277F'],
    onPrimary: '#FFFFFF',
    accent: '#FF4D9D',
    accentSoft: '#FFD9EA',
    lavender: '#B79CFF',
    gold: '#F2C46D',
    success: '#17B26A',
    warning: '#F59E0B',
    danger: '#F43F5E',
    info: '#6C8CFF',
    barter: '#A855F7',
    navBg: '#3A0F2E',
    shadow: 'rgba(255,77,157,0.22)',
    shadowCss: '0 14px 36px rgba(255,77,157,0.22)',
    wordmark: wordmarkGradients.light
  },
  dark: {
    mode: 'dark',
    bg: ['#2B0E24', '#1B0D26', '#140B2A'],
    bgStops: [0, 0.45, 1],
    glow: 'rgba(255,95,162,0.22)',
    surface: 'rgba(46,24,48,0.85)',
    surfaceSolid: '#3A2040',
    surfaceMuted: '#3A2040',
    chip: '#5A2646',
    ink: '#FFE9F3',
    onSurface: '#FFF1F7',
    onSurfaceVariant: '#C9A9BB',
    outline: '#4A2C48',
    primary: '#FF7DB8',
    primaryGradient: ['#FF8DC2', '#FF5FA2'],
    onPrimary: '#2B0A20',
    accent: '#FF7DB8',
    accentSoft: '#5A2646',
    lavender: '#C4B0FF',
    gold: '#F7D488',
    success: '#34D399',
    warning: '#FBBF24',
    danger: '#FF6B86',
    info: '#8FA8FF',
    barter: '#C084FC',
    navBg: '#FFE9F3',
    shadow: 'rgba(0,0,0,0.5)',
    shadowCss: '0 14px 36px rgba(0,0,0,0.5)',
    wordmark: wordmarkGradients.dark
  }
}

export const brand = {
  pink: '#FF4D9D',
  berry: '#D6277F',
  plum: '#3A0F2E',
  pearl: '#FFF8FB',
  blush: '#FFDDEB',
  lavender: '#B79CFF',
  gold: '#F2C46D',
  magenta: C.background
}

export const ornamentColors = ['#FF4D9D', '#FF8DC2', '#FFB3D1', '#B79CFF', '#F2C46D', '#FFFFFF', C.background]

export function theme(name) {
  return palettes[name] || palettes.light
}

export function bgGradientCss(p, angle = 180) {
  const s = p.bg.map((c, i) => `${c} ${Math.round(p.bgStops[i] * 100)}%`).join(',')
  return `linear-gradient(${angle}deg,${s})`
}
