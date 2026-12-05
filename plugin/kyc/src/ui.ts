import {
  activeScenarioList,
  asRecord,
  asString,
  card,
  clockTime,
  emptyState,
  esc,
  jsonBlock,
  layout,
  pill,
  scenarioForm,
  timeAgo,
  type FastifyInstance,
  type NavItem,
  type PluginContext,
} from '@velvet-plugin/shared';
import { callbackConfig, callbackUrl } from './callbacks.js';
import { completeSession } from './digilocker.js';
import type { KycStore } from './store.js';
import { MAGIC, type Override, type VerdictEngine } from './verdicts.js';

interface Deps {
  ctx: PluginContext;
  store: KycStore;
  verdicts: VerdictEngine;
}

function nav(active: string): NavItem[] {
  return [
    { href: '/', label: 'Checks', active: active === 'checks' },
    { href: '/ui/digilocker', label: 'Digi', active: active === 'digilocker' },
    { href: '/ui/verdicts', label: 'Rules', active: active === 'verdicts' },
    { href: '/ui/scenarios', label: 'Faults', active: active === 'scenarios' },
  ];
}

function outcomeClass(outcome: string): string {
  if (['verified', 'valid', 'active', 'completed', 'LINKED'].includes(outcome)) return 'ok';
  if (['pending', 'slow', 'seeding_unknown_linked'].includes(outcome)) return 'pending';
  return 'failed';
}

function parseOverride(body: Record<string, unknown>): Override | undefined {
  const kind = asString(body.kind) as Override['kind'] | undefined;
  const key = asString(body.key)?.trim();
  const outcome = asString(body.outcome)?.trim();
  if (!kind || !['pan', 'bank', 'gstin'].includes(kind) || !key || !outcome) return undefined;
  return { kind, key, outcome, name: asString(body.name)?.trim() || undefined };
}

export function registerKycUi(app: FastifyInstance, deps: Deps): void {
  const { ctx, store, verdicts } = deps;

  app.get('/', async (_req, reply) => {
    const now = ctx.clock.now();
    const items = store.list(150);
    const rows = items.length
      ? items
          .map(
            (v) => `<details class="card"><summary class="spread"><span class="row">${pill(v.provider, 'ink')}${pill(v.kind, 'chip')}<span class="label">${esc(v.key)}</span>${pill(v.outcome, outcomeClass(v.outcome))}${v.status === 'pending' ? pill('pending', 'pending') : ''}</span><span class="caption">${esc(clockTime(v.createdAt))} · ${esc(timeAgo(v.createdAt, now))}</span></summary>
<div class="grid" style="margin-top:12px"><div><p class="caption">Request</p>${jsonBlock(v.request)}</div><div><p class="caption">Response</p>${jsonBlock(v.response)}</div></div></details>`,
          )
          .join('')
      : emptyState('No KYC checks yet. Submit PAN / bank / GSTIN from the app.');
    const body = `
<div><p class="caption">Velvet Pitch local emulator · Signzy · IDfy</p><div class="display">KYC <em>checks</em></div></div>
${card(`<div class="row">${pill(`callbacks → ${callbackUrl('signzy') ?? 'disabled'}`)}${pill(`signed ${callbackConfig.secret ? 'yes' : 'no'}`)}${pill(`async delay ${callbackConfig.asyncDelayMs}ms`)}${pill(`DigiLocker auto ${callbackConfig.digilockerAuto ?? 'off'}`)}</div>`)}
<div class="stack">${rows}</div>`;
    return reply.type('text/html; charset=utf-8').send(layout({ title: 'KYC', service: ctx.service, body, nav: nav('checks'), live: true }));
  });

  app.get('/ui/digilocker', async (_req, reply) => {
    const now = ctx.clock.now();
    const sessions = store.allSessions();
    const body = card(
      sessions.length
        ? `<div class="stack">${sessions
            .map(
              (s) => `<div class="tile"><div class="avatar">DL</div><div class="main"><div class="title">${esc(s.requestId)}</div><div class="caption">${esc(s.provider)} · ${esc(s.verificationId ?? '')} · ${esc(timeAgo(s.createdAt, now))}${s.aadhaarLast4 ? ` · Aadhaar XXXX${esc(s.aadhaarLast4)}` : ''}</div></div>
<div class="row">${pill(s.status, outcomeClass(s.status))}${s.status === 'pending' ? `<a class="btn sm secondary" href="/digilocker/consent/${encodeURIComponent(s.requestId)}">Open consent</a><form method="post" action="/ui/digilocker/${encodeURIComponent(s.requestId)}"><button class="btn sm" name="decision" value="approve">Approve</button></form><form method="post" action="/ui/digilocker/${encodeURIComponent(s.requestId)}"><button class="btn sm danger" name="decision" value="deny">Deny</button></form>` : ''}</div></div>`,
            )
            .join('')}</div>`
        : emptyState('No DigiLocker sessions.'),
      'xl',
    );
    return reply.type('text/html; charset=utf-8').send(layout({ title: 'DigiLocker', service: ctx.service, body, nav: nav('digilocker'), live: true, back: '/' }));
  });

  app.post('/ui/digilocker/:id', async (req, reply) => {
    const s = store.session(String(asRecord(req.params).id));
    if (s) completeSession(ctx, store, s, asString(asRecord(req.body).decision) === 'deny' ? 'deny' : 'approve');
    return reply.redirect('/ui/digilocker', 303);
  });

  app.get('/ui/verdicts', async (_req, reply) => {
    const overrides = verdicts.listOverrides();
    const magicRows = [
      ...Object.entries(MAGIC.pan).map(([d, o]) => `<tr><td>PAN</td><td>digits ${esc(d)} (e.g. ABCPV${esc(d)}K)</td><td>${esc(o)}</td></tr>`),
      ...Object.entries(MAGIC.account).map(([d, o]) => `<tr><td>Bank</td><td>account ends ${esc(d)}</td><td>${esc(o)}</td></tr>`),
      `<tr><td>Bank</td><td>IFSC ${MAGIC.ifsc.map(esc).join(', ')}, XXXX…, or malformed</td><td>invalid_ifsc</td></tr>`,
      ...Object.entries(MAGIC.gstin).map(([d, o]) => `<tr><td>GSTIN</td><td>embedded PAN digits ${esc(d)}</td><td>${esc(o)}</td></tr>`),
    ].join('');
    const body = `
${card(`<h2>Verdict overrides</h2>
<form class="inline" method="post" action="/ui/verdicts"><select name="kind"><option value="pan">PAN</option><option value="bank">Bank account</option><option value="gstin">GSTIN</option></select><input name="key" placeholder="PAN / account / GSTIN" required><input name="outcome" placeholder="verified | inoperative | name_mismatch | not_found | valid | pending | invalid_ifsc | active | cancelled" required><input name="name" placeholder="registered name (optional)"><button class="btn sm" type="submit">Save</button></form>
<div class="stack" style="margin-top:12px">${overrides.length ? overrides.map((o) => `<form class="spread" method="post" action="/ui/verdicts/clear"><div class="row">${pill(o.kind, 'ink')}<span class="label">${esc(o.key)}</span>${pill(o.outcome, outcomeClass(o.outcome))}${o.name ? pill(o.name) : ''}</div><input type="hidden" name="kind" value="${esc(o.kind)}"><input type="hidden" name="key" value="${esc(o.key)}"><button class="btn sm secondary">Remove</button></form>`).join('') : '<p class="caption">No overrides; magic values apply.</p>'}</div>`, 'xl')}
${card(`<h3>Magic values</h3><table class="kv"><tr><th>Type</th><th>Input</th><th>Outcome</th></tr>${magicRows}</table><p class="caption">Anything else verifies successfully with the submitted name (IDfy) or the seeded / default name (Signzy, which receives only the PAN).</p>`)}`;
    return reply.type('text/html; charset=utf-8').send(layout({ title: 'Rules', service: ctx.service, body, nav: nav('verdicts'), back: '/' }));
  });

  app.post('/ui/verdicts', async (req, reply) => {
    const o = parseOverride(asRecord(req.body));
    if (o) verdicts.setOverride(o);
    return reply.redirect('/ui/verdicts', 303);
  });

  app.post('/ui/verdicts/clear', async (req, reply) => {
    const b = asRecord(req.body);
    verdicts.clearOverride(asString(b.kind), asString(b.key));
    return reply.redirect('/ui/verdicts', 303);
  });

  app.get('/ui/scenarios', async (_req, reply) => {
    const defs = ctx.scenarios.definitions();
    const body = `${card(`<h2>Active faults</h2>${activeScenarioList(ctx, '/ui/scenarios')}<div style="margin-top:12px">${scenarioForm('/ui/scenario', defs.map((d) => d.id), undefined, '/ui/scenarios')}</div>`, 'xl')}
${card(`<table class="kv"><tr><th>id</th><th>description</th></tr>${defs.map((d) => `<tr><td>${esc(d.id)}</td><td>${esc(d.description)}</td></tr>`).join('')}</table>`)}`;
    return reply.type('text/html; charset=utf-8').send(layout({ title: 'Faults', service: ctx.service, body, nav: nav('scenarios'), back: '/' }));
  });
}

export function registerKycAdmin(app: FastifyInstance, deps: Deps): void {
  const { ctx, store, verdicts } = deps;

  app.get('/__admin/verifications', async (req) => ({ items: store.list(Math.min(2000, Number(asRecord(req.query).limit ?? 200) || 200)) }));

  app.get('/__admin/verdicts', async () => ({ overrides: verdicts.listOverrides(), magic: MAGIC }));

  app.post('/__admin/verdicts', async (req, reply) => {
    const o = parseOverride(asRecord(req.body));
    if (!o) return reply.status(400).send({ error: { message: 'kind (pan|bank|gstin), key and outcome are required' } });
    const saved = verdicts.setOverride(o);
    ctx.hub.publish({ type: 'verification', summary: `override ${saved.kind}:${saved.key} → ${saved.outcome}` });
    return { ok: true, override: saved };
  });

  app.delete('/__admin/verdicts', async (req) => {
    const q = asRecord(req.query);
    return { ok: true, removed: verdicts.clearOverride(asString(q.kind), asString(q.key)) };
  });

  app.get('/__admin/digilocker', async () => ({ items: store.allSessions() }));

  app.post('/__admin/digilocker/:id', async (req, reply) => {
    const s = store.session(String(asRecord(req.params).id));
    if (!s) return reply.status(404).send({ error: { message: 'unknown DigiLocker request' } });
    const b = asRecord(req.body);
    completeSession(ctx, store, s, asString(b.decision) === 'deny' ? 'deny' : 'approve', { last4: asString(b.last4), name: asString(b.name) });
    return { ok: true, session: s };
  });
}
