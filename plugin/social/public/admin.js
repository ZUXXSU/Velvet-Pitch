const view = document.getElementById('view');
const toastEl = document.getElementById('toast');
const clockPill = document.getElementById('clockPill');

const state = {
  tab: 'personas',
  overview: null,
  personas: [],
  kind: 'creator',
  search: '',
  selected: null,
  detail: null,
  media: [],
  videos: [],
  requests: [],
  reqFilter: { vhost: '', status: '', q: '', personaId: '' },
  autoRefresh: true,
  openReq: null,
  scenarios: { active: [], presets: [] },
  webhooks: [],
  tokens: [],
  quota: [],
};

const esc = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const fmt = (n) => {
  const x = Number(n) || 0;
  if (x >= 1e6) return `${(x / 1e6).toFixed(x >= 1e7 ? 0 : 1)}M`;
  if (x >= 1e3) return `${(x / 1e3).toFixed(x >= 1e5 ? 0 : 1)}K`;
  return String(Math.round(x));
};

const when = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');

function toast(msg, error = false) {
  toastEl.textContent = msg;
  toastEl.className = `toast${error ? ' error' : ''}`;
  toastEl.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2600);
}

async function api(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: body !== undefined ? { 'content-type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) throw new Error(data?.error?.message ?? `HTTP ${res.status}`);
  return data;
}

async function run(fn, okMsg) {
  try {
    const r = await fn();
    if (okMsg) toast(okMsg);
    return r;
  } catch (e) {
    toast(e.message, true);
    return null;
  }
}

function copy(text) {
  navigator.clipboard?.writeText(text).then(
    () => toast('Copied'),
    () => toast('Copy failed', true),
  );
}

function spark(points) {
  if (!points || points.length < 2) return '';
  const max = Math.max(1, ...points.map((p) => p.views));
  const w = 200;
  const h = 42;
  const xy = points.map((p, i) => [(i / (points.length - 1)) * w, h - (p.views / max) * (h - 4) - 2]);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${w},${h} L0,${h} Z`;
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><path class="area" d="${area}"></path><path d="${line}"></path></svg>`;
}

async function refreshClock() {
  try {
    const c = await api('GET', '/__admin/clock');
    clockPill.textContent = `◷ ${when(c.now)} · ×${c.scale}`;
  } catch {
    clockPill.textContent = 'offline';
  }
}

function setTab(tab) {
  state.tab = tab;
  document.querySelectorAll('.floating-nav button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  try {
    localStorage.setItem('social.tab', tab);
  } catch {}
  render();
}

async function render() {
  const t = state.tab;
  if (t === 'overview') return renderOverview();
  if (t === 'personas') return renderPersonas();
  if (t === 'scenarios') return renderScenarios();
  if (t === 'clock') return renderClock();
  if (t === 'requests') return renderRequests();
  if (t === 'webhooks') return renderWebhooks();
  if (t === 'tokens') return renderTokens();
}

async function renderOverview() {
  const o = await run(() => api('GET', '/__admin/overview'));
  const q = await run(() => api('GET', '/__admin/quota'));
  if (!o) return;
  state.overview = o;
  view.innerHTML = `
  <div class="card xl"><p class="display">Local <em>social</em> platforms</p>
    <div class="row">${Object.entries(o.counts).map(([k, v]) => `<span class="stat-pill">${esc(k)} <b>${fmt(v)}</b></span>`).join('')}</div>
  </div>
  <div class="grid-2">
    <div class="card"><div class="section-title"><span class="title">Configuration</span></div>
      <dl class="kv">${Object.entries(o.config).map(([k, v]) => `<dt>${esc(k)}</dt><dd class="mono">${esc(Array.isArray(v) ? v.join(', ') : v)}</dd>`).join('')}</dl>
      <div class="btn-row"><button class="mini-btn warn" id="resetAll">Reset world to seed</button><button class="mini-btn ghost" id="snap">Save snapshot</button></div>
    </div>
    <div class="card"><div class="section-title"><span class="title">Virtual hosts</span></div>
      <table><thead><tr><th>Host</th><th>Port</th><th>Origin for this browser</th></tr></thead><tbody>
      ${o.hosts.map((h) => `<tr><td>${esc(h.host)}<div class="caption">${esc(h.label)}</div></td><td>${h.port}</td><td class="mono">${esc(h.origin)}</td></tr>`).join('')}
      </tbody></table>
      <div class="section-title" style="margin-top:16px"><span class="title">YouTube quota (Pacific day)</span><button class="mini-btn ghost" id="resetQuota">Reset quota</button></div>
      ${q && q.data.length ? `<table><thead><tr><th>Key</th><th>Day</th><th>Used</th></tr></thead><tbody>${q.data.map((r) => `<tr><td class="mono">${esc(r.key)}</td><td>${esc(r.day)}</td><td>${r.used} / ${r.limit}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No YouTube Data API calls yet.</div>'}
    </div>
  </div>`;
  document.getElementById('resetAll').onclick = async () => {
    if (!confirm('Reset all emulator state to the seed?')) return;
    await run(() => api('POST', '/__admin/reset', {}), 'World reset');
    state.selected = null;
    refreshClock();
    render();
  };
  document.getElementById('snap').onclick = () => run(() => api('POST', '/__admin/snapshot', {}), 'Snapshot saved');
  document.getElementById('resetQuota').onclick = async () => {
    await run(() => api('DELETE', '/__admin/quota'), 'Quota reset');
    render();
  };
}

async function loadPersonas() {
  const r = await run(() => api('GET', `/__admin/personas?kind=${encodeURIComponent(state.kind)}&q=${encodeURIComponent(state.search)}`));
  state.personas = r ? r.data : [];
}

async function loadDetail(id) {
  const [d, m, v] = await Promise.all([
    run(() => api('GET', `/__admin/personas/${encodeURIComponent(id)}`)),
    run(() => api('GET', `/__admin/personas/${encodeURIComponent(id)}/media?limit=60`)),
    run(() => api('GET', `/__admin/personas/${encodeURIComponent(id)}/videos`)),
  ]);
  state.detail = d;
  state.media = m ? m.data : [];
  state.videos = v ? v.data : [];
}

async function renderPersonas() {
  await loadPersonas();
  if (!state.selected && state.personas[0]) state.selected = state.personas[0].id;
  if (state.selected) await loadDetail(state.selected);
  const list = state.personas
    .map(
      (p) => `<button class="tile${p.id === state.selected ? ' on' : ''}" data-persona="${esc(p.id)}">
      <img src="${esc(p.avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer">
      <div class="meta"><div class="label">${esc(p.name)}</div><div class="caption">@${esc(p.igUsername)} · ${fmt(p.followers)} · ${esc(p.accountType)}</div></div>
      ${p.yt ? '<span class="chip">YT</span>' : ''}</button>`,
    )
    .join('');
  view.innerHTML = `<div class="grid-2">
    <div class="card">
      <div class="seg" id="kindSeg">${['creator', 'public', 'house'].map((k) => `<button data-kind="${k}" class="${state.kind === k ? 'on' : ''}">${k}</button>`).join('')}</div>
      <div class="field"><input class="input sm" id="search" placeholder="Search name, handle, category" value="${esc(state.search)}"></div>
      <div class="list">${list || '<div class="empty">No personas</div>'}</div>
    </div>
    <div id="detail">${renderDetail()}</div>
  </div>`;
  document.querySelectorAll('[data-persona]').forEach((el) => {
    el.onclick = () => {
      state.selected = el.dataset.persona;
      renderPersonas();
    };
  });
  document.querySelectorAll('[data-kind]').forEach((el) => {
    el.onclick = () => {
      state.kind = el.dataset.kind;
      state.selected = null;
      renderPersonas();
    };
  });
  const search = document.getElementById('search');
  search.onchange = () => {
    state.search = search.value;
    state.selected = null;
    renderPersonas();
  };
  bindDetail();
  drawSparks();
}

function renderDetail() {
  const d = state.detail;
  if (!d) return '<div class="card empty">Select a persona</div>';
  const ids = [
    ['Persona id', d.id],
    ['IG user id', d.igUserId],
    ['App-scoped id', d.appScopedId],
    ['FB user id', d.fbUserId],
    ['Page id', d.pageId],
    ['Google sub', d.googleSub],
    ['Email', d.email],
    ['YT channel', d.yt?.channelId],
    ['YT handle', d.yt?.handle],
    ['Uploads playlist', d.yt?.uploadsPlaylistId],
  ].filter(([, v]) => v);
  const mediaCards = state.media
    .map(
      (m) => `<div class="media-card">
      <img src="https://picsum.photos/seed/${encodeURIComponent(m.shortcode)}/300/300" alt="" loading="lazy">
      <div class="row"><span class="chip ${m.productType === 'REELS' ? 'ink' : ''}">${esc(m.productType)}</span>${m.sponsored ? '<span class="chip">ad</span>' : ''}${m.effectivelyRemoved ? '<span class="chip live">removed</span>' : ''}${m.state !== 'live' && !m.effectivelyRemoved ? `<span class="chip warn">${esc(m.state)}</span>` : ''}</div>
      <div class="row"><span class="stat-pill">▶ ${fmt(m.metrics.views)}</span><span class="stat-pill">♥ ${fmt(m.metrics.likes)}</span><span class="stat-pill">💬 ${fmt(m.metrics.comments)}</span></div>
      <div data-spark="${esc(m.id)}"></div>
      <div class="caption">${esc(m.ageHours)}h old · ${esc(m.shortcode)}</div>
      <div class="row">
        <button class="mini-btn ghost" data-copy="${esc(m.permalink)}">Copy URL</button>
        <a class="mini-btn ghost" href="${esc(m.localUrl)}" target="_blank" rel="noopener">Open</a>
        <button class="mini-btn ghost" data-media-state="${esc(m.id)}" data-to="${m.state === 'removed' ? 'live' : 'removed'}">${m.state === 'removed' ? 'Restore' : 'Remove'}</button>
      </div>
      <div class="caption mono">${esc(m.id)}</div>
    </div>`,
    )
    .join('');
  const videoRows = state.videos
    .map(
      (v) => `<tr><td>${esc(v.title)}<div class="caption mono">${esc(v.id)}${v.aliases.length ? ` · alias ${esc(v.aliases.join(','))}` : ''}</div></td><td>${v.isShort ? 'Short' : 'Video'}</td><td>${esc(v.privacy)}</td><td>${fmt(v.metrics.views)}</td><td>${fmt(v.metrics.likes)}</td>
      <td><button class="mini-btn ghost" data-copy="${esc(v.isShort ? v.urls.shorts : v.urls.short)}">Copy URL</button>
      <button class="mini-btn ghost" data-video-privacy="${esc(v.id)}" data-to="${v.privacy === 'public' ? 'private' : 'public'}">${v.privacy === 'public' ? 'Make private' : 'Make public'}</button></td></tr>`,
    )
    .join('');
  const tokens = d.tokens
    .map(
      (t) => `<tr><td>${esc(t.kind)}</td><td class="mono">${esc(t.token.slice(0, 18))}…</td><td>${when(t.issuedAt)}</td><td>${t.expiresAt ? when(t.expiresAt) : 'never'}</td><td>${t.revoked ? `<span class="chip live">${esc(t.revokedReason)}</span>` : t.expired ? '<span class="chip warn">expired</span>' : '<span class="chip ok">valid</span>'}</td>
      <td><button class="mini-btn ghost" data-copy="${esc(t.token)}">Copy</button></td></tr>`,
    )
    .join('');
  return `
  <div class="card xl">
    <div class="row"><img src="${esc(d.avatar)}" alt="" style="width:72px;height:72px;border-radius:50%;object-fit:cover" referrerpolicy="no-referrer">
      <div><p class="h1" style="margin:0">${esc(d.name)}</p><div class="caption">@${esc(d.igUsername)} · ${esc(d.category)} · ${esc(d.city)}, ${esc(d.state)}</div></div></div>
    <div class="row" style="margin-top:12px">
      <span class="stat-pill">${fmt(d.followers)} followers</span><span class="stat-pill">${esc(d.accountType)}</span><span class="stat-pill">ER ${esc(d.er)}%</span>
      <span class="stat-pill">avg ${fmt(d.avgViews)} views</span><span class="stat-pill">${d.mediaCount} posts</span>
      ${d.yt ? `<span class="stat-pill">${d.yt.hiddenSubs ? 'hidden' : fmt(d.yt.subscribers)} subs</span>` : ''}
    </div>
    <dl class="kv" style="margin-top:12px">${ids.map(([k, v]) => `<dt>${esc(k)}</dt><dd class="mono"><a href="#" data-copy="${esc(v)}">${esc(v)}</a></dd>`).join('')}</dl>
    <div class="btn-row">
      <button class="mini-btn" data-hook="deauthorize" data-variant="valid">Fire deauthorize</button>
      <button class="mini-btn" data-hook="delete" data-variant="valid">Fire data deletion</button>
      <button class="mini-btn ghost" data-hook="deauthorize" data-variant="bad_signature">Bad signature</button>
      <button class="mini-btn ghost" data-issue="ig_long">Issue IG token</button>
      <button class="mini-btn ghost" data-issue="google_access">Issue Google token</button>
      <button class="mini-btn ghost" id="mintId">Mint Google idToken</button>
    </div>
  </div>
  <div class="card">
    <div class="section-title"><span class="title">Edit persona</span></div>
    <form class="inline-form" id="editForm">
      <div class="field"><label class="label">Followers</label><input class="input sm" name="followers" type="number" value="${d.followers}"></div>
      <div class="field"><label class="label">Daily growth %</label><input class="input sm" name="followerDailyPct" type="number" step="0.01" value="${d.followerDailyPct}"></div>
      <div class="field"><label class="label">ER %</label><input class="input sm" name="er" type="number" step="0.1" value="${d.er}"></div>
      <div class="field"><label class="label">Avg views</label><input class="input sm" name="avgViews" type="number" value="${d.avgViews}"></div>
      <div class="field"><label class="label">Account type</label><select class="input sm" name="accountType">${['MEDIA_CREATOR', 'BUSINESS', 'PERSONAL'].map((t) => `<option ${t === d.accountType ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      ${d.yt ? `<div class="field"><label class="label">Hidden subs</label><select class="input sm" name="hiddenSubs"><option value="false">no</option><option value="true" ${d.yt.hiddenSubs ? 'selected' : ''}>yes</option></select></div>` : ''}
      <button class="mini-btn" type="submit">Save</button>
    </form>
  </div>
  <div class="card">
    <div class="section-title"><span class="title">Publish content (e2e "sponsored post")</span></div>
    <form class="inline-form" id="createForm">
      <div class="field"><label class="label">Type</label><select class="input sm" name="type">${['reel', 'post', 'carousel', 'story', 'video', 'short'].map((t) => `<option>${t}</option>`).join('')}</select></div>
      <div class="field"><label class="label">Published</label><input class="input sm" name="publishedAt" placeholder="now | -2h | ISO"></div>
      <div class="field"><label class="label">Peak views</label><input class="input sm" name="peakViews" type="number" placeholder="auto"></div>
      <div class="field"><label class="label">Brand</label><input class="input sm" name="brand" placeholder="optional"></div>
      <div class="field" style="flex:2"><label class="label">Caption / title</label><input class="input sm" name="caption" placeholder="#ad #collab ..."></div>
      <button class="mini-btn" type="submit">Create</button>
    </form>
  </div>
  <div class="card">
    <div class="section-title"><span class="title">Instagram media (${state.media.length})</span></div>
    <div class="grid-cards">${mediaCards || '<div class="empty">No media</div>'}</div>
  </div>
  ${d.yt ? `<div class="card"><div class="section-title"><span class="title">YouTube uploads (${state.videos.length})</span></div><table><thead><tr><th>Title</th><th>Type</th><th>Privacy</th><th>Views</th><th>Likes</th><th></th></tr></thead><tbody>${videoRows}</tbody></table></div>` : ''}
  <div class="card">
    <div class="section-title"><span class="title">Tokens</span></div>
    ${tokens ? `<table><thead><tr><th>Kind</th><th>Token</th><th>Issued</th><th>Expires</th><th>Status</th><th></th></tr></thead><tbody>${tokens}</tbody></table>` : '<div class="empty">No tokens issued yet. Use the consent pages or "Issue token".</div>'}
  </div>
  <div class="card">
    <div class="section-title"><span class="title">Hashtag window (${d.hashtagWindow.length}/30, rolling 7 days)</span>
      <button class="mini-btn ghost" id="prefillTags">Prefill to 30</button><button class="mini-btn ghost" id="clearTags">Clear</button></div>
    <div class="row">${d.hashtagWindow.map((h) => `<span class="chip">#${esc(h.tag)}</span>`).join('') || '<span class="caption">Empty</span>'}</div>
  </div>
  <div class="card">
    <div class="section-title"><span class="title">Scenarios affecting this persona</span></div>
    ${d.scenarios.length ? d.scenarios.map((s) => `<div class="row"><span class="chip ink">${esc(s.preset)}</span><span class="caption mono">${esc(JSON.stringify(s.scope))}</span><button class="mini-btn ghost" data-del-scn="${esc(s.id)}">Remove</button></div>`).join('') : '<div class="caption">None</div>'}
  </div>`;
}

function bindDetail() {
  const d = state.detail;
  if (!d) return;
  document.querySelectorAll('[data-copy]').forEach((el) => {
    el.onclick = (e) => {
      e.preventDefault();
      copy(el.dataset.copy);
    };
  });
  document.querySelectorAll('[data-hook]').forEach((el) => {
    el.onclick = async () => {
      const r = await run(() => api('POST', `/__admin/webhooks/meta/${el.dataset.hook}`, { personaId: d.id, variant: el.dataset.variant }));
      if (r) toast(`${r.kind}: target ${r.targetStatus ?? 'unreachable'} → ${r.verdict}`, r.verdict !== 'pass');
      renderPersonas();
    };
  });
  document.querySelectorAll('[data-issue]').forEach((el) => {
    el.onclick = async () => {
      const t = await run(() => api('POST', '/__admin/tokens/issue', { personaId: d.id, kind: el.dataset.issue }));
      if (t) copy(t.token);
      renderPersonas();
    };
  });
  document.getElementById('mintId').onclick = async () => {
    const aud = prompt('Audience (client id)', state.overview?.config?.googleClients?.[0] ?? 'plugin-google-client');
    if (!aud) return;
    const r = await run(() => api('POST', '/__admin/google/id-token', { personaId: d.id, aud }));
    if (r) copy(r.idToken);
  };
  document.querySelectorAll('[data-media-state]').forEach((el) => {
    el.onclick = async () => {
      await run(() => api('PATCH', `/__admin/media/${el.dataset.mediaState}`, { state: el.dataset.to }), 'Media updated');
      renderPersonas();
    };
  });
  document.querySelectorAll('[data-video-privacy]').forEach((el) => {
    el.onclick = async () => {
      await run(() => api('PATCH', `/__admin/videos/${el.dataset.videoPrivacy}`, { privacy: el.dataset.to }), 'Video updated');
      renderPersonas();
    };
  });
  document.querySelectorAll('[data-del-scn]').forEach((el) => {
    el.onclick = async () => {
      await run(() => api('DELETE', `/__admin/scenarios/${el.dataset.delScn}`), 'Scenario removed');
      renderPersonas();
    };
  });
  document.getElementById('prefillTags').onclick = async () => {
    await run(() => api('POST', `/__admin/hashtags/${d.id}/prefill`, { n: 30 }), 'Window filled');
    renderPersonas();
  };
  document.getElementById('clearTags').onclick = async () => {
    await run(() => api('DELETE', `/__admin/hashtags/${d.id}`), 'Window cleared');
    renderPersonas();
  };
  document.getElementById('editForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = {
      followers: Number(f.get('followers')),
      followerDailyPct: Number(f.get('followerDailyPct')),
      er: Number(f.get('er')),
      avgViews: Number(f.get('avgViews')),
      accountType: f.get('accountType'),
    };
    if (f.has('hiddenSubs')) body.hiddenSubs = f.get('hiddenSubs') === 'true';
    await run(() => api('PATCH', `/__admin/personas/${d.id}`, body), 'Persona saved');
    renderPersonas();
  };
  document.getElementById('createForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const type = f.get('type');
    const caption = String(f.get('caption') || '');
    const body = { type, sponsored: Boolean(f.get('brand')) };
    if (f.get('publishedAt')) body.publishedAt = f.get('publishedAt');
    if (f.get('peakViews')) body.peakViews = Number(f.get('peakViews'));
    if (f.get('brand')) body.brand = f.get('brand');
    if (caption) {
      if (type === 'video' || type === 'short') body.title = caption;
      else body.caption = caption;
    }
    const r = await run(() => api('POST', `/__admin/personas/${d.id}/media`, body));
    if (r) {
      const url = r.kind === 'video' ? r.urls.shorts ?? r.urls.short : r.permalink;
      copy(url);
      toast(`Created ${r.kind} · URL copied`);
    }
    renderPersonas();
  };
}

async function drawSparks() {
  const nodes = [...document.querySelectorAll('[data-spark]')].slice(0, 24);
  await Promise.all(
    nodes.map(async (n) => {
      try {
        const r = await api('GET', `/__admin/media/${n.dataset.spark}/series?points=32`);
        n.innerHTML = spark(r.data);
      } catch {
        n.innerHTML = '';
      }
    }),
  );
}

async function renderScenarios() {
  const r = await run(() => api('GET', '/__admin/scenarios'));
  if (!r) return;
  state.scenarios = r;
  const groups = {};
  for (const p of r.presets) (groups[p.platform] ??= []).push(p);
  const active = r.active
    .map(
      (s) => `<tr><td><span class="chip ink">${esc(s.preset)}</span></td><td class="mono">${esc(JSON.stringify(s.scope))}</td><td class="mono">${esc(JSON.stringify(s.params))}</td>
      <td>${s.until ? when(new Date(s.until).toISOString()) : '—'}</td><td>${s.remaining ?? '∞'}</td><td>${s.hits}</td><td><button class="mini-btn ghost" data-del="${esc(s.id)}">Remove</button></td></tr>`,
    )
    .join('');
  view.innerHTML = `
  <div class="card"><div class="section-title"><span class="title">Active scenarios (${r.active.length})</span><button class="mini-btn warn" id="clearScn">Clear all</button></div>
    ${active ? `<table><thead><tr><th>Preset</th><th>Scope</th><th>Params</th><th>Until (virtual)</th><th>Left</th><th>Hits</th><th></th></tr></thead><tbody>${active}</tbody></table>` : '<div class="empty">Everything behaves normally.</div>'}
  </div>
  ${Object.entries(groups)
    .map(
      ([platform, presets]) => `<p class="title" style="margin:20px 4px 10px">${esc(platform)}</p><div class="grid-presets">${presets
        .map(
          (p) => `<form class="card" data-preset="${esc(p.id)}" style="margin:0">
          <div class="label">${esc(p.title)}</div><div class="caption mono">${esc(p.id)}</div><p class="caption">${esc(p.description)}</p>
          ${p.scopes.map((s) => `<input class="input sm" name="scope.${esc(s)}" placeholder="${esc(s)} (optional)" style="margin-bottom:6px">`).join('')}
          ${Object.entries(p.params ?? {}).map(([k, d]) => `<input class="input sm" name="param.${esc(k)}" placeholder="${esc(d.label)}" value="${esc(d.default)}" style="margin-bottom:6px">`).join('')}
          <div class="row"><input class="input sm" name="ttl" placeholder="ttl e.g. 2h" style="flex:1"><input class="input sm" name="count" placeholder="count" style="width:90px"></div>
          <div class="btn-row" style="margin-top:8px"><button class="mini-btn" type="submit">Activate</button></div>
        </form>`,
        )
        .join('')}</div>`,
    )
    .join('')}`;
  document.getElementById('clearScn').onclick = async () => {
    await run(() => api('DELETE', '/__admin/scenarios'), 'Cleared');
    renderScenarios();
  };
  document.querySelectorAll('[data-del]').forEach((el) => {
    el.onclick = async () => {
      await run(() => api('DELETE', `/__admin/scenarios/${el.dataset.del}`), 'Removed');
      renderScenarios();
    };
  });
  document.querySelectorAll('[data-preset]').forEach((form) => {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const body = { preset: form.dataset.preset, scope: {}, params: {} };
      for (const [k, v] of f.entries()) {
        if (!v) continue;
        if (k.startsWith('scope.')) body.scope[k.slice(6)] = v;
        else if (k.startsWith('param.')) body.params[k.slice(6)] = Number.isFinite(Number(v)) && v !== '' ? Number(v) : v;
        else if (k === 'ttl') body.ttl = v;
        else if (k === 'count') body.count = Number(v);
      }
      await run(() => api('POST', '/__admin/scenarios', body), `${form.dataset.preset} activated`);
      renderScenarios();
    };
  });
}

async function renderClock() {
  const c = await run(() => api('GET', '/__admin/clock'));
  if (!c) return;
  view.innerHTML = `
  <div class="card xl"><p class="caption">Virtual now</p><p class="big-clock">${esc(when(c.now))}</p>
    <div class="row"><span class="stat-pill">scale ×${esc(c.scale)}</span><span class="stat-pill">offset ${(c.offsetMs / 3600000).toFixed(1)}h</span><span class="stat-pill">Pacific day ${esc(c.ptDate)}</span><span class="stat-pill">quota resets ${esc(when(c.nextPtMidnight))}</span></div>
    <div class="btn-row">${['1h', '6h', '1d', '7d', '30d'].map((d) => `<button class="pill-btn small" data-adv="${d}">+${d}<span class="chip-circle">→</span></button>`).join('')}</div>
  </div>
  <div class="card"><form class="inline-form" id="setForm">
    <div class="field"><label class="label">Set to (local time)</label><input class="input sm" type="datetime-local" name="set"></div>
    <div class="field"><label class="label">Advance by</label><input class="input sm" name="advance" placeholder="e.g. 2d6h"></div>
    <div class="field"><label class="label">Scale</label><input class="input sm" name="scale" type="number" step="any" placeholder="${esc(c.scale)}"></div>
    <button class="mini-btn" type="submit">Apply</button><button class="mini-btn ghost" type="button" id="clockReset">Back to real time</button>
  </form></div>`;
  document.querySelectorAll('[data-adv]').forEach((el) => {
    el.onclick = async () => {
      await run(() => api('POST', '/__admin/clock', { advance: el.dataset.adv }), `Advanced ${el.dataset.adv}`);
      refreshClock();
      renderClock();
    };
  });
  document.getElementById('setForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = {};
    if (f.get('set')) body.set = new Date(String(f.get('set'))).toISOString();
    if (f.get('advance')) body.advance = String(f.get('advance'));
    if (f.get('scale') !== '') body.scale = Number(f.get('scale'));
    await run(() => api('POST', '/__admin/clock', body), 'Clock updated');
    refreshClock();
    renderClock();
  };
  document.getElementById('clockReset').onclick = async () => {
    await run(() => api('POST', '/__admin/clock', { reset: true }), 'Clock reset');
    refreshClock();
    renderClock();
  };
}

async function loadRequests() {
  const f = state.reqFilter;
  const params = new URLSearchParams({ limit: '200' });
  for (const [k, v] of Object.entries(f)) if (v) params.set(k, v);
  const r = await run(() => api('GET', `/__admin/requests?${params}`));
  state.requests = r ? r.data : [];
}

async function renderRequests() {
  await loadRequests();
  const f = state.reqFilter;
  const vhosts = ['', 'ig-web', 'ig-api', 'ig-graph', 'fb-graph', 'g-accounts', 'g-oauth2', 'g-apis', 'g-yta', 'admin'];
  const rows = state.requests
    .map(
      (r) => `<tr class="click" data-req="${r.id}"><td>${esc(new Date(r.realTs).toLocaleTimeString())}</td><td>${esc(r.vhost)}</td><td>${esc(r.method)}</td><td class="mono">${esc(r.route)}</td>
      <td class="status-${String(r.status)[0]}">${r.status}</td><td>${r.latencyMs}ms</td><td>${esc(r.personaId ?? '')}</td><td>${r.scenario ? `<span class="chip ink">${esc(r.scenario)}</span>` : ''}</td></tr>
      ${state.openReq === r.id ? `<tr><td colspan="8"><div class="grid-2"><div><p class="label">Request</p><pre>${esc(r.method)} ${esc(r.url)}\n\n${esc(JSON.stringify(r.reqHeaders, null, 2))}\n\n${esc(r.reqBody)}</pre></div><div><p class="label">Response</p><pre>${esc(prettify(r.resBody))}</pre></div></div></td></tr>` : ''}`,
    )
    .join('');
  view.innerHTML = `<div class="card">
    <form class="inline-form" id="reqFilter">
      <div class="field"><label class="label">Host</label><select class="input sm" name="vhost">${vhosts.map((v) => `<option value="${v}" ${f.vhost === v ? 'selected' : ''}>${v || 'all'}</option>`).join('')}</select></div>
      <div class="field"><label class="label">Status</label><select class="input sm" name="status"><option value="">all</option><option value="error" ${f.status === 'error' ? 'selected' : ''}>errors</option></select></div>
      <div class="field"><label class="label">Persona</label><input class="input sm" name="personaId" value="${esc(f.personaId)}" placeholder="c_01"></div>
      <div class="field"><label class="label">Search</label><input class="input sm" name="q" value="${esc(f.q)}" placeholder="path or method"></div>
      <label class="row label"><input type="checkbox" id="auto" ${state.autoRefresh ? 'checked' : ''}> live</label>
      <button class="mini-btn" type="submit">Filter</button><button class="mini-btn ghost" type="button" id="clearReq">Clear log</button>
    </form>
    <table style="margin-top:12px"><thead><tr><th>Time</th><th>Host</th><th>Method</th><th>Route</th><th>Status</th><th>Latency</th><th>Persona</th><th>Scenario</th></tr></thead><tbody>${rows || '<tr><td colspan="8" class="empty">No requests yet</td></tr>'}</tbody></table>
  </div>`;
  document.getElementById('reqFilter').onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    state.reqFilter = { vhost: fd.get('vhost') || '', status: fd.get('status') || '', q: fd.get('q') || '', personaId: fd.get('personaId') || '' };
    renderRequests();
  };
  document.getElementById('auto').onchange = (e) => {
    state.autoRefresh = e.target.checked;
  };
  document.getElementById('clearReq').onclick = async () => {
    await run(() => api('DELETE', '/__admin/requests'), 'Log cleared');
    renderRequests();
  };
  document.querySelectorAll('[data-req]').forEach((el) => {
    el.onclick = () => {
      const id = Number(el.dataset.req);
      state.openReq = state.openReq === id ? null : id;
      renderRequests();
    };
  });
}

function prettify(text) {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

async function renderWebhooks() {
  const [r, p] = await Promise.all([run(() => api('GET', '/__admin/webhooks')), run(() => api('GET', '/__admin/personas?kind=creator'))]);
  if (!r) return;
  const personas = p ? p.data : [];
  view.innerHTML = `<div class="card"><div class="section-title"><span class="title">Fire Meta webhook (signed_request, HMAC-SHA256)</span></div>
    <form class="inline-form" id="hookForm">
      <div class="field"><label class="label">Persona</label><select class="input sm" name="personaId">${personas.map((x) => `<option value="${esc(x.id)}">${esc(x.name)} (@${esc(x.igUsername)})</option>`).join('')}</select></div>
      <div class="field"><label class="label">Kind</label><select class="input sm" name="kind"><option value="deauthorize">deauthorize</option><option value="delete">data deletion</option></select></div>
      <div class="field"><label class="label">Variant</label><select class="input sm" name="variant"><option>valid</option><option>bad_signature</option><option>expired</option><option>malformed</option></select></div>
      <div class="field" style="flex:2"><label class="label">Target override</label><input class="input sm" name="url" placeholder="${esc(state.overview?.config?.webhookBase ?? '')}/meta/..."></div>
      <button class="mini-btn" type="submit">Fire</button>
    </form></div>
    <div class="card"><div class="section-title"><span class="title">History</span></div>
    ${r.data.length ? `<table><thead><tr><th>When</th><th>Kind</th><th>Variant</th><th>Persona</th><th>Target</th><th>Status</th><th>Verdict</th></tr></thead><tbody>${r.data
      .map(
        (w) => `<tr><td>${esc(new Date(w.realTs).toLocaleTimeString())}</td><td>${esc(w.kind)}</td><td>${esc(w.variant)}</td><td>${esc(w.personaId)}</td><td class="mono">${esc(w.url)}</td><td>${w.targetStatus ?? '—'}</td>
        <td><span class="chip ${w.verdict === 'pass' ? 'ok' : 'live'}">${esc(w.verdict)}</span><div class="caption">${esc(w.note)}</div></td></tr>`,
      )
      .join('')}</tbody></table>` : '<div class="empty">No webhooks fired yet.</div>'}</div>`;
  document.getElementById('hookForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = { personaId: f.get('personaId'), variant: f.get('variant') };
    if (f.get('url')) body.url = f.get('url');
    const w = await run(() => api('POST', `/__admin/webhooks/meta/${f.get('kind')}`, body));
    if (w) toast(`${w.kind} → ${w.targetStatus ?? 'unreachable'} (${w.verdict})`, w.verdict !== 'pass');
    renderWebhooks();
  };
}

async function renderTokens() {
  const r = await run(() => api('GET', '/__admin/tokens'));
  if (!r) return;
  view.innerHTML = `<div class="card"><div class="section-title"><span class="title">Issued tokens (${r.data.length})</span></div>
    ${r.data.length ? `<table><thead><tr><th>Kind</th><th>Persona</th><th>Client</th><th>Issued</th><th>Expires</th><th>Status</th><th>Scopes</th><th></th></tr></thead><tbody>${r.data
      .map(
        (t) => `<tr><td>${esc(t.kind)}</td><td>${esc(t.personaId ?? t.subject ?? '')}</td><td class="mono">${esc(t.clientId)}</td><td>${when(t.issuedAt)}</td><td>${t.expiresAt ? when(t.expiresAt) : 'never'}</td>
        <td>${t.revoked ? `<span class="chip live">${esc(t.revokedReason)}</span>` : t.expired ? '<span class="chip warn">expired</span>' : '<span class="chip ok">valid</span>'}</td>
        <td class="caption">${esc(t.scopes.join(' '))}</td>
        <td><div class="row"><button class="mini-btn ghost" data-copy="${esc(t.token)}">Copy</button>
        <button class="mini-btn ghost" data-tok="${esc(t.token)}" data-act="age">Age 25h</button>
        <button class="mini-btn ghost" data-tok="${esc(t.token)}" data-act="expire">Expire</button>
        <button class="mini-btn warn" data-tok="${esc(t.token)}" data-act="revoke">Revoke</button></div></td></tr>`,
      )
      .join('')}</tbody></table>` : '<div class="empty">No tokens.</div>'}</div>`;
  document.querySelectorAll('[data-copy]').forEach((el) => {
    el.onclick = () => copy(el.dataset.copy);
  });
  document.querySelectorAll('[data-tok]').forEach((el) => {
    el.onclick = async () => {
      await run(() => api('POST', `/__admin/tokens/${encodeURIComponent(el.dataset.tok)}/${el.dataset.act}`, { by: '25h' }), `Token ${el.dataset.act}`);
      renderTokens();
    };
  });
}

document.querySelectorAll('.floating-nav button').forEach((b) => {
  b.onclick = () => setTab(b.dataset.tab);
});

clockPill.onclick = () => setTab('clock');

document.getElementById('themeBtn').onclick = () => {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  try {
    localStorage.setItem('social.theme', root.dataset.theme);
  } catch {}
};

try {
  const theme = localStorage.getItem('social.theme');
  if (theme) document.documentElement.dataset.theme = theme;
  const tab = localStorage.getItem('social.tab');
  if (tab) state.tab = tab;
} catch {}

setInterval(() => {
  refreshClock();
  if (state.tab === 'requests' && state.autoRefresh && state.openReq === null) renderRequests();
}, 3000);

refreshClock();
api('GET', '/__admin/overview')
  .then((o) => {
    state.overview = o;
  })
  .catch(() => {});
setTab(state.tab);
