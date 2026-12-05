import assert from 'node:assert/strict';
import { createHmac, createPublicKey, createVerify } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { expectRefusal, freePortRange, http, rawGet, spawnNode, startSink, waitFor, type Service, type Sink } from './harness.ts';

const IG_ID = 'plugin-ig-app';
const IG_SECRET = 'plugin-ig-secret';
const G_ID = 'plugin-google-client';
const G_SECRET = 'plugin-google-secret';
const YT_KEY = 'plugin-yt-key';
const HOUSE_TOKEN = 'EAAVelvetPluginHouseLongLivedToken';
const REDIRECT = 'http://localhost:8080/v1/intel/oauth/callback';

function parseSignedRequest(signed: string, secret: string): { ok: boolean; data: Record<string, unknown> } {
  const [sig, payload] = signed.split('.', 2);
  const expected = createHmac('sha256', secret).update(payload as string).digest();
  const data = JSON.parse(Buffer.from(payload as string, 'base64url').toString('utf8')) as Record<string, unknown>;
  return { ok: Buffer.from(sig as string, 'base64url').equals(expected), data };
}

function verifyJwt(token: string, jwks: { keys: Array<Record<string, string>> }): { header: Record<string, string>; payload: Record<string, any>; ok: boolean } {
  const [h, p, s] = token.split('.') as [string, string, string];
  const header = JSON.parse(Buffer.from(h, 'base64url').toString()) as Record<string, string>;
  const payload = JSON.parse(Buffer.from(p, 'base64url').toString()) as Record<string, any>;
  const jwk = jwks.keys.find((k) => k.kid === header.kid);
  if (!jwk) return { header, payload, ok: false };
  const key = createPublicKey({ key: jwk as any, format: 'jwk' });
  const ok = createVerify('RSA-SHA256').update(`${h}.${p}`).verify(key, Buffer.from(s, 'base64url'));
  return { header, payload, ok };
}

describe('social emulator', () => {
  let svc: Service;
  let sink: Sink;
  let base: number;
  const url = (offset: number, path: string) => `http://127.0.0.1:${base + offset}${path}`;
  const admin = (path: string) => url(0, path);

  before(async () => {
    sink = await startSink();
    base = await freePortRange(9);
    svc = spawnNode({
      cwd: 'social',
      args: ['src/index.ts'],
      env: {
        APP_ENV: 'local',
        SOCIAL_PORT_BASE: String(base),
        SOCIAL_BIND: '127.0.0.1',
        SOCIAL_STATE: 'memory',
        SOCIAL_BACKEND_WEBHOOK_BASE: `${sink.base}/v1/webhooks`,
        SOCIAL_GOOGLE_UPSTREAM_JWKS: '',
      },
    });
    await waitFor(admin('/healthz'), 30000);
  });

  after(async () => {
    await svc.stop();
    await sink.close();
  });

  it('refuses to start unless APP_ENV is local or test', async () => {
    const b = await freePortRange(9);
    for (const appEnv of ['prod', '']) {
      const r = await expectRefusal('social', ['src/index.ts'], { APP_ENV: appEnv, SOCIAL_PORT_BASE: String(b), SOCIAL_STATE: 'memory' });
      assert.equal(r.code, 78, r.logs.slice(0, 300));
    }
  });

  it('selects the virtual host by Host header before the listening port', async () => {
    const byHost = await rawGet(base + 3, '/oauth2/v3/certs', 'www.googleapis.com');
    assert.equal(byHost.status, 200);
    assert.ok(JSON.parse(byHost.body).keys.length >= 1);
    const byPort = await rawGet(base + 7, '/oauth2/v3/certs', `127.0.0.1:${base + 7}`);
    assert.equal(byPort.status, 200);
  });

  describe('instagram login', () => {
    let shortToken = '';
    let longToken = '';
    let userId = '';
    it('consent page -> code -> short token -> long token -> refresh', async () => {
      const q = new URLSearchParams({ client_id: IG_ID, redirect_uri: REDIRECT, response_type: 'code', scope: 'instagram_business_basic,instagram_business_manage_insights', state: 'st1', enable_fb_login: '0', force_reauth: 'true' });
      const page = await http(url(1, `/oauth/authorize?${q}`));
      assert.equal(page.status, 200);
      assert.match(page.text, /name="persona" value="c_01"/);
      const bad = await http(url(1, `/oauth/authorize?${new URLSearchParams({ client_id: 'nope', redirect_uri: REDIRECT, response_type: 'code', scope: 'instagram_business_basic' })}`));
      assert.ok(bad.status >= 400);
      const consent = await http(url(1, '/oauth/authorize/consent'), { form: { client_id: IG_ID, redirect_uri: REDIRECT, response_type: 'code', scope: 'instagram_business_basic,instagram_business_manage_insights', state: 'st1', persona: 'c_01', decision: 'allow', granted: ['instagram_business_basic', 'instagram_business_manage_insights'] }, redirect: 'manual' });
      assert.equal(consent.status, 302);
      const loc = new URL(consent.headers.get('location') as string);
      assert.equal(loc.origin + loc.pathname, REDIRECT);
      assert.equal(loc.searchParams.get('state'), 'st1');
      const code = loc.searchParams.get('code') as string;
      assert.ok(code);
      const ex = await http(url(2, '/oauth/access_token'), { form: { client_id: IG_ID, client_secret: IG_SECRET, grant_type: 'authorization_code', redirect_uri: REDIRECT, code: `${code}#_` } });
      assert.equal(ex.status, 200, ex.text);
      shortToken = ex.json.data[0].access_token;
      userId = String(ex.json.data[0].user_id);
      assert.ok(shortToken);
      const reuse = await http(url(2, '/oauth/access_token'), { form: { client_id: IG_ID, client_secret: IG_SECRET, grant_type: 'authorization_code', redirect_uri: REDIRECT, code } });
      assert.equal(reuse.status, 400);
      assert.ok(reuse.json.error_message);
      const wrongSecret = await http(url(2, '/oauth/access_token'), { form: { client_id: IG_ID, client_secret: 'nope', grant_type: 'authorization_code', redirect_uri: REDIRECT, code } });
      assert.ok(wrongSecret.status >= 400);
      const lt = await http(url(3, `/access_token?${new URLSearchParams({ grant_type: 'ig_exchange_token', client_secret: IG_SECRET, access_token: shortToken })}`));
      assert.equal(lt.status, 200, lt.text);
      longToken = lt.json.access_token;
      assert.ok(longToken);
      assert.ok(lt.json.expires_in >= 5000000);
      const early = await http(url(3, `/refresh_access_token?${new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: longToken })}`));
      assert.ok(early.status === 400 || early.status === 200, early.text);
    });

    it('/me, /me/media and media insights with Graph error envelopes', async () => {
      const me = await http(url(3, `/v23.0/me?${new URLSearchParams({ fields: 'user_id,id,username,name,account_type,profile_picture_url,followers_count,follows_count,media_count', access_token: longToken })}`));
      assert.equal(me.status, 200, me.text);
      assert.equal(String(me.json.user_id), userId);
      assert.equal(me.json.username, 'aaravshoots');
      assert.equal(typeof me.json.followers_count, 'number');
      const media = await http(url(3, `/v23.0/me/media?${new URLSearchParams({ fields: 'id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count,thumbnail_url', limit: '5', access_token: longToken })}`));
      assert.equal(media.status, 200, media.text);
      assert.equal(media.json.data.length, 5);
      assert.ok(media.json.paging.next);
      const id = media.json.data[0].id;
      const ins = await http(url(3, `/v23.0/${id}/insights?${new URLSearchParams({ metric: 'reach,likes,comments,saved,shares', access_token: longToken })}`));
      assert.equal(ins.status, 200, ins.text);
      assert.ok(ins.json.data.length >= 1);
      const deprecated = await http(url(3, `/v23.0/${id}/insights?${new URLSearchParams({ metric: 'impressions', access_token: longToken })}`));
      assert.equal(deprecated.status, 400);
      assert.equal(deprecated.json.error.code, 100);
      const noToken = await http(url(3, '/v23.0/me?fields=id'));
      assert.equal(noToken.status, 400);
      assert.equal(noToken.json.error.code, 2500);
      const junk = await http(url(3, '/v23.0/me?fields=id&access_token=IGAAjunk'));
      assert.equal(junk.json.error.code, 190);
      const badFields = await http(url(3, `/v23.0/me?${new URLSearchParams({ fields: 'nonsense_field', access_token: longToken })}`));
      assert.equal(badFields.json.error.code, 100);
    });

    it('revoked-token scenario surfaces error 190 / 460', async () => {
      const act = await http(admin('/__admin/scenarios'), { json: { preset: 'ig.token_revoked', scope: { token: longToken } } });
      assert.equal(act.status, 201, act.text);
      const r = await http(url(3, `/v23.0/me?fields=id&access_token=${longToken}`));
      assert.equal(r.json.error.code, 190);
      assert.equal(r.json.error.error_subcode, 460);
      const clear = await http(admin('/__admin/scenarios'), { method: 'DELETE' });
      assert.equal(clear.status, 200);
      const ok = await http(url(3, `/v23.0/me?fields=id&access_token=${longToken}`));
      assert.equal(ok.status, 200);
    });
  });

  describe('facebook graph', () => {
    it('hashtag search is capped at 30 unique tags per rolling 7 days and replays do not count', async () => {
      const personas = await http(admin('/__admin/personas?kind=house'));
      const house = personas.json.data[0];
      assert.ok(house, 'house persona');
      await http(admin(`/__admin/hashtags/${house.id}`), { method: 'DELETE' });
      const search = (tag: string) => http(url(4, `/v23.0/ig_hashtag_search?${new URLSearchParams({ user_id: house.igUserId, q: tag, access_token: HOUSE_TOKEN })}`));
      for (let i = 0; i < 30; i++) {
        const r = await search(`captag${i}`);
        assert.equal(r.status, 200, `tag ${i}: ${r.text}`);
        assert.ok(r.json.data[0].id);
      }
      const replay = await search('captag0');
      assert.equal(replay.status, 200);
      const over = await search('captagoverflow');
      assert.equal(over.status, 400);
      assert.equal(over.json.error.code, 24);
      const tagId = replay.json.data[0].id;
      const top = await http(url(4, `/v23.0/${tagId}/top_media?${new URLSearchParams({ user_id: house.igUserId, fields: 'id,caption,media_type,comments_count,like_count,permalink,timestamp', limit: '50', access_token: HOUSE_TOKEN })}`));
      assert.equal(top.status, 200, top.text);
      assert.ok(Array.isArray(top.json.data));
      const usage = replay.headers.get('x-app-usage');
      assert.ok(usage === null || JSON.parse(usage).call_count >= 0);
    });
  });

  describe('meta signed_request webhooks', () => {
    for (const [variant, valid] of [['valid', true], ['bad_signature', false]] as const) {
      it(`deauthorize ${variant}`, async () => {
        const before = sink.hits.length;
        const r = await http(admin('/__admin/webhooks/meta/deauthorize'), { json: { personaId: 'c_02', variant } });
        assert.equal(r.status, 200, r.text);
        const hit = await sink.waitFor((c) => sink.hits.indexOf(c) >= before && c.url.startsWith('/v1/webhooks/meta/deauthorize'));
        const signed = new URLSearchParams(hit.body).get('signed_request') as string;
        assert.ok(signed);
        const parsed = parseSignedRequest(signed, IG_SECRET);
        assert.equal(parsed.ok, valid);
        assert.equal(parsed.data.algorithm, 'HMAC-SHA256');
        assert.ok(parsed.data.user_id);
      });
    }
    it('data deletion', async () => {
      const before = sink.hits.length;
      const r = await http(admin('/__admin/webhooks/meta/delete'), { json: { personaId: 'c_03', variant: 'valid' } });
      assert.equal(r.status, 200, r.text);
      const hit = await sink.waitFor((c) => sink.hits.indexOf(c) >= before && c.url.startsWith('/v1/webhooks/meta/data-deletion'));
      assert.equal(parseSignedRequest(new URLSearchParams(hit.body).get('signed_request') as string, IG_SECRET).ok, true);
    });
  });

  describe('google oauth, oidc and youtube', () => {
    let access = '';
    let refresh = '';
    let idToken = '';
    let channelId = '';

    it('consent -> code -> token with refresh_token and RS256 idToken verifiable against /oauth2/v3/certs', async () => {
      const scope = 'openid email profile https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly';
      const form = { client_id: G_ID, redirect_uri: REDIRECT, response_type: 'code', scope, state: 'gs1', access_type: 'offline', prompt: 'consent', persona: 'c_01', decision: 'allow', granted: ['openid', 'email', 'profile', 'https://www.googleapis.com/auth/youtube.readonly', 'https://www.googleapis.com/auth/yt-analytics.readonly'] };
      const consent = await http(url(5, '/signin/oauth/consent'), { form, redirect: 'manual' });
      assert.equal(consent.status, 302, consent.text.slice(0, 300));
      const loc = new URL(consent.headers.get('location') as string);
      const code = loc.searchParams.get('code') as string;
      assert.ok(code);
      assert.equal(loc.searchParams.get('state'), 'gs1');
      const tok = await http(url(6, '/token'), { form: { grant_type: 'authorization_code', code, client_id: G_ID, client_secret: G_SECRET, redirect_uri: REDIRECT } });
      assert.equal(tok.status, 200, tok.text);
      access = tok.json.access_token;
      refresh = tok.json.refresh_token;
      idToken = tok.json.id_token;
      assert.ok(access && refresh && idToken);
      assert.equal(tok.json.token_type, 'Bearer');
      const jwks = await http(url(7, '/oauth2/v3/certs'));
      assert.equal(jwks.status, 200);
      const v = verifyJwt(idToken, jwks.json);
      assert.equal(v.ok, true);
      assert.equal(v.header.alg, 'RS256');
      assert.equal(v.payload.iss, 'https://accounts.google.com');
      assert.equal(v.payload.aud, G_ID);
      assert.ok(v.payload.sub);
      assert.ok(v.payload.email);
      assert.ok(v.payload.exp * 1000 > Date.now());
      const info = await http(url(7, '/oauth2/v3/userinfo'), { headers: { authorization: `Bearer ${access}` } });
      assert.equal(info.status, 200, info.text);
      assert.equal(info.json.sub, v.payload.sub);
      const again = await http(url(6, '/token'), { form: { grant_type: 'authorization_code', code, client_id: G_ID, client_secret: G_SECRET, redirect_uri: REDIRECT } });
      assert.equal(again.status, 400);
      assert.equal(again.json.error, 'invalid_grant');
    });

    it('refresh_token grant, wrong secret and invalid_grant scenario', async () => {
      const ok = await http(url(6, '/token'), { form: { grant_type: 'refresh_token', refresh_token: refresh, client_id: G_ID, client_secret: G_SECRET } });
      assert.equal(ok.status, 200, ok.text);
      assert.ok(ok.json.access_token);
      access = ok.json.access_token;
      const bad = await http(url(6, '/token'), { form: { grant_type: 'refresh_token', refresh_token: refresh, client_id: G_ID, client_secret: 'wrong' } });
      assert.equal(bad.status, 401);
      assert.equal(bad.json.error, 'invalid_client');
      await http(admin('/__admin/scenarios'), { json: { preset: 'google.invalid_grant' } });
      const dead = await http(url(6, '/token'), { form: { grant_type: 'refresh_token', refresh_token: refresh, client_id: G_ID, client_secret: G_SECRET } });
      assert.equal(dead.status, 400);
      assert.equal(dead.json.error, 'invalid_grant');
      await http(admin('/__admin/scenarios'), { method: 'DELETE' });
    });

    it('admin-minted idToken for native Sign-In verifies against the same JWKS', async () => {
      const mint = await http(admin('/__admin/google/id-token'), { json: { personaId: 'c_04', aud: G_ID } });
      assert.equal(mint.status, 200, mint.text);
      const token = mint.json.idToken ?? mint.json.id_token;
      const jwks = await http(url(7, '/oauth2/v3/certs'));
      const v = verifyJwt(token, jwks.json);
      assert.equal(v.ok, true);
      assert.equal(v.payload.aud, G_ID);
    });

    it('youtube channels (mine, bearer), videos, analytics and key enforcement', async () => {
      const mine = await http(url(7, `/youtube/v3/channels?${new URLSearchParams({ part: 'snippet,statistics,contentDetails', mine: 'true' })}`), { headers: { authorization: `Bearer ${access}` } });
      assert.equal(mine.status, 200, mine.text);
      const ch = mine.json.items[0];
      channelId = ch.id;
      assert.match(channelId, /^UC/);
      assert.equal(typeof ch.statistics.viewCount, 'string');
      const noKey = await http(url(7, `/youtube/v3/channels?${new URLSearchParams({ part: 'snippet', id: channelId })}`));
      assert.equal(noKey.status, 403);
      const withKey = await http(url(7, `/youtube/v3/channels?${new URLSearchParams({ part: 'snippet,statistics', id: channelId, key: YT_KEY })}`));
      assert.equal(withKey.status, 200, withKey.text);
      assert.equal(withKey.json.items[0].id, channelId);
      const playlist = ch.contentDetails.relatedPlaylists.uploads;
      const items = await http(url(7, `/youtube/v3/playlistItems?${new URLSearchParams({ part: 'contentDetails', playlistId: playlist, maxResults: '5', key: YT_KEY })}`));
      assert.equal(items.status, 200, items.text);
      const ids = items.json.items.map((i: any) => i.contentDetails.videoId);
      assert.ok(ids.length > 0);
      const videos = await http(url(7, `/youtube/v3/videos?${new URLSearchParams({ part: 'snippet,statistics,contentDetails', id: ids.join(','), key: YT_KEY })}`));
      assert.equal(videos.status, 200, videos.text);
      assert.equal(videos.json.items.length, ids.length);
      assert.equal(typeof videos.json.items[0].statistics.viewCount, 'string');
      const rep = await http(url(8, `/v2/reports?${new URLSearchParams({ ids: 'channel==MINE', startDate: '2026-10-01', endDate: '2026-11-01', metrics: 'views,estimatedMinutesWatched,subscribersGained', dimensions: 'day', sort: 'day' })}`), { headers: { authorization: `Bearer ${access}` } });
      assert.equal(rep.status, 200, rep.text);
      assert.ok(rep.json.columnHeaders.length >= 2);
      assert.ok(rep.json.rows.length > 0);
      const unauth = await http(url(8, '/v2/reports?ids=channel==MINE&metrics=views&startDate=2026-10-01&endDate=2026-11-01'));
      assert.ok(unauth.status === 401 || unauth.status === 403);
    });

    it('youtube quota accounting and quota_exceeded scenario', async () => {
      const q = await http(admin('/__admin/quota'));
      assert.equal(q.status, 200);
      await http(admin('/__admin/scenarios'), { json: { preset: 'yt.quota_exceeded' } });
      const r = await http(url(7, `/youtube/v3/channels?${new URLSearchParams({ part: 'snippet', id: channelId, key: YT_KEY })}`));
      assert.equal(r.status, 403);
      assert.equal(r.json.error.errors[0].reason, 'quotaExceeded');
      await http(admin('/__admin/scenarios'), { method: 'DELETE' });
    });

    it('revoke invalidates the token', async () => {
      const r = await http(url(6, '/revoke'), { form: { token: refresh } });
      assert.equal(r.status, 200, r.text);
      const dead = await http(url(6, '/token'), { form: { grant_type: 'refresh_token', refresh_token: refresh, client_id: G_ID, client_secret: G_SECRET } });
      assert.equal(dead.status, 400);
    });
  });

  describe('admin', () => {
    it('snapshot and restore round-trip persona edits; reset returns to seed', async () => {
      const before = (await http(admin('/__admin/personas/c_05'))).json;
      const snap = await http(admin('/__admin/snapshot'));
      assert.equal(snap.status, 200);
      const patched = await http(admin('/__admin/personas/c_05'), { method: 'PATCH', json: { followers: 123456 } });
      assert.equal(patched.status, 200, patched.text);
      const mid = (await http(admin('/__admin/personas/c_05'))).json;
      assert.notEqual(JSON.stringify(mid.followers ?? mid.data?.followers), JSON.stringify(before.followers ?? before.data?.followers));
      const restore = await http(admin('/__admin/restore'), { json: snap.json });
      assert.equal(restore.status, 200, restore.text);
      const after = (await http(admin('/__admin/personas/c_05'))).json;
      assert.equal(JSON.stringify(after.followers ?? after.data?.followers), JSON.stringify(before.followers ?? before.data?.followers));
      const reset = await http(admin('/__admin/reset'), { method: 'POST' });
      assert.equal(reset.status, 200, reset.text);
    });

    it('virtual clock advance', async () => {
      const before = (await http(admin('/__admin/clock'))).json;
      const adv = await http(admin('/__admin/clock'), { json: { advance: '6h' } });
      assert.equal(adv.status, 200, adv.text);
      const after = (await http(admin('/__admin/clock'))).json;
      assert.ok(after.nowMs - before.nowMs >= 6 * 3600 * 1000);
      await http(admin('/__admin/clock'), { json: { reset: true } });
    });

    it('request log records vhost traffic', async () => {
      const log = await http(admin('/__admin/requests?limit=5'));
      assert.equal(log.status, 200);
      assert.ok((log.json.data ?? log.json.items ?? []).length > 0);
    });
  });
});
