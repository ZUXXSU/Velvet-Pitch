import { esc, fmtNum, hidden, layout } from './velvet.ts';

export interface PersonaOption {
  id: string;
  name: string;
  subtitle: string;
  avatar: string;
  tag: string;
  disabled?: boolean;
}

export interface ScopeOption {
  scope: string;
  title: string;
  description: string;
  required: boolean;
}

export interface ScenarioOption {
  id: string;
  title: string;
}

export const IG_SCOPE_INFO: Record<string, { title: string; description: string }> = {
  instagram_business_basic: { title: 'Profile and media', description: 'Read your profile info, followers count and published media.' },
  instagram_business_manage_insights: { title: 'Insights', description: 'Read reach, views and audience insights for your account and media.' },
  instagram_business_manage_comments: { title: 'Comments', description: 'Read and manage comments on your media.' },
  instagram_business_content_publish: { title: 'Content publishing', description: 'Publish media to your account.' },
  instagram_business_manage_messages: { title: 'Messages', description: 'Read and send direct messages.' },
};

export const GOOGLE_SCOPE_INFO: Record<string, { title: string; description: string; required?: boolean }> = {
  openid: { title: 'Sign you in', description: 'Associate you with your personal info on Google.', required: true },
  email: { title: 'Email address', description: 'See your primary Google Account email address.', required: true },
  profile: { title: 'Basic profile', description: 'See your personal info, including any personal info you have made publicly available.', required: true },
  'https://www.googleapis.com/auth/userinfo.email': { title: 'Email address', description: 'See your primary Google Account email address.', required: true },
  'https://www.googleapis.com/auth/userinfo.profile': { title: 'Basic profile', description: 'See your personal info.', required: true },
  'https://www.googleapis.com/auth/youtube.readonly': { title: 'View your YouTube account', description: 'View your YouTube channel, videos and playlists.' },
  'https://www.googleapis.com/auth/youtube': { title: 'Manage your YouTube account', description: 'View and manage your YouTube account.' },
  'https://www.googleapis.com/auth/yt-analytics.readonly': { title: 'YouTube Analytics reports', description: 'View YouTube Analytics reports for your YouTube content.' },
  'https://www.googleapis.com/auth/yt-analytics-monetary.readonly': { title: 'YouTube monetary reports', description: 'View monetary and non-monetary YouTube Analytics reports.' },
};

interface ConsentInput {
  platform: 'instagram' | 'google';
  action: string;
  clientId: string;
  redirectHost: string;
  hiddenFields: Record<string, string | undefined | null>;
  personas: PersonaOption[];
  scopes: ScopeOption[];
  scenarios: ScenarioOption[];
  loginHint?: string | null;
}

function personaList(personas: PersonaOption[], loginHint?: string | null): string {
  const hintIdx = loginHint ? personas.findIndex((p) => p.subtitle.includes(loginHint) || p.id === loginHint) : -1;
  const firstEnabled = personas.findIndex((p) => !p.disabled);
  const checkedIdx = hintIdx >= 0 ? hintIdx : firstEnabled;
  return personas
    .map(
      (p, i) => `<label class="persona">
  <img src="${esc(p.avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer">
  <div class="meta"><div class="title">${esc(p.name)}</div><div class="caption">${esc(p.subtitle)}</div><div class="caption">${esc(p.tag)}</div></div>
  <input type="radio" name="persona" value="${esc(p.id)}"${i === checkedIdx ? ' checked' : ''}${p.disabled ? ' disabled' : ''}>
</label>`,
    )
    .join('\n');
}

function scopeList(scopes: ScopeOption[]): string {
  return scopes
    .map(
      (s) => `<label class="scope">
  <input type="checkbox" name="granted" value="${esc(s.scope)}" checked${s.required ? ' disabled' : ''}>
  <div><div class="label">${esc(s.title)}${s.required ? ' <span class="caption">(required)</span>' : ''}</div><div class="caption">${esc(s.description)}</div><div class="caption mono">${esc(s.scope)}</div></div>
</label>${s.required ? `<input type="hidden" name="granted" value="${esc(s.scope)}">` : ''}`,
    )
    .join('\n');
}

function scenarioSelect(scenarios: ScenarioOption[]): string {
  return `<div class="field"><label class="label" for="scenario">Attach failure scenario to this persona (emulator only)</label>
<select class="input" id="scenario" name="scenario"><option value="">None — behave normally</option>${scenarios
    .map((s) => `<option value="${esc(s.id)}">${esc(s.title)} (${esc(s.id)})</option>`)
    .join('')}</select></div>`;
}

export function renderConsent(input: ConsentInput): string {
  const isIg = input.platform === 'instagram';
  const heading = isIg
    ? `<p class="display">Allow <em>${esc(input.clientId)}</em> to access your Instagram?</p>`
    : `<p class="display">Sign in to <em>${esc(input.clientId)}</em> with Google</p>`;
  const body = `
<div class="header"><div class="brand"><span class="brand-mark">${isIg ? 'IG' : 'G'}</span>${isIg ? 'Instagram' : 'Google Account'}</div><span class="badge-emu">Local emulator</span></div>
<section class="card xl">
${heading}
<p class="muted">You will be redirected to <span class="mono">${esc(input.redirectHost)}</span> after you decide.</p>
<form method="post" action="${esc(input.action)}">
${hidden(input.hiddenFields)}
<p class="title">Choose ${isIg ? 'a professional account' : 'an account'}</p>
<div class="persona-list">${personaList(input.personas, input.loginHint)}</div>
<p class="title">${isIg ? 'This app will be able to' : `${esc(input.clientId)} wants access to`}</p>
<div class="scope-list">${scopeList(input.scopes)}</div>
${scenarioSelect(input.scenarios)}
<div class="btn-row">
<button class="pill-btn" type="submit" name="decision" value="allow">${isIg ? 'Allow' : 'Continue'}<span class="chip-circle">→</span></button>
<button class="pill-btn secondary" type="submit" name="decision" value="deny">${isIg ? 'Cancel' : 'Cancel'}<span class="chip-circle">✕</span></button>
</div>
</form>
</section>
<p class="caption">Served by @velvet-plugin/social. Unchecking a scope simulates granular consent. Personas come from the shared seed.</p>`;
  return layout(isIg ? 'Instagram · Authorize' : 'Sign in – Google Accounts', body);
}

export function renderErrorPage(platform: 'instagram' | 'google', title: string, message: string, detail?: string): string {
  const body = `
<div class="header"><div class="brand"><span class="brand-mark">${platform === 'instagram' ? 'IG' : 'G'}</span>${platform === 'instagram' ? 'Instagram' : 'Google Account'}</div><span class="badge-emu">Local emulator</span></div>
<section class="card xl">
<p class="h1">${esc(title)}</p>
<div class="error-box">${esc(message)}</div>
${detail ? `<p class="caption mono">${esc(detail)}</p>` : ''}
</section>`;
  return layout(title, body);
}

export function personaTag(followers: number, accountType: string, extra = ''): string {
  return `${fmtNum(followers)} followers · ${accountType.replace('_', ' ').toLowerCase()}${extra ? ` · ${extra}` : ''}`;
}
