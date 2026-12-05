import * as L from './flows-lib.mjs';
import { createHmac } from 'node:crypto';

const BRAND_EMAIL = process.env.BRAND_EMAIL ?? 'harini.fernandes@littlesprout.test';
const only = new Set((process.env.FLOWS ?? '').split(',').filter(Boolean));
const want = (n) => only.size === 0 || only.has(n);
const { check, api, http, sleep } = L;

async function waitFor(fn, ms = 20_000, step = 700) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    last = await fn();
    if (last) return last;
    await sleep(step);
  }
  return last;
}

const flows = {};

flows.cashfreePg = async () => {
  const admin = await L.adminStepUp();
  const put = await api('PUT', '/v1/admin/integrations/brand_checkout', { token: admin, body: { enabled: true, primaryProvider: 'cashfree', fallbackProvider: null, mode: 'test' } });
  check('cashfree pg: switch brand_checkout provider (step-up)', put.status === 200 && put.json?.primaryProvider === 'cashfree', put.text);
  const owners = [BRAND_EMAIL, 'ananya@kaya.com', 'meera.kulkarni@nomadthreads.test', 'sneha.pillai@boltrideev.test', 'pooja.iyer@umamibowls.test', 'alisha.gill@pulsefit.test', 'preeti.varma@zephyrtech.test', 'bhavesh.trivedi@wanderloom.test'];
  let brand;
  let list;
  let inv;
  let order;
  let sid;
  let pay;
  for (const email of owners) {
    if (inv) break;
    brand = await L.brandLogin(email);
    list = await api('GET', '/v1/brand/invoices?pageSize=50', { token: brand });
    const pending = (list.json?.data ?? []).filter((i) => i.status === 'pending' || i.status === 'overdue');
    for (const cand of pending.slice(0, 4)) {
      const o = await api('POST', `/v1/brand/invoices/${cand.id}/pay`, { token: brand });
      const session = o.json?.cashfree?.paymentSessionId;
      if (!session) continue;
      const p = await http('POST', `${L.PAY}/_checkout/cashfree/pay`, { body: { payment_session_id: session, outcome: 'success' } });
      if (p.json?.error?.code === 'payment_session_id_invalid') continue;
      inv = cand;
      order = o;
      sid = session;
      pay = p;
      break;
    }
  }
  if (!check('cashfree pg: brand has an unpaid invoice', inv, list.text)) return;
  check('cashfree pg: order created with payment session', order.status === 200 && order.json?.provider === 'cashfree' && sid, order.text);
  check('cashfree pg: fake checkout pay succeeds', pay.json?.ok === true, pay.text);
  const paid = await waitFor(async () => {
    const r = await api('GET', '/v1/brand/invoices?pageSize=50', { token: brand });
    const x = (r.json?.data ?? []).find((i) => i.id === inv.id);
    return x?.status === 'paid' ? x : null;
  });
  check('cashfree pg: webhook marks invoice paid', paid, 'invoice still not paid');
  const hooks = await http('GET', `${L.PAYADMIN}/_admin/webhooks`);
  const wh = (hooks.json?.data ?? []).find((w) => w.channel === 'cashfree' && w.entityId === order.json.orderId);
  check('cashfree pg: webhook delivered with 2xx', wh && wh.status === 'delivered', JSON.stringify(wh)?.slice(0, 200));
  if (wh) {
    const replay = await http('POST', `${L.PAYADMIN}/_admin/webhooks/${wh.id}/redeliver`, { body: { variant: 'same' } });
    await sleep(800);
    check('cashfree pg: replayed webhook is idempotent (no error)', replay.status < 300, replay.text);
    await http('POST', `${L.PAYADMIN}/_admin/webhooks/${wh.id}/redeliver`, { body: { variant: 'bad_signature' } });
    await sleep(800);
    const all = await http('GET', `${L.PAYADMIN}/_admin/webhooks`);
    const badHook = (all.json?.data ?? []).find((w) => w.faults?.includes('bad_signature') && w.entityId === wh.entityId);
    check('cashfree pg: bad-signature webhook rejected with 401', badHook?.lastStatus === 401, JSON.stringify(badHook)?.slice(0, 300));
  }
  const dup = await api('POST', `/v1/brand/invoices/${inv.id}/pay`, { token: brand });
  check('cashfree pg: paying a paid invoice is refused (409)', dup.status === 409, dup.text);
};

const setProvider = async (cap, provider, mode = 'test') => {
  const tok = await L.stepUp();
  const r = await api('PUT', `/v1/admin/integrations/${cap}`, { token: tok, body: { enabled: true, primaryProvider: provider, fallbackProvider: null, mode } });
  return check(`switch ${cap} to ${provider}`, r.status === 200 && r.json?.primaryProvider === provider, r.text);
};

flows.cashfreeAutoCollect = async () => {
  if (!(await setProvider('virtual_accounts', 'cashfree'))) return;
  const admin = await L.stepUp();
  const brandId = process.env.VA_BRAND_ID ?? '778131ab-7873-539c-826e-832f7f8c57b0';
  const va = await api('POST', `/v1/admin/brands/${brandId}/virtual-account`, { token: admin });
  check('auto collect: virtual account created via cashfree', va.status < 300 && va.json?.provider === 'cashfree' && va.json?.accountNumber, va.text);
  if (!va.json?.accountNumber) return;
  const before = await api('GET', `/v1/admin/brands/${brandId}/billing`, { token: admin });
  const ents = await http('GET', `${L.PAYADMIN}/_admin/entities/cf_va`);
  const ent = (ents.json?.data ?? []).find((e) => JSON.stringify(e.data).includes(va.json.accountNumber));
  check('auto collect: virtual account exists in emulator', ent, ents.text.slice(0, 200));
  if (!ent) return;
  const credit = await http('POST', `${L.PAYADMIN}/_admin/cashfree/va/${ent.id}/credit`, { body: { amountPaise: 12500, remitterName: 'Umami Bowls Pvt Ltd', remitterAccount: '026291800001191', remitterIfsc: 'YESB0000262' } });
  check('auto collect: emulator credits the virtual account', credit.status < 300, credit.text);
  const pay = await waitFor(async () => {
    const r = await api('GET', `/v1/admin/brands/${brandId}/billing`, { token: admin });
    return JSON.stringify(r.json).includes('12500') && JSON.stringify(r.json) !== JSON.stringify(before.json) ? r : null;
  });
  check('auto collect: backend billing reflects the credit', pay, `billing unchanged: ${JSON.stringify(before.json).slice(0, 300)}`);
  const hooks = await http('GET', `${L.PAYADMIN}/_admin/webhooks`);
  const wh = (hooks.json?.data ?? []).find((w) => w.event === 'AMOUNT_COLLECTED' || JSON.stringify(w.body).includes('AMOUNT_COLLECTED'));
  check('auto collect: AMOUNT_COLLECTED webhook delivered 2xx', wh && wh.status === 'delivered', JSON.stringify(wh)?.slice(0, 300));
};

flows.cashfreePayout = async () => {
  if (!(await setProvider('payouts', 'cashfree'))) return;
  await http('POST', `${L.PAYADMIN}/_admin/balances`, { body: { account: 'cashfree', amountPaise: 5_000_000_00 } });
  const maker = await L.staffLogin('staff.finance@velvet-demo.test');
  const queued = await api('GET', '/v1/admin/payouts?status=queued&pageSize=50', { token: maker.token });
  const rows = queued.json?.data ?? [];
  check('cashfree payout: queued payouts exist', rows.length > 0, queued.text);
  let batch = null;
  let ids = [];
  for (const row of rows) {
    const tryBatch = await api('POST', '/v1/admin/payout-batches', { token: maker.token, body: { payoutIds: [row.id], note: 'cashfree flow' } });
    if (tryBatch.status < 300 && tryBatch.json?.id) {
      batch = tryBatch;
      ids = [row.id];
      break;
    }
  }
  check('cashfree payout: finance maker creates batch', batch?.json?.id, 'no unbatched queued payout left');
  if (!batch) return;
  if (!batch.json?.id) return;
  const makerStep = await L.stepUp('staff.finance@velvet-demo.test');
  const self = await api('POST', `/v1/admin/payout-batches/${batch.json.id}/release`, { token: makerStep });
  check('cashfree payout: maker cannot release own batch (403)', self.status === 403, self.text);
  const checker = await L.stepUp();
  const rel = await api('POST', `/v1/admin/payout-batches/${batch.json.id}/release`, { token: checker });
  check('cashfree payout: super admin (checker, step-up) releases batch', rel.status === 200 && rel.json?.status === 'processing', rel.text);
  const done = await waitFor(async () => {
    const r = await api('GET', `/v1/admin/payouts?batchId=${batch.json.id}&pageSize=10`, { token: checker });
    const rows = r.json?.data ?? [];
    return rows.length && rows.every((p) => !['queued', 'processing'].includes(p.status)) ? rows : null;
  }, 60_000, 1500);
  check('cashfree payout: transfers settle', done, 'payouts still in flight');
  if (done) check('cashfree payout: all transfers paid', done.every((p) => p.status === 'paid'), JSON.stringify(done.map((p) => [p.status, p.failureReason])).slice(0, 300));
  const t = await http('GET', `${L.PAYADMIN}/_admin/entities/cf_transfer`);
  check('cashfree payout: emulator holds the transfers', (t.json?.data ?? []).length >= ids.length, t.text.slice(0, 200));
};

const connectSocial = async (token, platform, persona) => {
  const c = await api('POST', `/v1/creator/socials/${platform}/connect`, { token });
  const consent = c.json?.authUrl ? await L.oauthConsent(c.json.authUrl, persona) : null;
  const cb = consent?.location ? await L.followCallback(consent.location) : null;
  return { start: c, consent, cb, ok: Boolean(cb?.location?.includes('status=connected')) };
};

const submitAndTrack = async (token, applicationId, url, name) => {
  const cur = await api('GET', `/v1/creator/applications/${applicationId}`, { token });
  if (['shortlisted', 'content_submitted'].includes(cur.json?.status)) {
    const sub = await api('POST', `/v1/creator/applications/${applicationId}/submissions`, { token, body: { url, caption: 'flow check' } });
    check(`${name}: submission accepted`, sub.status === 201, sub.text);
  } else {
    check(`${name}: application already past submission from an earlier run (${cur.json?.status})`, ['live', 'completed'].includes(cur.json?.status), cur.text);
  }
  const m = await waitFor(async () => {
    const r = await api('GET', `/v1/creator/applications/${applicationId}/metrics`, { token });
    return r.status === 200 && r.json?.views > 0 ? r : null;
  }, 45_000, 1500);
  check(`${name}: metrics endpoint returns tracked numbers`, m, 'no metrics after 45s');
  return m;
};

flows.instagram = async () => {
  const t = await L.creatorLoginEmail('aaravshoots@velvet-demo.test');
  const r = await connectSocial(t, 'instagram', 'c_01');
  check('instagram: OAuth consent and callback connect the account', r.ok, JSON.stringify([r.consent?.status, r.cb]).slice(0, 300));
  const socials = await api('GET', '/v1/creator/socials', { token: t });
  const ig = (socials.json ?? []).find((x) => x.platform === 'instagram');
  check('instagram: socials list shows active account with followers', ig?.connected && ig.status === 'active' && ig.followers > 0, socials.text);
  const media = (await http('GET', `${L.SOCIAL}/__admin/personas/c_01/media`)).json?.data?.find((m) => m.productType === 'REELS');
  const m = await submitAndTrack(t, process.env.IG_APP_ID ?? '2badbdd9-138a-5c5d-8966-7332bb662949', media.permalink, 'instagram track-post');
  if (m) check('instagram: metrics carry views, likes, comments, reach', m.json.views > 0 && m.json.likes > 0 && m.json.reach > 0, m.text);
};

flows.youtube = async () => {
  const t = await L.creatorLoginEmail('ishitaeats@velvet-demo.test');
  const r = await connectSocial(t, 'youtube', 'c_02');
  check('youtube: Google OAuth consent, token exchange and callback connect the channel', r.ok, JSON.stringify([r.consent?.status, r.consent?.location?.slice(0, 120), r.cb]).slice(0, 300));
  const socials = await api('GET', '/v1/creator/socials', { token: t });
  const yt = (socials.json ?? []).find((x) => x.platform === 'youtube');
  check('youtube: channel stats (subscribers) synced', yt?.connected && yt.status === 'active' && yt.followers > 0, socials.text);
  const vids = (await http('GET', `${L.SOCIAL}/__admin/personas/c_02/videos`)).json?.data ?? [];
  const video = vids.find((v) => v.privacy === 'public' && !v.isShort);
  const m = await submitAndTrack(t, process.env.YT_APP_ID ?? '04827886-df2b-5f3a-97d7-4aefa06119e3', video.urls.watch, 'youtube track-post');
  if (m) check('youtube: metrics carry views and likes', m.json.views > 0 && m.json.likes >= 0, m.text);
};

flows.googleSignIn = async () => {
  const ok = await http('POST', `${L.SOCIAL}/__admin/google/id-token`, { body: { personaId: 'c_personal', aud: 'plugin-google-client' } });
  const unknown = await api('POST', '/v1/auth/google', { body: { idToken: ok.json.idToken } });
  check('google sign-in: unknown email is 404 ACCOUNT_NOT_FOUND (or already registered on a re-run)', unknown.status === 404 || unknown.json?.accessToken, unknown.text);
  const wrongAud = await http('POST', `${L.SOCIAL}/__admin/google/id-token`, { body: { personaId: 'c_personal', aud: 'someone-elses-client' } });
  const bad = await api('POST', '/v1/auth/google', { body: { idToken: wrongAud.json.idToken } });
  check('google sign-in: token for another audience is rejected', bad.status === 401, bad.text);
  const tampered = await api('POST', '/v1/auth/google', { body: { idToken: `${ok.json.idToken.slice(0, -4)}AAAA` } });
  check('google sign-in: tampered signature is rejected', tampered.status === 401, tampered.text);
  const phone = `9${String(Date.now()).slice(-9)}`;
  const signup = await api('POST', '/v1/auth/creator/signup', { body: { name: 'Personal Account', instagram: 'just.a.personal', email: 'just.a.personal@example.com', whatsapp: phone, yearsExperience: 1 } });
  if (signup.status === 409) {
    check('google sign-in: persona creator already registered (re-run)', true);
  } else {
    check('google sign-in: creator signup sends WhatsApp OTP', signup.status < 300 && signup.json?.otpId, signup.text);
    const otp = await http('GET', `${L.MSG}/__admin/otp/latest?to=91${phone}&wait=8s`);
    const code = otp.json?.otp;
    check('google sign-in: OTP visible in messaging emulator inbox', code, otp.text);
    const ver = await api('POST', '/v1/auth/otp/verify', { body: { otpId: signup.json.otpId, code } });
    check('google sign-in: signup verified, session issued', ver.json?.accessToken && ver.json.isNewUser === true, ver.text);
  }
  const login = await api('POST', '/v1/auth/google', { body: { idToken: ok.json.idToken } });
  check('google sign-in: emulator-issued idToken signs in the matching creator', login.status < 300 && login.json?.accessToken && login.json.user, login.text);
  const again = await api('POST', '/v1/auth/google', { body: { idToken: (await http('POST', `${L.SOCIAL}/__admin/google/id-token`, { body: { personaId: 'c_personal', aud: 'plugin-google-client' } })).json.idToken } });
  check('google sign-in: second sign-in via googleSub works', again.status < 300 && again.json?.accessToken, again.text);
};

flows.metaWebhooks = async () => {
  const t = await L.creatorLoginEmail('rohitplays@velvet-demo.test');
  const r = await connectSocial(t, 'instagram', 'c_03');
  check('meta webhooks: instagram account connected first', r.ok, JSON.stringify(r.cb));
  const bad = await http('POST', `${L.SOCIAL}/__admin/webhooks/meta/deauthorize`, { body: { personaId: 'c_03', variant: 'bad_signature' } });
  const still = await api('GET', '/v1/creator/socials', { token: t });
  check('meta webhooks: bad signature deauthorize rejected (400) and account stays', JSON.stringify(bad.json).includes('400') && (still.json ?? []).find((x) => x.platform === 'instagram')?.connected, JSON.stringify(bad.json).slice(0, 300));
  const good = await http('POST', `${L.SOCIAL}/__admin/webhooks/meta/deauthorize`, { body: { personaId: 'c_03', variant: 'valid' } });
  check('meta webhooks: valid deauthorize accepted', JSON.stringify(good.json).includes('200'), JSON.stringify(good.json).slice(0, 300));
  const gone = await api('GET', '/v1/creator/socials', { token: t });
  const igRow = (gone.json ?? []).find((x) => x.platform === 'instagram');
  check('meta webhooks: deauthorize disconnects the instagram account', !igRow || igRow.connected === false || igRow.status !== 'active', gone.text);
  const del = await http('POST', `${L.SOCIAL}/__admin/webhooks/meta/delete`, { body: { personaId: 'c_03', variant: 'valid' } });
  check('meta webhooks: valid data-deletion accepted with confirmation code', JSON.stringify(del.json).includes('confirmation_code'), JSON.stringify(del.json).slice(0, 300));
  const code = /confirmation_code\\?":\\?"([a-f0-9]+)/.exec(JSON.stringify(del.json))?.[1];
  if (code) {
    const st = await api('GET', `/v1/webhooks/meta/data-deletion/status?code=${code}`);
    check('meta webhooks: data-deletion status endpoint answers', st.status === 200, st.text);
  }
  const expired = await http('POST', `${L.SOCIAL}/__admin/webhooks/meta/delete`, { body: { personaId: 'c_03', variant: 'expired' } });
  check('meta webhooks: expired data-deletion request rejected', JSON.stringify(expired.json).includes('400'), JSON.stringify(expired.json).slice(0, 300));
};

const kycDoc = (overview, type) => overview?.docs?.find((d) => d.type === type);

const kycRun = async (provider, email, name, pan, gstin, bank) => {
  for (const cap of ['kyc_pan', 'kyc_gstin', 'bank_verification']) if (!(await setProvider(cap, provider))) return;
  const t = await L.creatorLoginEmail(email);
  const panRes = await api('PUT', '/v1/creator/kyc/pan', { token: t, body: { pan, nameOnPan: name } });
  const panDoc = kycDoc(panRes.json, 'pan');
  check(`kyc ${provider}: PAN verified through Secure ID / provider`, panRes.status === 200 && ['verified', 'pending'].includes(panDoc?.status) && panDoc.last4 === pan.slice(-4), panRes.text);
  const gstRes = await api('PUT', '/v1/creator/kyc/gst', { token: t, body: { gstin } });
  check(`kyc ${provider}: GSTIN verified`, gstRes.status === 200 && kycDoc(gstRes.json, 'gst')?.status === 'verified', gstRes.text);
  const bankRes = await api('PUT', '/v1/creator/kyc/bank', { token: t, body: { holderName: name, accountNumber: bank.account, ifsc: bank.ifsc } });
  const bankDoc = kycDoc(bankRes.json, 'bank_account');
  check(`kyc ${provider}: bank account penny-drop result recorded`, bankRes.status === 200 && ['verified', 'pending'].includes(bankDoc?.status), bankRes.text);
  const last = await api('GET', '/v1/creator/kyc', { token: t });
  check(`kyc ${provider}: overview never exposes full PAN or account number`, !JSON.stringify(last.json).includes(pan) && !JSON.stringify(last.json).includes(bank.account), last.text);
  return { token: t, bankDoc };
};

flows.kycCashfree = async () => {
  const r = await kycRun('cashfree', 'priyareads@velvet-demo.test', 'Priya Bansal', 'ABCPV1234D', '29AAICP2912R1ZR', { account: '388108022658', ifsc: 'ICIC0000009' });
  if (!r) return;
  const bad = await api('PUT', '/v1/creator/kyc/pan', { token: r.token, body: { pan: 'DEFPV0126D', nameOnPan: 'Priya Bansal' } });
  check('kyc cashfree: invalid PAN is rejected', kycDoc(bad.json, 'pan')?.status === 'rejected', bad.text);
  const back = await api('PUT', '/v1/creator/kyc/pan', { token: r.token, body: { pan: 'ABCPV1234D', nameOnPan: 'Priya Bansal' } });
  check('kyc cashfree: valid PAN can be resubmitted after rejection', ['verified', 'pending'].includes(kycDoc(back.json, 'pan')?.status), back.text);
  const emit = async (variant) =>
    http('POST', `${L.PAYADMIN}/_admin/webhooks/emit`, { body: { channel: 'kyc_cashfree', event: 'BANK_ACCOUNT_VERIFICATION', payload: { data: { reference_id: 'flow-ref', account_status: 'VALID' } }, faults: variant ? [variant] : [] } });
  await emit('bad_signature');
  await sleep(1000);
  await emit(null);
  await sleep(1500);
  const hooks = (await http('GET', `${L.PAYADMIN}/_admin/webhooks`)).json?.data ?? [];
  const kycHooks = hooks.filter((w) => w.channel === 'kyc_cashfree');
  check('kyc cashfree: webhook with bad signature rejected (401)', kycHooks.some((w) => w.faults?.includes('bad_signature') && w.lastStatus === 401), JSON.stringify(kycHooks.map((w) => [w.faults, w.lastStatus])));
  check('kyc cashfree: signed webhook accepted (2xx)', kycHooks.some((w) => !w.faults?.includes('bad_signature') && w.lastStatus >= 200 && w.lastStatus < 300), JSON.stringify(kycHooks.map((w) => [w.faults, w.lastStatus])));
};

const kycVendorWebhook = async (vendor, secret) => {
  const body = JSON.stringify({ type: 'bank_verification', data: { reference_id: 'unknown-ref', account_status: 'VALID' } });
  const sign = (b) => createHmac('sha256', secret).update(b).digest('hex');
  const good = await http('POST', `${L.API}/v1/webhooks/kyc/${vendor}`, { raw: body, headers: { 'content-type': 'application/json', 'x-kyc-signature': sign(body), 'x-idempotency-key': `flow-${vendor}-${Date.now()}` } });
  check(`kyc ${vendor}: correctly signed webhook accepted`, good.status < 300, good.text);
  const bad = await http('POST', `${L.API}/v1/webhooks/kyc/${vendor}`, { raw: body, headers: { 'content-type': 'application/json', 'x-kyc-signature': sign(`${body} `) } });
  check(`kyc ${vendor}: wrong signature rejected`, bad.status === 401, bad.text);
  const none = await http('POST', `${L.API}/v1/webhooks/kyc/${vendor}`, { raw: body, headers: { 'content-type': 'application/json' } });
  check(`kyc ${vendor}: missing signature rejected`, none.status === 401, none.text);
};

const kycAsync = async (provider, email, name, pan, gstin, secret, account) => {
  const r = await kycRun(provider, email, name, pan, gstin, { account, ifsc: 'HDFC0001234' });
  if (!r) return;
  check(`kyc ${provider}: account ending 2222 starts pending`, r.bankDoc?.status === 'pending', JSON.stringify(r.bankDoc));
  const settled = await waitFor(async () => {
    const o = await api('GET', '/v1/creator/kyc', { token: r.token });
    const d = kycDoc(o.json, 'bank_account');
    return d?.status === 'verified' || /does not match/.test(d?.rejectReason ?? '') ? d : null;
  }, 30_000, 1500);
  check(`kyc ${provider}: emulator callback settles the pending bank check (signed webhook; verified or routed to name-mismatch review)`, settled, 'bank doc still pending');
  await kycVendorWebhook(provider, secret);
};

flows.kycSignzy = async () => kycAsync('signzy', 'arjunstyles@velvet-demo.test', 'Arjun Kapoor', 'BCDPE2345F', '05BBICP2912R1ZR', process.env.SIGNZY_WEBHOOK_SECRET ?? 'local-kyc-webhook-secret', '5550012222');
flows.kycIdfy = async () => kycAsync('idfy', 'vaishnaviglows@velvet-demo.test', 'Vaishnavi Varma', 'CDEPF3456G', '29AAICP2912R1ZR', process.env.IDFY_WEBHOOK_SECRET ?? 'local-kyc-webhook-secret', '6660012222');

flows.push = async () => {
  const PUSH = process.env.PUSH ?? 'http://localhost:4710';
  const token = `flow-device-${Date.now()}-nehaglows-fcm-token`;
  const t = await L.creatorLoginEmail('nehaglows@velvet-demo.test');
  const reg = await api('POST', '/v1/me/devices', { token: t, body: { token, platform: 'android' } });
  check('push: device token registered', reg.status === 200, reg.text);
  const apps = await api('GET', '/v1/creator/applications?pageSize=50', { token: t });
  const candidates = (apps.json?.data ?? []).filter((a) => ['applied', 'under_review'].includes(a.status));
  const admin = await L.adminLogin();
  let triggered = false;
  let last = null;
  for (const target of candidates) {
    last = await api('POST', `/v1/admin/applications/${target.id}/shortlist`, { token: admin.token, body: {} });
    if (last.status === 200) {
      triggered = true;
      break;
    }
  }
  for (const target of candidates) {
    if (triggered) break;
    last = await api('POST', `/v1/admin/applications/${target.id}/reject`, { token: admin.token, body: { reason: 'flow check' } });
    triggered = last.status === 200;
  }
  if (candidates.length) check('push: admin decides on an application (creator notification)', triggered, last?.text);
  else check('push: no applied/under_review application left (re-run); using notification already created', true);
  const msg = await waitFor(async () => {
    const r = await http('GET', `${PUSH}/__admin/messages?token=${encodeURIComponent(token)}`);
    const rows = r.json?.items ?? r.json?.data ?? [];
    return rows.length ? rows : null;
  }, triggered ? 20_000 : 2_000);
  check('push: FCM emulator received the message for the registered token', msg || !triggered, 'no message');
  if (msg) {
    const raw = JSON.stringify(msg[0]);
    check('push: message carries title and deep link', /(shortlisted|application update)/i.test(raw) && /applications\//.test(raw), raw.slice(0, 300));
  }
  const inbox = await api('GET', '/v1/notifications?pageSize=10', { token: t });
  const items = inbox.json?.data ?? [];
  check('push: notification visible in the creator inbox', items.some((n) => /(shortlisted|application update)/i.test(n.title ?? '')), inbox.text);
  const del = await api('DELETE', '/v1/me/devices', { token: t, body: { token } });
  check('push: device token removed', del.status === 200, del.text);
};

flows.messaging = async () => {
  const phone = `9${String(Date.now()).slice(-5)}1002`;
  L.resetRateLimits();
  const signup = await api('POST', '/v1/auth/creator/signup', { body: { name: 'Fallback Check', instagram: `flowfallback${Date.now().toString(36)}`, email: `fallback${Date.now()}@example.com`, whatsapp: phone, yearsExperience: 1 } });
  check('messaging: signup to a number not on WhatsApp accepted', signup.status < 300 && signup.json?.otpId, signup.text);
  const otp = await http('GET', `${L.MSG}/__admin/otp/latest?to=91${phone}&wait=10s`);
  check('messaging: OTP delivered via SMS fallback when WhatsApp is unavailable', otp.json?.otp && otp.json.channel === 'sms', otp.text);
  if (otp.json?.otp) {
    const ver = await api('POST', '/v1/auth/otp/verify', { body: { otpId: signup.json.otpId, code: otp.json.otp } });
    check('messaging: fallback OTP verifies and creates the account', ver.json?.accessToken, ver.text);
  }
  const normal = `9${String(Date.now()).slice(-9)}`;
  const s2 = await api('POST', '/v1/auth/creator/signup', { body: { name: 'Whatsapp Check', instagram: `flowwa${Date.now().toString(36)}`, email: `wa${Date.now()}@example.com`, whatsapp: normal, yearsExperience: 1 } });
  const o2 = await http('GET', `${L.MSG}/__admin/otp/latest?to=91${normal}&wait=10s`);
  check('messaging: normal number gets the OTP on WhatsApp', s2.status < 300 && o2.json?.channel === 'whatsapp', o2.text);
  const msgs = await http('GET', `${L.MSG}/__admin/messages?to=91${normal}`);
  const first = (msgs.json?.items ?? msgs.json?.data ?? [])[0];
  check('messaging: emulator message log holds the send', first, msgs.text.slice(0, 200));
  if (first?.id !== undefined) {
    const dlr = await http('POST', `${L.MSG}/__admin/messages/${first.id}/status`, { body: { status: 'delivered' } });
    check('messaging: forced delivery receipt posted to the backend webhook base (backend has no DLR route, expect 404 and no crash)', dlr.status < 500, dlr.text.slice(0, 300));
    const health = await http('GET', `${L.API}/health`);
    check('messaging: API still healthy after receipt', health.status === 200, health.text);
  }
};

const run = async () => {
  for (const [name, fn] of Object.entries(flows)) {
    if (!want(name)) continue;
    console.log(`\n== ${name}`);
    try {
      await fn();
    } catch (e) {
      check(`${name}: completed without error`, false, e?.stack ?? e);
    }
  }
  process.exit(L.summary() ? 1 : 0);
};
await run();
