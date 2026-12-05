import {
  activeScenarioList,
  asRecord,
  badge,
  card,
  clockTime,
  emptyState,
  esc,
  initials,
  jsonBlock,
  layout,
  otpChip,
  pill,
  scenarioForm,
  timeAgo,
  toE164,
  type FastifyInstance,
  type NavItem,
  type PluginContext,
} from '@velvet-plugin/shared';
import { config } from '../config.js';
import { MAGIC_SUFFIX } from '../faults.js';
import type { Message, MessagingStore } from '../store.js';

interface Deps {
  ctx: PluginContext;
  store: MessagingStore;
}

function nav(active: string): NavItem[] {
  return [
    { href: '/', label: 'Inbox', active: active === 'inbox' },
    { href: '/ui/email', label: 'Email', active: active === 'email' },
    { href: '/ui/scenarios', label: 'Faults', active: active === 'scenarios' },
    { href: '/ui/requests', label: 'Log', active: active === 'requests' },
  ];
}

function providerLabel(m: Message): string {
  return { msg91: 'MSG91', gupshup: 'Gupshup', 'gupshup-enterprise': 'Gupshup SMS', meta: 'Meta Cloud', resend: 'Resend' }[m.provider];
}

function bubble(m: Message, now: number): string {
  const meta = [
    pill(m.channel === 'whatsapp' ? 'WhatsApp' : m.channel.toUpperCase(), m.channel === 'whatsapp' ? 'wa' : 'chip'),
    pill(providerLabel(m)),
    pill(m.status, m.status),
    m.templateId ? pill(`tpl ${m.templateId}`) : '',
    m.templateName ? pill(m.templateName) : '',
    m.dltTemplateId ? pill(`DLT ${m.dltTemplateId}`) : '',
    m.dltEntityId ? pill(`PE ${m.dltEntityId}`) : '',
    m.error ? pill(`${m.error.code} ${m.error.reason}`, 'failed') : '',
    `<span title="${esc(new Date(m.createdAt).toISOString())}">${esc(clockTime(m.createdAt))} · ${esc(timeAgo(m.createdAt, now))}</span>`,
  ].join('');
  const buttons = (m.buttons ?? []).map((b) => `<span class="wa-btn">${esc(b)}</span>`).join('');
  const subject = m.subject ? `<strong>${esc(m.subject)}</strong>\n` : '';
  return `<div class="bubble ${esc(m.channel)} ${m.status === 'failed' || m.status === 'rejected' ? 'failed' : ''}">
${m.channel === 'voice' ? '<strong>&#9742; Voice call</strong>\n' : ''}${subject}${esc(m.body)}
${m.otp ? otpChip(m.otp) : ''}${buttons}
<div class="meta">${meta}</div>
</div>`;
}

export function registerInbox(app: FastifyInstance, deps: Deps): void {
  const { ctx, store } = deps;

  app.get('/', async (_req, reply) => {
    const now = ctx.clock.now();
    const phones = store.phones().filter((p) => !p.to.includes('@'));
    const list = phones.length
      ? phones
          .map(
            (p) => `<a class="tile" href="/phone/${encodeURIComponent(p.to)}">
<div class="avatar">${esc(initials(p.to))}</div>
<div class="main"><div class="title">${esc(p.to)}</div><div class="caption">${esc((p.last?.body ?? '').slice(0, 90))}</div></div>
<div class="end"><span class="caption">${p.last ? esc(timeAgo(p.last.createdAt, now)) : ''}</span>${p.lastOtp ? pill(p.lastOtp, 'ink') : ''}${badge(p.unread)}</div>
</a>`,
          )
          .join('')
      : emptyState('No messages yet. Trigger an OTP from the app and it will appear here.');
    const body = `
<div><p class="caption">Velvet Pitch local emulator · MSG91 · Gupshup · Meta WhatsApp · Resend</p><div class="display">Phone <em>inbox</em></div></div>
${card(`<div class="spread"><h2>Phones</h2><form method="post" action="/ui/clear"><button class="btn sm secondary" type="submit">Clear all</button></form></div><div class="stack">${list}</div>`, 'xl')}
${card(`<h3>Magic numbers</h3><table class="kv">
<tr><th>Ends with</th><th>Behaviour</th></tr>
<tr><td>${MAGIC_SUFFIX.notOnWhatsApp}</td><td>Not on WhatsApp (Gupshup 1002 / Meta 131026 / MSG91 fail)</td></tr>
<tr><td>${MAGIC_SUFFIX.dltReject}</td><td>SMS rejected by DLT template check</td></tr>
<tr><td>${MAGIC_SUFFIX.rateLimited}</td><td>429 rate limited</td></tr>
<tr><td>${MAGIC_SUFFIX.dropDlr}</td><td>Accepted, delivery receipt dropped</td></tr>
<tr><td>${MAGIC_SUFFIX.deliveryFailed}</td><td>Accepted, then DLR failed</td></tr>
</table>`)}`;
    return reply.type('text/html; charset=utf-8').send(layout({ title: 'Messaging', service: ctx.service, body, nav: nav('inbox'), live: true }));
  });

  app.get('/phone/:to', async (req, reply) => {
    const to = toE164(decodeURIComponent(String(asRecord(req.params).to)));
    const now = ctx.clock.now();
    const thread = store.thread(to);
    store.markRead(to);
    const latest = [...thread].reverse().find((m) => m.otp);
    const redirect = `/phone/${encodeURIComponent(to)}`;
    const body = `
${latest?.otp ? card(`<div class="spread"><div><p class="caption">Latest OTP · ${esc(latest.channel)} · ${esc(timeAgo(latest.createdAt, now))}</p>${otpChip(latest.otp)}</div><a class="btn sm secondary" href="/__admin/otp/latest?to=${encodeURIComponent(to)}">JSON</a></div>`, 'xl') : ''}
${card(`<div class="thread">${thread.length ? thread.map((m) => bubble(m, now)).join('') : emptyState('No messages for this number.')}</div>`)}
${card(`<h3>Faults for ${esc(to)}</h3>${activeScenarioList(ctx, redirect, to)}<div style="margin-top:12px">${scenarioForm('/ui/scenario', ctx.scenarios.definitions().map((d) => d.id), to, redirect)}</div>`)}`;
    return reply.type('text/html; charset=utf-8').send(layout({ title: to, service: ctx.service, body, nav: nav('inbox'), live: true, back: '/' }));
  });

  app.get('/ui/email', async (_req, reply) => {
    const now = ctx.clock.now();
    const emails = store.list({ channel: 'email' });
    const body = `
${card(`<div class="spread"><h2>Resend → Mailpit</h2><a class="btn sm secondary" href="${esc(config.mailpitUrl.replace('mailpit:8025', 'localhost:8025'))}" target="_blank" rel="noreferrer">Open Mailpit</a></div>
<div class="thread">${emails.length ? emails.map((m) => `<div><div class="caption">${esc(m.to)}</div>${bubble(m, now)}</div>`).join('') : emptyState('No emails sent through the Resend shim yet.')}</div>`, 'xl')}`;
    return reply.type('text/html; charset=utf-8').send(layout({ title: 'Email', service: ctx.service, body, nav: nav('email'), live: true, back: '/' }));
  });

  app.get('/ui/scenarios', async (_req, reply) => {
    const defs = ctx.scenarios.definitions();
    const body = `
${card(`<h2>Active faults</h2>${activeScenarioList(ctx, '/ui/scenarios')}<div style="margin-top:12px">${scenarioForm('/ui/scenario', defs.map((d) => d.id), undefined, '/ui/scenarios')}</div>`, 'xl')}
${card(`<h3>Available scenarios</h3><table class="kv"><tr><th>id</th><th>description</th><th>params</th></tr>${defs.map((d) => `<tr><td>${esc(d.id)}</td><td>${esc(d.description)}</td><td>${esc(JSON.stringify(d.params ?? {}))}</td></tr>`).join('')}</table>`)}`;
    return reply.type('text/html; charset=utf-8').send(layout({ title: 'Faults', service: ctx.service, body, nav: nav('scenarios'), back: '/' }));
  });

  app.get('/ui/requests', async (_req, reply) => {
    const items = ctx.log.list(100);
    const body = card(
      items.length
        ? `<div class="stack">${items
            .map(
              (e) => `<details class="card"><summary class="spread"><span class="row">${pill(e.method, 'ink')}${pill(String(e.status), e.status < 400 ? 'ok' : 'failed')}${e.upstream ? pill(e.upstream, 'chip') : ''}<span class="label">${esc(e.path)}</span></span><span class="caption">${esc(clockTime(e.ts))} · ${e.ms}ms</span></summary><div class="grid" style="margin-top:12px"><div><p class="caption">Request</p>${jsonBlock(e.reqBody ?? null)}</div><div><p class="caption">Response</p>${jsonBlock(e.resBody ?? null)}</div></div></details>`,
            )
            .join('')}</div>`
        : emptyState('No provider calls yet.'),
      'xl',
    );
    return reply.type('text/html; charset=utf-8').send(layout({ title: 'Request log', service: ctx.service, body, nav: nav('requests'), live: true, back: '/' }));
  });

  app.post('/ui/clear', async (_req, reply) => {
    store.clearMessages();
    ctx.hub.publish({ type: 'reset', summary: 'inbox cleared' });
    return reply.redirect('/', 303);
  });
}
