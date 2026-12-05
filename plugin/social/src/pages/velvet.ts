import { GREAT_VIBES_WOFF } from './font.ts';

export const VELVET_CSS = `
:root{
  --bg-top:#FFB3D1;--bg-mid:#FFDDEB;--bg-bottom:#EFE2FF;--bg-glow:rgba(255,95,162,.30);
  --surface:rgba(255,255,255,.78);--surface-solid:#FFFFFF;--surface-muted:rgba(255,255,255,.62);--surface-muted-solid:#FFF0F6;
  --chip:#FFD0E4;--on-surface:#2B0F20;--on-surface-variant:#7E5C70;--outline:#F3D3E3;
  --primary:#D6277F;--on-primary:#FFFFFF;--accent:#FF4D9D;--accent-soft:#FFD9EA;--secondary:#B79CFF;
  --danger:#F43F5E;--success:#17B26A;--warning:#F59E0B;--info:#6C8CFF;--barter:#A855F7;
  --nav-bg:#3A0F2E;--nav-item:#55203F;--nav-icon:#FFE9F3;--nav-active-bg:#FFFFFF;--nav-active-icon:#D6277F;
  --badge-bg:#3A0F2E;--badge-fg:#FFFFFF;--shadow-soft:0 14px 36px rgba(255,77,157,.22);
  --grad:linear-gradient(135deg,#FF4D9D,#D6277F);--brand-logo:#D6277F;--wm:linear-gradient(90deg,#D6277F,#8E1559);
  --r-card-xl:32px;--r-card:28px;--r-media:24px;--r-input:28px;--r-pill:999px;--font-brand:'Great Vibes','Snell Roundhand','Apple Chancery',cursive;
  color-scheme:light;
}
@media (prefers-color-scheme: dark){
  :root:not([data-theme="light"]){
    --bg-top:#2B0E24;--bg-mid:#1B0D26;--bg-bottom:#140B2A;--bg-glow:rgba(255,95,162,.22);
  --surface:rgba(46,24,48,.85);--surface-solid:#3A2040;--surface-muted:#3A2040;--surface-muted-solid:#3A2040;
  --chip:#5A2646;--on-surface:#FFF1F7;--on-surface-variant:#C9A9BB;--outline:#4A2C48;
  --primary:#FF7DB8;--on-primary:#2B0A20;--accent:#FF7DB8;--accent-soft:#5A2646;--secondary:#C4B0FF;
  --danger:#FF6B86;--success:#34D399;--warning:#FBBF24;--info:#8FA8FF;--barter:#C084FC;
  --nav-bg:#FFE9F3;--nav-item:#F3CFE0;--nav-icon:#3A0F2E;--nav-active-bg:#FF7DB8;--nav-active-icon:#2B0A20;
  --badge-bg:#FFE9F3;--badge-fg:#3A0F2E;--shadow-soft:0 14px 36px rgba(0,0,0,.5);
  --grad:linear-gradient(135deg,#FF8DC2,#FF5FA2);--wm:linear-gradient(90deg,#FF7DB8,#FFC2DD);
    color-scheme:dark;
  }
}
:root[data-theme="dark"]{
  --bg-top:#2B0E24;--bg-mid:#1B0D26;--bg-bottom:#140B2A;--bg-glow:rgba(255,95,162,.22);
  --surface:rgba(46,24,48,.85);--surface-solid:#3A2040;--surface-muted:#3A2040;--surface-muted-solid:#3A2040;
  --chip:#5A2646;--on-surface:#FFF1F7;--on-surface-variant:#C9A9BB;--outline:#4A2C48;
  --primary:#FF7DB8;--on-primary:#2B0A20;--accent:#FF7DB8;--accent-soft:#5A2646;--secondary:#C4B0FF;
  --danger:#FF6B86;--success:#34D399;--warning:#FBBF24;--info:#8FA8FF;--barter:#C084FC;
  --nav-bg:#FFE9F3;--nav-item:#F3CFE0;--nav-icon:#3A0F2E;--nav-active-bg:#FF7DB8;--nav-active-icon:#2B0A20;
  --badge-bg:#FFE9F3;--badge-fg:#3A0F2E;--shadow-soft:0 14px 36px rgba(0,0,0,.5);
  --grad:linear-gradient(135deg,#FF8DC2,#FF5FA2);--wm:linear-gradient(90deg,#FF7DB8,#FFC2DD);
  color-scheme:dark;
}
@font-face{font-family:'Great Vibes';src:url(data:font/woff;base64,${GREAT_VIBES_WOFF}) format('woff');font-weight:400;font-style:normal;font-display:swap}
@font-face{font-family:'Fraunces';src:local('Fraunces');font-display:swap}
*{box-sizing:border-box}
html,body{margin:0;min-height:100%}
body{
  font-family:'Figtree',system-ui,-apple-system,'Segoe UI',sans-serif;font-size:15px;line-height:22px;color:var(--on-surface);
  background-color:var(--bg-mid);
  background-image:radial-gradient(circle at 0% 0%,var(--bg-glow),transparent 45%),radial-gradient(circle at 100% 100%,color-mix(in srgb,var(--secondary) 28%,transparent),transparent 50%),linear-gradient(180deg,var(--bg-top) 0%,var(--bg-mid) 45%,var(--bg-bottom) 100%);
  background-attachment:fixed;min-height:100vh;font-variant-numeric:tabular-nums;
}
a{color:inherit}
.shell{max-width:560px;margin:0 auto;padding:20px 16px 48px}
.shell.wide{max-width:1240px}
.header{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 20px}
.header h2{margin:0;font-size:22px;line-height:28px;font-weight:600;text-align:center;flex:1}
.brand{display:flex;align-items:center;gap:10px;font-weight:600;font-size:18px}
.brand-mark{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:var(--grad);color:#fff;font-weight:700;box-shadow:0 8px 18px color-mix(in srgb,var(--accent) 45%,transparent),inset 0 2px 3px rgba(255,255,255,.5)}
.display{font-size:34px;line-height:40px;font-weight:600;margin:0 0 8px}
.display em{font-style:italic;color:var(--accent)}
.h1{font-size:28px;line-height:34px;font-weight:600;margin:0 0 8px}
.title{font-size:18px;line-height:24px;font-weight:600;margin:0}
.caption{font-size:12px;line-height:16px;color:var(--on-surface-variant)}
.label{font-size:13px;font-weight:500}
.muted{color:var(--on-surface-variant)}
.card{border:1px solid color-mix(in srgb,#fff 70%,transparent);background:var(--surface);backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);border-radius:var(--r-card);box-shadow:var(--shadow-soft);padding:20px;margin-bottom:16px}
.card.xl{border-radius:var(--r-card-xl)}
.pill-btn{display:inline-flex;align-items:center;justify-content:space-between;gap:12px;height:60px;padding:0 6px 0 24px;border-radius:var(--r-pill);border:0;cursor:pointer;font:inherit;font-weight:600;font-size:15px;background:var(--grad);color:var(--on-primary);box-shadow:0 8px 20px color-mix(in srgb,var(--accent) 35%,transparent),inset 0 1px 1px rgba(255,255,255,.45);min-width:180px;text-decoration:none}
.pill-btn .chip-circle{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.9);color:#D6277F;font-size:20px}
.pill-btn.secondary{background:var(--surface-solid);color:var(--on-surface)}
.pill-btn.secondary .chip-circle{background:var(--surface-muted-solid);color:var(--on-surface)}
.pill-btn.small{height:44px;min-width:0;padding:0 4px 0 16px;font-size:13px}
.pill-btn.small .chip-circle{width:36px;height:36px;font-size:15px}
.pill-btn.danger{background:var(--danger);color:#fff}
.pill-btn.danger .chip-circle{background:#fff;color:var(--danger)}
.btn-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}
.icon-btn{width:52px;height:52px;border-radius:50%;border:0;background:var(--surface-muted);display:grid;place-items:center;cursor:pointer;font-size:20px;color:var(--on-surface);text-decoration:none}
.icon-btn.ink{background:var(--grad);color:var(--on-primary)}
.chip{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:var(--r-pill);background:var(--chip) linear-gradient(180deg,rgba(255,255,255,.55),transparent);box-shadow:inset 0 1px 1px rgba(255,255,255,.7);font-size:13px;font-weight:500}
.chip.ink{background:var(--grad);color:var(--on-primary)}
.chip.live{background:var(--danger);color:#fff}
.chip.ok{background:var(--success);color:#fff}
.chip.warn{background:var(--warning);color:#111}
.chip.info{background:var(--info);color:#fff}
.stat-pill{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:var(--r-pill);background:var(--surface-solid);font-size:13px;font-weight:500}
.persona-list{display:grid;gap:8px;margin:12px 0}
.persona{display:flex;align-items:center;gap:12px;padding:10px 14px 10px 10px;border-radius:var(--r-pill);background:var(--surface-solid);cursor:pointer;border:2px solid transparent}
.persona img{width:48px;height:48px;border-radius:50%;object-fit:cover;flex:none;background:var(--chip)}
.persona input{accent-color:var(--accent);margin-left:auto;width:20px;height:20px}
.persona:has(input:checked){border-color:var(--primary)}
.persona .meta{min-width:0}
.persona .meta div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.scope-list{display:grid;gap:8px;margin:12px 0}
.scope{display:flex;gap:10px;align-items:flex-start;padding:12px 16px;border-radius:20px;background:var(--surface-muted)}
.scope input{accent-color:var(--accent);margin-top:3px;width:18px;height:18px}
.input,select.input{width:100%;height:52px;border-radius:var(--r-input);border:1px solid var(--outline);background:var(--surface-solid);color:var(--on-surface);padding:0 18px;font:inherit}
textarea.input{height:auto;min-height:96px;padding:14px 18px}
.field{display:grid;gap:6px;margin:10px 0}
.notice{padding:12px 16px;border-radius:20px;background:var(--accent-soft);font-size:13px}
.error-box{padding:14px 18px;border-radius:20px;background:var(--danger);color:#fff}
.badge-emu{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:var(--r-pill);background:var(--grad);color:var(--on-primary);font-size:12px;font-weight:600}
.media-img{width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:var(--r-media);display:block;background:var(--chip)}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.spacer{flex:1}
h1,h2,.display{font-family:'Fraunces',Georgia,'Times New Roman',serif}
.wordmark{font-family:var(--font-brand);font-weight:400;font-size:34px;line-height:40px;background:var(--wm);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;padding:0 4px 4px 0;white-space:nowrap}
.wordmark b{font-weight:400;font-size:38px}
.vp-brand{display:flex;flex-direction:column;align-items:center;margin:0 0 8px}
.sparkles{color:var(--accent);letter-spacing:8px;font-size:12px;text-align:center}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;word-break:break-all}
@media (max-width:480px){.display{font-size:28px;line-height:34px}.pill-btn{min-width:0;width:100%}}
`;

export function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 100_000 ? 0 : 1)}K`;
  return String(n);
}

export interface LayoutOpts {
  head?: string;
  wide?: boolean;
}

export function layout(title: string, body: string, opts: LayoutOpts = {}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Figtree:ital,wght@0,400;0,500;0,600;0,700;1,600&display=swap" rel="stylesheet">
${opts.head ?? ''}
<style>${VELVET_CSS}</style>
</head>
<body>
<main class="shell${opts.wide ? ' wide' : ''}">
<div class="vp-brand"><span class="wordmark">Velvet <b>Pitch</b></span><span class="sparkles" aria-hidden="true">&#10022; &#10023; &#10022;</span></div>
${body}
</main>
</body>
</html>`;
}

export function hidden(fields: Record<string, string | undefined | null>): string {
  return Object.entries(fields)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`)
    .join('\n');
}
