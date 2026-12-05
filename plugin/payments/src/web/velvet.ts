import { GREAT_VIBES_WOFF } from './font.js';

export const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Figtree:ital,wght@0,400;0,500;0,600;0,700;1,600&display=swap';

const LIGHT = `
  --bg-top: #FFB3D1;
  --bg-mid: #FFDDEB;
  --bg-bottom: #EFE2FF;
  --bg-glow: rgba(255, 95, 162, 0.30);
  --surface: rgba(255, 255, 255, 0.78);
  --surface-fallback: #FFF6FA;
  --surface-solid: #FFFFFF;
  --surface-muted: rgba(255, 255, 255, 0.62);
  --surface-muted-solid: #FFF0F6;
  --chip: #FFD0E4;
  --on-surface: #2B0F20;
  --on-surface-variant: #7E5C70;
  --outline: #F3D3E3;
  --primary: #D6277F;
  --on-primary: #FFFFFF;
  --accent: #FF4D9D;
  --accent-soft: #FFD9EA;
  --secondary: #B79CFF;
  --danger: #F43F5E;
  --success: #17B26A;
  --warning: #F59E0B;
  --info: #6C8CFF;
  --violet: #A855F7;
  --nav-bg: #3A0F2E;
  --nav-item: #55203F;
  --nav-icon: #FFE9F3;
  --nav-active-bg: #FFFFFF;
  --nav-active-icon: #D6277F;
  --badge-bg: #3A0F2E;
  --badge-fg: #FFFFFF;
  --shadow-soft: 0 14px 36px rgba(255, 77, 157, 0.22);
  --scrim: rgba(255, 179, 209, 0.45);
  --grad: linear-gradient(135deg, #FF4D9D, #D6277F);
  --brand-logo: #D6277F;
  --wm: linear-gradient(90deg, #D6277F, #8E1559);
`;

const DARK = `
  --bg-top: #2B0E24;
  --bg-mid: #1B0D26;
  --bg-bottom: #140B2A;
  --bg-glow: rgba(255, 95, 162, 0.22);
  --surface: rgba(46, 24, 48, 0.85);
  --surface-fallback: #2E1830;
  --surface-solid: #3A2040;
  --surface-muted: #3A2040;
  --surface-muted-solid: #3A2040;
  --chip: #5A2646;
  --on-surface: #FFF1F7;
  --on-surface-variant: #C9A9BB;
  --outline: #4A2C48;
  --primary: #FF7DB8;
  --on-primary: #2B0A20;
  --accent: #FF7DB8;
  --accent-soft: #5A2646;
  --secondary: #C4B0FF;
  --danger: #FF6B86;
  --success: #34D399;
  --warning: #FBBF24;
  --info: #8FA8FF;
  --violet: #C084FC;
  --nav-bg: #FFE9F3;
  --nav-item: #F3CFE0;
  --nav-icon: #3A0F2E;
  --nav-active-bg: #FF7DB8;
  --nav-active-icon: #2B0A20;
  --badge-bg: #FFE9F3;
  --badge-fg: #3A0F2E;
  --shadow-soft: 0 14px 36px rgba(0, 0, 0, 0.5);
  --scrim: rgba(20, 11, 42, 0.62);
  --grad: linear-gradient(135deg, #FF8DC2, #FF5FA2);
  --wm:linear-gradient(90deg,#FF7DB8,#FFC2DD);
`;

export function tokens(scope: string): string {
  return `${scope} {${LIGHT}}
@media (prefers-color-scheme: dark) { ${scope} {${DARK}} }
${scope}[data-theme="light"] {${LIGHT}}
${scope}[data-theme="dark"] {${DARK}}`;
}

export const COMPONENT_CSS = `
.hz, .hz * { box-sizing: border-box; }
.hz { font-family: 'Figtree', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: var(--on-surface); font-size: 15px; line-height: 22px; -webkit-font-smoothing: antialiased; }
.hz .num { font-variant-numeric: tabular-nums; }
.hz .wordmark { font-family: 'Great Vibes', 'Snell Roundhand', 'Apple Chancery', cursive; font-weight: 400; font-size: 34px; line-height: 40px; background: var(--wm); -webkit-background-clip: text; background-clip: text; color: transparent; -webkit-text-fill-color: transparent; padding: 0 4px 4px 0; white-space: nowrap; }
.hz .wordmark b { font-weight: 400; font-size: 38px; }
.hz .brandline { display: flex; flex-direction: column; align-items: center; line-height: 1; }
.hz .sparkles { color: var(--accent); letter-spacing: 8px; font-size: 12px; text-align: center; }
.hz .display, .hz .h1, .hz .h2 { font-family: 'Fraunces', Georgia, 'Times New Roman', serif; }
.hz .display { font-size: 40px; line-height: 44px; font-weight: 600; letter-spacing: -0.5px; }
.hz .display em { font-style: italic; color: var(--accent); }
.hz .h1 { font-size: 28px; line-height: 34px; font-weight: 600; }
.hz .h2 { font-size: 22px; line-height: 28px; font-weight: 600; }
.hz .title { font-size: 18px; line-height: 24px; font-weight: 600; }
.hz .label { font-size: 13px; line-height: 18px; font-weight: 500; }
.hz .caption { font-size: 12px; line-height: 16px; color: var(--on-surface-variant); }
.hz .muted { color: var(--on-surface-variant); }
.hz .glass { border-color: color-mix(in srgb, #fff 70%, var(--outline)); background: var(--surface); -webkit-backdrop-filter: blur(24px); backdrop-filter: blur(24px); border-radius: 28px; box-shadow: var(--shadow-soft); padding: 20px; border: 1px solid var(--outline); }
.hz .glass.xl { border-radius: 32px; }
.hz .row { display: flex; align-items: center; gap: 8px; }
.hz .col { display: flex; flex-direction: column; gap: 8px; }
.hz .grow { flex: 1 1 auto; min-width: 0; }
.hz .spread { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.hz .icon-btn { width: 52px; height: 52px; border-radius: 50%; border: none; background: var(--surface-muted); color: var(--on-surface); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; flex: none; transition: transform .15s ease; }
.hz .icon-btn:hover { transform: scale(1.04); }
.hz .icon-btn.ink { background: var(--grad); color: var(--on-primary); }
.hz .icon-btn svg { width: 22px; height: 22px; }
.hz .pill-btn { height: 60px; border-radius: 999px; border: none; padding: 0 6px 0 24px; display: inline-flex; align-items: center; justify-content: space-between; gap: 12px; font: inherit; font-weight: 600; font-size: 15px; cursor: pointer; width: 100%; transition: transform .15s ease, opacity .15s ease; }
.hz .pill-btn:active { transform: scale(0.985); }
.hz .pill-btn[disabled] { opacity: .55; cursor: progress; }
.hz .pill-btn.primary { background: var(--grad); color: var(--on-primary); box-shadow: 0 8px 20px color-mix(in srgb, var(--accent) 35%, transparent), inset 0 1px 1px rgba(255,255,255,.45); }
.hz .pill-btn.secondary { background: var(--surface-solid); color: var(--on-surface); border: 1px solid var(--outline); }
.hz .pill-btn.danger { background: var(--surface-solid); color: var(--danger); border: 1px solid var(--outline); }
.hz .pill-btn .chip-circle { width: 48px; height: 48px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; flex: none; }
.hz .pill-btn.primary .chip-circle { background: rgba(255,255,255,.9); color: #D6277F; }
.hz .pill-btn.secondary .chip-circle, .hz .pill-btn.danger .chip-circle { background: var(--surface-muted-solid); color: inherit; }
.hz .pill-btn .chip-circle svg { width: 20px; height: 20px; }
.hz .pill-btn.small { height: 44px; padding: 0 18px; width: auto; font-size: 13px; }
.hz .input, .hz select.input { height: 60px; border-radius: 28px; border: 1px solid var(--outline); background: var(--surface-solid); color: var(--on-surface); padding: 0 22px; font: inherit; width: 100%; outline: none; }
.hz .input:focus { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
.hz .input.small { height: 44px; padding: 0 16px; font-size: 13px; }
.hz textarea.input { height: auto; min-height: 140px; padding: 16px 20px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; line-height: 18px; border-radius: 24px; }
.hz .seg { display: flex; background: var(--surface-muted); border-radius: 999px; padding: 4px; gap: 4px; }
.hz .seg button { flex: 1; height: 44px; border: none; border-radius: 999px; background: transparent; color: var(--on-surface-variant); font: inherit; font-weight: 500; cursor: pointer; white-space: nowrap; padding: 0 14px; }
.hz .seg button.on { background: var(--surface-solid); color: var(--on-surface); font-weight: 600; box-shadow: 0 2px 8px rgba(0,0,0,.06); }
.hz .chip { background-image: linear-gradient(180deg, rgba(255,255,255,.55), transparent); box-shadow: inset 0 1px 1px rgba(255,255,255,.7); display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 12px; border-radius: 999px; background: var(--chip); color: var(--on-surface); font-size: 12px; font-weight: 500; white-space: nowrap; }
.hz .chip.ink { background: var(--grad); color: var(--on-primary); }
.hz .chip.ok, .hz .chip.bad, .hz .chip.warn, .hz .chip.info { background-image: none; box-shadow: none; }
.hz .chip.ok { background: color-mix(in srgb, var(--success) 18%, transparent); color: var(--success); }
.hz .chip.bad { background: color-mix(in srgb, var(--danger) 16%, transparent); color: var(--danger); }
.hz .chip.warn { background: color-mix(in srgb, var(--warning) 20%, transparent); color: var(--warning); }
.hz .chip.info { background: color-mix(in srgb, var(--info) 16%, transparent); color: var(--info); }
.hz .badge { min-width: 20px; height: 20px; border-radius: 999px; padding: 0 6px; background: var(--badge-bg); color: var(--badge-fg); font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; }
.hz .live { background: var(--danger); color: #fff; border-radius: 999px; height: 24px; padding: 0 10px; font-size: 12px; font-weight: 600; display: inline-flex; align-items: center; gap: 6px; }
.hz .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--success); display: inline-block; }
.hz .avatar { box-shadow: 0 0 0 2px #fff, 0 0 0 4px #F2C46D; width: 56px; height: 56px; border-radius: 50%; background: linear-gradient(135deg, var(--accent), var(--secondary)); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-weight: 600; font-size: 22px; flex: none; }
.hz .divider { height: 1px; background: var(--outline); margin: 4px 0; }
.hz .spinner { width: 20px; height: 20px; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; animation: hzspin .8s linear infinite; display: inline-block; }
@keyframes hzspin { to { transform: rotate(360deg); } }
@keyframes hzin { from { opacity: 0; transform: translateY(16px) scale(.98); } to { opacity: 1; transform: none; } }
`;

export const PAGE_CSS = `
@font-face { font-family: 'Great Vibes'; src: url(data:font/woff;base64,${GREAT_VIBES_WOFF}) format('woff'); font-weight: 400; font-style: normal; font-display: swap; }
html, body { margin: 0; min-height: 100%; }
body { background: var(--bg-mid); background-image: radial-gradient(circle at 0% 0%, var(--bg-glow), transparent 45%), radial-gradient(circle at 100% 100%, color-mix(in srgb, var(--secondary) 28%, transparent), transparent 50%), linear-gradient(180deg, var(--bg-top) 0%, var(--bg-mid) 45%, var(--bg-bottom) 100%); background-attachment: fixed; }
`;

export const MODAL_CSS = `
:host { all: initial; }
.scrim { position: fixed; inset: 0; background: var(--scrim); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); display: flex; align-items: center; justify-content: center; padding: 16px; overflow-y: auto; }
.scrim.embedded { position: relative; inset: auto; background: transparent; -webkit-backdrop-filter: none; backdrop-filter: none; min-height: 100vh; }
.sheet { width: 100%; max-width: 440px; animation: hzin .25s ease-out; background-image: radial-gradient(80% 60% at 0% 0%, var(--bg-glow), transparent 70%), linear-gradient(180deg, color-mix(in srgb, var(--bg-top) 30%, var(--surface-solid)) 0%, var(--surface-solid) 60%); }
.amount { margin: 12px 0 4px; }
.panel { display: none; }
.panel.on { display: flex; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.banks { display: flex; flex-wrap: wrap; gap: 8px; }
.banks button { height: 40px; border-radius: 999px; border: 1px solid var(--outline); background: var(--surface-solid); color: var(--on-surface); padding: 0 16px; font: inherit; font-size: 13px; cursor: pointer; }
.banks button.on { background: var(--grad); color: var(--on-primary); border-color: var(--primary); }
.status { display: none; align-items: center; gap: 12px; padding: 16px 18px; border-radius: 24px; background: var(--surface-solid); border: 1px solid var(--outline); }
.status.on { display: flex; }
.status.ok { color: var(--success); }
.status.bad { color: var(--danger); }
.status .msg { color: var(--on-surface); }
.result-icon { width: 40px; height: 40px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; flex: none; color: #fff; }
.result-icon.ok { background: var(--success); }
.result-icon.bad { background: var(--danger); }
.fail-row select { flex: 1; }
.test { display: inline-flex; align-items: center; gap: 6px; }
.foot { text-align: center; margin-top: 4px; }
@media (max-width: 420px) { .grid2 { grid-template-columns: 1fr; } .hz .display { font-size: 34px; line-height: 40px; } }
`;
