import { asRecord, asString, card, esc, layout, pill, randomDigits, type FastifyInstance, type PluginContext } from '@velvet-plugin/shared';
import { callbackConfig, later, sendCallback } from './callbacks.js';
import type { DigilockerSession, KycStore, ProviderKey } from './store.js';

export function consentUrl(ctx: PluginContext, requestId: string): string {
  return `${ctx.publicUrl}/digilocker/consent/${encodeURIComponent(requestId)}`;
}

export function signzyEaadhaar(s: DigilockerSession): Record<string, unknown> {
  return {
    name: s.name,
    maskedUid: `XXXXXXXX${s.aadhaarLast4}`,
    uid: `XXXXXXXX${s.aadhaarLast4}`,
    dob: s.dob,
    gender: s.gender,
    address: { house: '12', street: 'Hill Road', locality: 'Bandra West', vtc: 'Mumbai', district: 'Mumbai Suburban', state: 'Maharashtra', pincode: '400050', country: 'India' },
    x509Data: { validAadhaarDSC: 'yes' },
  };
}

export function idfyAadhaar(s: DigilockerSession): Record<string, unknown> {
  return {
    name: s.name,
    masked_aadhaar: `XXXX XXXX ${s.aadhaarLast4}`,
    dob: s.dob,
    gender: s.gender,
    address: 'Hill Road, Bandra West, Mumbai, Maharashtra, 400050',
  };
}

export function completeSession(ctx: PluginContext, store: KycStore, s: DigilockerSession, decision: 'approve' | 'deny', overrides: { last4?: string; name?: string } = {}): DigilockerSession {
  if (s.status !== 'pending') return s;
  s.status = decision === 'approve' ? 'completed' : 'denied';
  s.completedAt = ctx.clock.now();
  if (decision === 'approve') {
    s.aadhaarLast4 = overrides.last4 && /^\d{4}$/.test(overrides.last4) ? overrides.last4 : (s.aadhaarLast4 ?? randomDigits(4));
    s.name = (overrides.name ?? s.name ?? 'VELVET TEST USER').toUpperCase();
    s.dob = s.dob ?? '15-08-1998';
    s.gender = s.gender ?? 'F';
  }
  if (s.provider === 'idfy') {
    const task = store.task(s.requestId);
    if (task) {
      task.status = decision === 'approve' ? 'completed' : 'failed';
      task.completed_at = new Date(ctx.clock.now()).toISOString();
      task.result = decision === 'approve' ? { documents: { aadhaar: idfyAadhaar(s) }, redirect_url: task.result.redirect_url } : { redirect_url: task.result.redirect_url, message: 'User denied consent' };
      sendCallback(ctx, 'idfy', `digilocker.${s.status}`, { ...task });
    }
  } else {
    sendCallback(ctx, 'signzy', `digilocker.${s.status}`, {
      event: `digilocker.${s.status}`,
      requestId: s.requestId,
      status: s.status,
      result: decision === 'approve' ? signzyEaadhaar(s) : { message: 'User denied consent' },
    });
  }
  store.update(s.requestId, { status: decision === 'approve' ? 'completed' : 'failed', outcome: s.status });
  return s;
}

export function maybeAutoComplete(ctx: PluginContext, store: KycStore, s: DigilockerSession): void {
  const approve = ctx.scenarios.take('digilocker_approve', s.verificationId, s.requestId, undefined);
  const deny = ctx.scenarios.take('digilocker_deny', s.verificationId, s.requestId, undefined);
  const auto = deny ? 'deny' : approve ? 'approve' : callbackConfig.digilockerAuto === 'deny' ? 'deny' : callbackConfig.digilockerAuto === 'approve' ? 'approve' : undefined;
  if (auto) later(1500, () => completeSession(ctx, store, s, auto));
}

function appendQuery(url: string, params: Record<string, string>): string {
  try {
    const u = new URL(url);
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    return u.toString();
  } catch {
    return url;
  }
}

export function registerDigilockerConsent(app: FastifyInstance, ctx: PluginContext, store: KycStore): void {
  app.get('/digilocker/consent/:id', async (req, reply) => {
    const id = String(asRecord(req.params).id);
    const s = store.session(id);
    if (!s) return reply.status(404).type('text/html; charset=utf-8').send(layout({ title: 'DigiLocker', service: ctx.service, body: card('<p>Unknown or expired DigiLocker request.</p>') }));
    const body = `
<div><p class="caption">${esc(s.provider === 'signzy' ? 'Signzy' : 'IDfy')} · DigiLocker (local)</p><div class="display">Share your <em>Aadhaar</em></div></div>
${card(`<div class="stack">
<div class="row">${pill(s.status, s.status === 'completed' ? 'ok' : s.status === 'pending' ? 'pending' : 'failed')}${pill(`request ${s.requestId}`)}</div>
<p class="muted">Velvet Pitch is requesting your Aadhaar from DigiLocker for KYC. Only the last 4 digits will be stored.</p>
${s.status === 'pending' ? `<form class="stack" method="post" action="/digilocker/consent/${encodeURIComponent(s.requestId)}">
<input name="name" placeholder="Name on Aadhaar" value="${esc(s.name ?? 'VELVET TEST USER')}">
<input name="last4" placeholder="Aadhaar last 4" value="${esc(s.aadhaarLast4 ?? '1234')}" maxlength="4">
<div class="row"><button class="btn" name="decision" value="approve" type="submit">Allow<span class="chip-ic">&#10003;</span></button><button class="btn secondary" name="decision" value="deny" type="submit">Deny<span class="chip-ic">&#10005;</span></button></div>
</form>` : `<a class="btn" href="${esc(appendQuery(s.redirectUrl, { requestId: s.requestId, status: s.status }))}">Return to Velvet Pitch<span class="chip-ic">&#8594;</span></a>`}
</div>`, 'xl')}`;
    return reply.type('text/html; charset=utf-8').send(layout({ title: 'DigiLocker consent', service: ctx.service, body }));
  });

  app.post('/digilocker/consent/:id', async (req, reply) => {
    const id = String(asRecord(req.params).id);
    const s = store.session(id);
    if (!s) return reply.status(404).send({ error: { message: 'unknown request' } });
    const b = asRecord(req.body);
    const decision = asString(b.decision) === 'deny' ? 'deny' : 'approve';
    completeSession(ctx, store, s, decision, { last4: asString(b.last4), name: asString(b.name) });
    const target = appendQuery(s.redirectUrl, { requestId: s.requestId, request_id: s.requestId, status: s.status === 'completed' ? 'success' : 'failure' });
    return reply.redirect(target, 303);
  });
}
