import {
  activeScenarioList,
  asRecord,
  asString,
  badge,
  bearer,
  card,
  clockTime,
  emptyState,
  esc,
  initials,
  jsonBlock,
  layout,
  pill,
  scenarioForm,
  timeAgo,
  type FastifyInstance,
  type GoogleTokenIssuer,
  type NavItem,
  type PluginContext,
} from '@velvet-plugin/shared';
import { fcmError, magicState, messageName, sendStateError, validateMessage } from './fcm.js';
import type { FcmRelay } from './relay.js';
import type { PushNotification, PushStore, TokenState } from './store.js';

interface Deps {
  ctx: PluginContext;
  store: PushStore;
  issuer: GoogleTokenIssuer;
  relay: FcmRelay;
  projectIds: string[];
}

const SCENARIO_STATE: Record<string, TokenState> = {
  unregistered: 'unregistered',
  invalid_argument: 'invalid',
  quota_exceeded: 'quota',
  unavailable: 'unavailable',
  sender_id_mismatch: 'mismatch',
};

export function registerFcm(app: FastifyInstance, deps: Deps): void {
  const { ctx, store, issuer, relay, projectIds } = deps;

  app.post('/v1/projects/:projectId/messages::send', async (req, reply) => {
    const projectId = String(asRecord(req.params).projectId);
    const access = bearer(req.headers.authorization);
    if (!access) {
      return fcmError(reply, 401, 'UNAUTHENTICATED', 'Request is missing required authentication credential. Expected OAuth 2 access token, login cookie or other valid authentication credential.');
    }
    if (ctx.strict && !issuer.lookup(access)) {
      return fcmError(reply, 401, 'UNAUTHENTICATED', 'Request had invalid authentication credentials. Expected OAuth 2 access token, login cookie or other valid authentication credential.', 'THIRD_PARTY_AUTH_ERROR');
    }
    if (projectIds.length && !projectIds.includes(projectId)) {
      return fcmError(reply, 403, 'PERMISSION_DENIED', `Permission 'cloudmessaging.messages.create' denied on resource '//cloudresourcemanager.googleapis.com/projects/${projectId}' (or it may not exist).`, 'SENDER_ID_MISMATCH');
    }
    const body = asRecord(req.body);
    const message = asRecord(body.message);
    if (!body.message) return fcmError(reply, 400, 'INVALID_ARGUMENT', 'Request contains an invalid argument.', 'INVALID_ARGUMENT');
    const token = asString(message.token);
    const topic = asString(message.topic)?.replace(/^\/topics\//, '');
    const condition = asString(message.condition);
    const target = token ?? topic ?? condition ?? '';

    await ctx.scenarios.applyLatency(target, undefined);
    if (ctx.scenarios.take('auth_invalid', target, undefined)) return fcmError(reply, 401, 'UNAUTHENTICATED', 'Request had invalid authentication credentials.', 'THIRD_PARTY_AUTH_ERROR');
    if (ctx.scenarios.take('rate_limited', target, undefined)) return sendStateError(reply, 'quota', 30)!;
    if (ctx.scenarios.take('internal', target, undefined)) return fcmError(reply, 500, 'INTERNAL', 'Internal error encountered.', 'INTERNAL');
    for (const [scenario, state] of Object.entries(SCENARIO_STATE)) {
      const hit = ctx.scenarios.take(scenario, target, undefined);
      if (hit) return sendStateError(reply, state, Number(hit.params.retryAfter ?? 30))!;
    }

    const violations = validateMessage(message);
    if (violations.length) {
      return fcmError(reply, 400, 'INVALID_ARGUMENT', `Request contains an invalid argument. ${violations.map((v) => v.description).join('; ')}`, 'INVALID_ARGUMENT', [
        { '@type': 'type.googleapis.com/google.rpc.BadRequest', fieldViolations: violations },
      ]);
    }

    if (token) {
      const stored = store.token(token)?.state;
      const effective = stored && stored !== 'active' ? stored : magicState(token);
      if (effective && effective !== 'active') {
        ctx.hub.publish({ type: 'notification', token, status: 404, summary: `FCM ${effective} for ${token}` });
        return sendStateError(reply, effective)!;
      }
    }

    const name = messageName(projectId);
    if (body.validate_only === true) return reply.send({ name: `projects/${projectId}/messages/fake_message_id` });

    const notification = asRecord(message.notification);
    const android = asRecord(message.android);
    const n: PushNotification = {
      id: name.split('/').pop()!,
      name,
      projectId,
      target,
      targetType: token ? 'token' : topic ? 'topic' : 'condition',
      title: asString(notification.title) ?? asString(asRecord(android.notification).title),
      body: asString(notification.body) ?? asString(asRecord(android.notification).body),
      image: asString(notification.image) ?? asString(asRecord(android.notification).image),
      data: Object.fromEntries(Object.entries(asRecord(message.data)).map(([k, v]) => [k, String(v)])),
      android: message.android ? android : undefined,
      apns: message.apns ? asRecord(message.apns) : undefined,
      webpush: message.webpush ? asRecord(message.webpush) : undefined,
      fcmOptions: message.fcm_options ? asRecord(message.fcm_options) : undefined,
      collapseKey: asString(android.collapse_key),
      priority: asString(android.priority),
      ttl: asString(android.ttl),
      createdAt: ctx.clock.now(),
      read: false,
      raw: message,
    };
    store.add(n);
    if (token && relay.active() && !token.startsWith('local-')) {
      n.relay = await relay.send(message);
    }
    ctx.hub.publish({ type: 'notification', token: token ?? undefined, summary: `push → ${target}: ${n.title ?? '(data only)'}`, data: { id: n.id, title: n.title, body: n.body, data: n.data, relay: n.relay } });
    return reply.send({ name });
  });

  app.post('/v1/projects/:projectId/messages:batchSend', async (_req, reply) =>
    fcmError(reply, 404, 'NOT_FOUND', 'The batch send API has been discontinued. Use messages:send.'),
  );
}

function nav(active: string): NavItem[] {
  return [
    { href: '/', label: 'Devices', active: active === 'devices' },
    { href: '/ui/scenarios', label: 'Faults', active: active === 'scenarios' },
    { href: '/ui/requests', label: 'Log', active: active === 'requests' },
  ];
}

function notificationCard(n: PushNotification, now: number): string {
  const meta = [
    n.priority ? pill(`priority ${n.priority}`) : '',
    n.ttl ? pill(`ttl ${n.ttl}`) : '',
    n.collapseKey ? pill(`collapse ${n.collapseKey}`) : '',
    asString(asRecord(n.android?.notification).channel_id) ? pill(`channel ${String(asRecord(n.android?.notification).channel_id)}`) : '',
    n.relay ? pill(n.relay.ok ? 'relayed to FCM' : `relay failed ${n.relay.error ?? ''}`, n.relay.ok ? 'ok' : 'failed') : '',
  ].join('');
  return card(`<div class="notif"><div class="app"></div><div style="flex:1;min-width:0">
<div class="spread"><strong>${esc(n.title ?? '(data message)')}</strong><span class="caption">${esc(clockTime(n.createdAt))} · ${esc(timeAgo(n.createdAt, now))}</span></div>
<div>${esc(n.body ?? '')}</div>
${n.image ? `<img src="${esc(n.image)}" alt="">` : ''}
<div class="row" style="margin-top:8px">${meta}</div>
${Object.keys(n.data).length ? `<details style="margin-top:8px"><summary class="caption">data (${Object.keys(n.data).length})</summary>${jsonBlock(n.data)}</details>` : ''}
<details style="margin-top:4px"><summary class="caption">raw message</summary>${jsonBlock(n.raw)}</details>
</div></div>`);
}

export function registerPushUi(app: FastifyInstance, deps: Deps): void {
  const { ctx, store, relay } = deps;

  app.get('/', async (_req, reply) => {
    const now = ctx.clock.now();
    const targets = store.targets();
    const list = targets.length
      ? targets
          .map(
            (t) => `<a class="tile" href="/device/${encodeURIComponent(t.target)}">
<div class="avatar">${esc(initials(t.label ?? t.target))}</div>
<div class="main"><div class="title">${esc(t.label ?? t.target)}</div><div class="caption">${esc(t.targetType)} · ${esc(t.target)}</div></div>
<div class="end">${t.state && t.state !== 'active' ? pill(t.state, 'failed') : `<span class="dot"></span>`}<span class="caption">${t.last ? esc(timeAgo(t.last.createdAt, now)) : ''}</span>${badge(t.unread)}</div>
</a>`,
          )
          .join('')
      : emptyState('No devices yet.');
    const body = `
<div><p class="caption">Velvet Pitch local emulator · FCM HTTP v1</p><div class="display">Push <em>inbox</em></div></div>
${card(`<div class="spread"><h2>Devices &amp; topics</h2><form method="post" action="/ui/clear"><button class="btn sm secondary" type="submit">Clear all</button></form></div><div class="stack">${list}</div>`, 'xl')}
${card(`<h3>Register a test token</h3><form class="inline" method="post" action="/ui/tokens"><input name="token" placeholder="token e.g. local-device-4" required><input name="label" placeholder="label"><select name="state"><option>active</option><option>unregistered</option><option>invalid</option><option>quota</option><option>unavailable</option><option>mismatch</option></select><button class="btn sm" type="submit">Save</button></form>
<p class="caption">Magic prefixes: <code>dead-</code>/<code>unregistered-</code> → 404 UNREGISTERED · <code>invalid-</code> → 400 INVALID_ARGUMENT · <code>quota-</code> → 429 QUOTA_EXCEEDED · <code>unavailable-</code> → 503 · <code>mismatch-</code> → 403 SENDER_ID_MISMATCH</p>
<p class="caption">Relay to real FCM: ${esc(JSON.stringify(relay.describe()))}</p>`)}`;
    return reply.type('text/html; charset=utf-8').send(layout({ title: 'Push', service: ctx.service, body, nav: nav('devices'), live: true }));
  });

  app.get('/device/:target', async (req, reply) => {
    const target = decodeURIComponent(String(asRecord(req.params).target));
    const now = ctx.clock.now();
    const items = store.thread(target);
    store.markRead(target);
    const tok = store.token(target);
    const redirect = `/device/${encodeURIComponent(target)}`;
    const body = `
${card(`<div class="spread"><div><p class="caption">${esc(tok?.platform ?? 'target')}</p><h2>${esc(tok?.label ?? target)}</h2><p class="caption">${esc(target)}</p></div><div class="row">${pill(tok?.state ?? 'active', tok?.state && tok.state !== 'active' ? 'failed' : 'ok')}
<form method="post" action="/ui/tokens"><input type="hidden" name="token" value="${esc(target)}"><input type="hidden" name="state" value="${tok?.state === 'unregistered' ? 'active' : 'unregistered'}"><button class="btn sm secondary" type="submit">${tok?.state === 'unregistered' ? 'Revive' : 'Kill token'}</button></form></div></div>`, 'xl')}
<div class="stack">${items.length ? items.map((n) => notificationCard(n, now)).join('') : card(emptyState('No notifications for this target.'))}</div>
${card(`<h3>Faults for this token</h3>${activeScenarioList(ctx, redirect, target)}<div style="margin-top:12px">${scenarioForm('/ui/scenario', ctx.scenarios.definitions().map((d) => d.id), target, redirect)}</div>`)}`;
    return reply.type('text/html; charset=utf-8').send(layout({ title: 'Device', service: ctx.service, body, nav: nav('devices'), live: true, back: '/' }));
  });

  app.get('/ui/scenarios', async (_req, reply) => {
    const defs = ctx.scenarios.definitions();
    const body = `${card(`<h2>Active faults</h2>${activeScenarioList(ctx, '/ui/scenarios')}<div style="margin-top:12px">${scenarioForm('/ui/scenario', defs.map((d) => d.id), undefined, '/ui/scenarios')}</div>`, 'xl')}
${card(`<table class="kv"><tr><th>id</th><th>description</th></tr>${defs.map((d) => `<tr><td>${esc(d.id)}</td><td>${esc(d.description)}</td></tr>`).join('')}</table>`)}`;
    return reply.type('text/html; charset=utf-8').send(layout({ title: 'Faults', service: ctx.service, body, nav: nav('scenarios'), back: '/' }));
  });

  app.get('/ui/requests', async (_req, reply) => {
    const items = ctx.log.list(100);
    const body = card(
      items.length
        ? `<div class="stack">${items.map((e) => `<details class="card"><summary class="spread"><span class="row">${pill(e.method, 'ink')}${pill(String(e.status), e.status < 400 ? 'ok' : 'failed')}<span class="label">${esc(e.path)}</span></span><span class="caption">${esc(clockTime(e.ts))} · ${e.ms}ms</span></summary><div class="grid" style="margin-top:12px"><div>${jsonBlock(e.reqBody ?? null)}</div><div>${jsonBlock(e.resBody ?? null)}</div></div></details>`).join('')}</div>`
        : emptyState('No FCM calls yet.'),
      'xl',
    );
    return reply.type('text/html; charset=utf-8').send(layout({ title: 'Request log', service: ctx.service, body, nav: nav('requests'), live: true, back: '/' }));
  });

  app.post('/ui/tokens', async (req, reply) => {
    const b = asRecord(req.body);
    const token = asString(b.token)?.trim();
    if (token) {
      store.upsertToken(token, { label: asString(b.label) || undefined, state: (asString(b.state) as TokenState) ?? 'active' });
      ctx.hub.publish({ type: 'notification', token, summary: `token ${token} → ${String(b.state ?? 'active')}` });
    }
    return reply.redirect(token ? `/device/${encodeURIComponent(token)}` : '/', 303);
  });

  app.post('/ui/clear', async (_req, reply) => {
    store.clearNotifications();
    return reply.redirect('/', 303);
  });
}

export function registerPushAdmin(app: FastifyInstance, deps: Deps): void {
  const { ctx, store } = deps;

  app.get('/__admin/messages', async (req) => {
    const q = asRecord(req.query);
    const since = Number(q.since ?? 0);
    return { items: store.list({ token: asString(q.token), topic: asString(q.topic), since: Number.isFinite(since) ? since : 0 }) };
  });

  app.delete('/__admin/messages', async (req) => {
    const target = asString(asRecord(req.query).token) ?? asString(asRecord(req.query).topic);
    return { ok: true, removed: store.clearNotifications(target) };
  });

  app.get('/__admin/tokens', async () => ({ items: store.allTokens() }));

  app.post('/__admin/tokens', async (req, reply) => {
    const b = asRecord(req.body);
    const token = asString(b.token);
    if (!token) return reply.status(400).send({ error: { message: 'token is required' } });
    const state = (asString(b.state) ?? 'active') as TokenState;
    if (!['active', 'unregistered', 'invalid', 'quota', 'unavailable', 'mismatch'].includes(state)) return reply.status(400).send({ error: { message: `invalid state ${state}` } });
    const t = store.upsertToken(token, { state, label: asString(b.label), platform: asString(b.platform) });
    ctx.hub.publish({ type: 'notification', token, summary: `token ${token} → ${state}` });
    return { ok: true, token: t };
  });

  app.post('/__admin/tokens/:token/kill', async (req) => {
    const token = decodeURIComponent(String(asRecord(req.params).token));
    return { ok: true, token: store.upsertToken(token, { state: 'unregistered' }) };
  });

  app.delete('/__admin/tokens/:token', async (req) => ({ ok: store.removeToken(decodeURIComponent(String(asRecord(req.params).token))) }));
}
