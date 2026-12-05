const state = {
  tab: 'timeline',
  config: { emulators: [], presets: [] },
  events: [],
  filter: { service: '', q: '' },
  paused: false,
  emulator: '',
  embed: false,
  health: null,
  lastSeq: 0,
};

const MAX_EVENTS = 3000;
const $ = (sel, root = document) => root.querySelector(sel);

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) {
    if (c === undefined || c === null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || 'GET',
    headers: opts.body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = text;
  }
  if (!res.ok) throw Object.assign(new Error(data && data.error ? String(data.error) : `HTTP ${res.status}`), { data });
  return data;
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2600);
}

function showJson(title, data) {
  $('#drawer-title').textContent = title;
  $('#drawer-body').textContent = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  $('#drawer').hidden = false;
}

function time(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour12: false }) + '.' + String(d.getMilliseconds()).padStart(3, '0');
}

function statusClass(s) {
  if (!s) return '';
  return s >= 500 ? 's5' : s >= 400 ? 's4' : 's2';
}

function emulatorFor(service) {
  return state.config.emulators.find((e) => e.services.includes(service) || e.id === service);
}

const THEMES = ['system', 'light', 'dark'];
function applyTheme() {
  let mode = 'system';
  try {
    mode = localStorage.getItem('velvet.console.theme') || 'system';
  } catch {}
  const dark = mode === 'dark' || (mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  $('#theme-icon').textContent = mode === 'system' ? '◐' : mode === 'dark' ? '☾' : '☀';
  $('#theme-btn').title = `Theme: ${mode}`;
}

function cycleTheme() {
  let mode = 'system';
  try {
    mode = localStorage.getItem('velvet.console.theme') || 'system';
    localStorage.setItem('velvet.console.theme', THEMES[(THEMES.indexOf(mode) + 1) % THEMES.length]);
  } catch {}
  applyTheme();
}

function renderHealthStrip() {
  const strip = $('#health-strip');
  strip.replaceChildren();
  if (!state.health) {
    strip.append(h('span', { class: 'caption' }, 'Checking emulators…'));
    return;
  }
  strip.append(h('span', { class: 'label' }, `${state.health.up}/${state.health.total} up`));
  for (const item of state.health.items) {
    strip.append(
      h('a', { href: item.inspectorUrl, target: '_blank', rel: 'noopener', title: item.ok ? `${item.ms} ms` : item.error || `HTTP ${item.status}` },
        h('span', { class: `dotc ${item.ok ? 'ok' : ''}` }), item.label),
    );
  }
}

function eventRow(e) {
  const emu = emulatorFor(e.service);
  const what = [e.method, e.path].filter(Boolean).join(' ') || e.type;
  const who = e.phone || e.email || e.token || '';
  return h('div', { class: 'ev', onclick: () => showJson(`${e.service} · ${e.type} · #${e.seq}`, e) },
    h('span', { class: 'mono' }, time(e.ts)),
    h('span', { class: 'svc', title: e.upstream || '' }, emu ? emu.label : e.service, e.upstream ? h('div', { class: 'caption' }, e.upstream) : null),
    h('span', { class: `st ${statusClass(e.status)}` }, e.status || e.type),
    h('span', { class: 'what' }, h('span', { class: 'mono' }, what), e.summary ? h('div', { class: 'caption' }, e.summary) : null),
    h('span', { class: 'row' }, who ? h('span', { class: 'pill' }, who) : null, e.otp ? h('span', { class: 'otp' }, e.otp) : null, e.ms !== undefined ? h('span', { class: 'caption' }, `${e.ms} ms`) : null),
  );
}

function filteredEvents(service) {
  const q = state.filter.q.toLowerCase();
  const svc = service !== undefined ? service : state.filter.service;
  return state.events.filter((e) => {
    if (svc) {
      const emu = state.config.emulators.find((x) => x.id === svc);
      if (emu ? !emu.services.includes(e.service) && e.service !== svc : e.service !== svc) return false;
    }
    if (!q) return true;
    return [e.service, e.type, e.upstream, e.method, e.path, e.phone, e.email, e.token, e.summary, e.requestId, e.otp].filter(Boolean).join(' ').toLowerCase().includes(q);
  });
}

function timelineList(service) {
  const list = filteredEvents(service);
  const box = h('div', { class: 'timeline', id: 'timeline' });
  if (!list.length) box.append(h('div', { class: 'empty' }, 'No traffic yet. Exercise the app and events appear here live.'));
  for (const e of list.slice(-500).reverse()) box.append(eventRow(e));
  return box;
}

function viewTimeline() {
  const services = ['', ...state.config.emulators.map((e) => e.id), 'console'];
  return h('section', { class: 'card card-xl' },
    h('div', { class: 'row' },
      h('h2', {}, 'Timeline'),
      h('span', { class: 'badge' }, filteredEvents().length),
      h('span', { class: 'spacer' }),
      h('button', { class: 'pill-btn sm secondary', onclick: () => { state.paused = !state.paused; render(); } }, state.paused ? 'Resume' : 'Pause', h('span', { class: 'chip-icon' }, state.paused ? '▶' : '❚❚')),
      h('button', { class: 'pill-btn sm secondary', onclick: clearEvents }, 'Clear', h('span', { class: 'chip-icon' }, '✕')),
    ),
    h('div', { class: 'row', style: 'margin:12px 0' },
      h('input', { class: 'input', placeholder: 'Filter by phone, email, path, request id…', value: state.filter.q, oninput: (ev) => { state.filter.q = ev.target.value; refreshTimeline(); } }),
    ),
    h('div', { class: 'chips', style: 'margin-bottom:12px' },
      services.map((s) => {
        const emu = state.config.emulators.find((e) => e.id === s);
        return h('button', { class: state.filter.service === s ? 'active' : '', onclick: () => { state.filter.service = s; render(); } }, s ? (emu ? emu.label : s) : 'All');
      }),
    ),
    timelineList(),
  );
}

function refreshTimeline() {
  const el = $('#timeline');
  if (!el) return;
  const service = state.tab === 'emulators' ? state.emulator : undefined;
  el.replaceWith(timelineList(service));
}

async function clearEvents() {
  await api('/api/events', { method: 'DELETE' });
  state.events = [];
  render();
}

async function viewOtp() {
  const root = h('section', { class: 'card card-xl' }, h('h2', {}, 'Phones, emails and OTPs'));
  const data = await api('/api/otp').catch(() => ({ items: [] }));
  if (!data.items.length) {
    root.append(h('div', { class: 'empty' }, 'No OTP captured yet. Request a login code from the app.'));
    return root;
  }
  const grid = h('div', { class: 'grid cols' });
  for (const o of data.items) {
    grid.append(h('div', { class: 'card otp-card' },
      h('div', { class: 'row' }, h('span', { class: 'pill ink' }, o.channel === 'phone' ? 'SMS / WhatsApp' : 'Email'), h('span', { class: 'spacer' }), h('span', { class: 'caption' }, new Date(o.at).toLocaleTimeString())),
      h('div', { class: 'label' }, o.to),
      h('div', { class: 'code' }, o.otp),
      o.summary ? h('div', { class: 'caption' }, o.summary) : null,
      h('div', { class: 'row' },
        h('button', { class: 'pill-btn sm', onclick: () => navigator.clipboard.writeText(o.otp).then(() => toast('OTP copied')) }, 'Copy', h('span', { class: 'chip-icon' }, '⧉')),
        h('a', { class: 'pill-btn sm secondary', href: o.channel === 'phone' ? `${(state.config.emulators.find((e) => e.id === 'messaging') || {}).inspectorUrl || '#'}` : `${(state.config.emulators.find((e) => e.id === 'mailpit') || {}).inspectorUrl || '#'}`, target: '_blank', rel: 'noopener' }, 'Inbox', h('span', { class: 'chip-icon' }, '↗')),
      ),
    ));
  }
  root.append(grid);
  return root;
}

async function viewEmulators() {
  const emus = state.config.emulators;
  if (!state.emulator && emus.length) state.emulator = emus[0].id;
  const emu = emus.find((e) => e.id === state.emulator);
  const health = state.health ? state.health.items.find((i) => i.id === state.emulator) : null;
  const root = h('div', { class: 'grid' });
  root.append(h('div', { class: 'segmented' }, emus.map((e) => {
    const hi = state.health ? state.health.items.find((i) => i.id === e.id) : null;
    return h('button', { class: e.id === state.emulator ? 'active' : '', onclick: () => { state.emulator = e.id; state.embed = false; render(); } },
      h('span', { class: `dotc ${hi && hi.ok ? 'ok' : ''}`, style: 'margin-right:6px' }), e.label);
  })));
  if (!emu) return root;
  const head = h('section', { class: 'card card-xl emu-card' },
    h('div', { class: 'head' },
      h('div', {}, h('h2', { style: 'margin:0' }, emu.label), h('div', { class: 'caption' }, emu.description)),
      h('span', { class: 'spacer' }),
      health ? h('span', { class: `pill ${health.ok ? 'ok' : 'bad'}` }, health.ok ? `healthy · ${health.ms} ms` : health.error || `HTTP ${health.status}`) : null,
    ),
    h('div', { class: 'row' },
      h('a', { class: 'pill-btn', href: emu.inspectorUrl, target: '_blank', rel: 'noopener' }, 'Open inspector', h('span', { class: 'chip-icon' }, '↗')),
      emu.embeddable ? h('button', { class: 'pill-btn secondary', onclick: () => { state.embed = !state.embed; render(); } }, state.embed ? 'Hide embed' : 'Embed here', h('span', { class: 'chip-icon' }, '▣')) : null,
      emu.can.reset ? h('button', { class: 'pill-btn secondary', onclick: () => resetOne(emu.id) }, 'Reset', h('span', { class: 'chip-icon' }, '↺')) : null,
      h('button', { class: 'pill-btn secondary', onclick: async () => showJson(`${emu.label} health`, await api(`/api/emulators/${emu.id}/health`)) }, 'Health JSON', h('span', { class: 'chip-icon' }, '{}')),
    ),
    h('div', { class: 'caption mono' }, `public ${emu.publicUrl} · services ${emu.services.join(', ')}`),
  );
  root.append(head);
  if (state.embed) root.append(h('iframe', { class: 'frame', src: emu.inspectorUrl, title: emu.label }));
  root.append(h('section', { class: 'card card-xl' }, h('h3', {}, 'Traffic'), timelineList(emu.id)));
  return root;
}

async function resetOne(id) {
  const r = await api(`/api/emulators/${id}/reset`, { method: 'POST' }).catch((e) => ({ ok: false, error: e.message }));
  toast(r.ok ? `${id} reset` : `${id}: ${r.error || r.status}`);
  refreshHealth();
}

async function viewScenarios() {
  const root = h('div', { class: 'grid' });
  const presets = h('section', { class: 'card card-xl' },
    h('div', { class: 'row' }, h('h2', {}, 'Scenario presets'), h('span', { class: 'spacer' }),
      h('button', { class: 'pill-btn sm', onclick: async () => { const r = await api('/api/scenarios/clear', { method: 'POST' }); toast(r.ok ? 'All scenarios cleared' : 'Some emulators did not answer'); render(); } }, 'Clear all', h('span', { class: 'chip-icon' }, '✕'))),
  );
  const grid = h('div', { class: 'grid cols' });
  for (const p of state.config.presets) {
    grid.append(h('div', { class: 'card emu-card' },
      h('h3', {}, p.label),
      h('div', { class: 'caption' }, p.description),
      h('div', { class: 'chips' }, p.steps.map((s) => h('span', { class: 'pill' }, `${s.emulator}: ${s.scenario.id}`))),
      h('button', { class: 'pill-btn sm', onclick: async () => { const r = await api(`/api/presets/${p.id}/apply`, { method: 'POST' }); toast(r.ok ? `${p.label} applied` : `${p.label}: partially applied`); render(); } }, 'Apply', h('span', { class: 'chip-icon' }, '→')),
    ));
  }
  presets.append(grid);
  root.append(presets);

  const live = h('section', { class: 'card card-xl' }, h('h2', {}, 'Live scenarios per emulator'));
  const emus = state.config.emulators.filter((e) => e.can.scenarios);
  const results = await Promise.all(emus.map((e) => api(`/api/emulators/${e.id}/scenarios`).catch((err) => ({ ok: false, error: err.message }))));
  emus.forEach((e, i) => {
    const r = results[i];
    const body = r && r.body ? r.body : {};
    const defs = Array.isArray(body.definitions) ? body.definitions : [];
    const active = Array.isArray(body.active) ? body.active : [];
    const target = h('input', { class: 'input', placeholder: 'target (phone, token, email) — optional' });
    const card = h('div', { class: 'card emu-card', style: 'margin-bottom:12px' },
      h('div', { class: 'head' }, h('h3', { style: 'margin:0' }, e.label), h('span', { class: 'spacer' }), h('span', { class: `pill ${r && r.ok ? 'ok' : 'bad'}` }, r && r.ok ? `${active.length} active` : 'offline')),
      active.length ? h('div', { class: 'chips' }, active.map((a) => h('span', { class: 'pill ink' }, `${a.id}${a.target ? '@' + a.target : ''}`))) : null,
      defs.length ? h('div', { class: 'row' }, target) : null,
      defs.length ? h('div', { class: 'chips' }, defs.map((d) => h('button', { title: d.description, onclick: async () => {
        const body = { id: d.id };
        if (target.value.trim()) body.target = target.value.trim();
        if (d.params && Object.keys(d.params).length) {
          const raw = prompt(`Params for ${d.id} as JSON (${Object.entries(d.params).map(([k, v]) => `${k}: ${v}`).join(', ')})`, '{}');
          if (raw === null) return;
          try { body.params = JSON.parse(raw || '{}'); } catch { toast('Invalid JSON'); return; }
        }
        const res = await api(`/api/emulators/${e.id}/scenarios`, { method: 'POST', body });
        toast(res.ok ? `${d.id} on ${e.label}` : `${e.label}: ${res.error || res.status}`);
        render();
      } }, d.id))) : h('div', { class: 'caption' }, r && r.error ? r.error : 'No scenario definitions reported'),
      active.length ? h('button', { class: 'pill-btn sm secondary', onclick: async () => { await api(`/api/emulators/${e.id}/scenarios`, { method: 'DELETE' }); render(); } }, 'Clear', h('span', { class: 'chip-icon' }, '✕')) : null,
    );
    live.append(card);
  });
  root.append(live);

  const clock = h('section', { class: 'card card-xl' },
    h('h2', {}, 'Virtual clock'),
    h('div', { class: 'caption', style: 'margin-bottom:12px' }, 'Advance time on every emulator that supports it (token expiry, payout settlement, OTP expiry).'),
    h('div', { class: 'chips' },
      [['+1 min', 60000], ['+10 min', 600000], ['+1 h', 3600000], ['+1 day', 86400000]].map(([label, ms]) => h('button', { onclick: async () => { const r = await api('/api/clock', { method: 'POST', body: { advanceMs: ms } }); toast(r.ok ? `Clock advanced ${label}` : 'Some emulators did not answer'); } }, label)),
      h('button', { onclick: async () => { await api('/api/clock', { method: 'POST', body: { reset: true } }); toast('Clock reset'); } }, 'Reset clock'),
    ),
  );
  root.append(clock);
  return root;
}

async function viewSnapshots() {
  const data = await api('/api/snapshots').catch(() => ({ items: [] }));
  const name = h('input', { class: 'input', placeholder: 'snapshot name, e.g. after-onboarding' });
  const file = h('input', { type: 'file', accept: 'application/json', style: 'display:none', onchange: async (ev) => {
    const f = ev.target.files[0];
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      await api('/api/snapshots', { method: 'POST', body: { file: parsed } });
      toast('Snapshot imported');
      render();
    } catch (err) {
      toast(`Import failed: ${err.message}`);
    }
  } });
  const root = h('section', { class: 'card card-xl' },
    h('h2', {}, 'Snapshots'),
    h('div', { class: 'row', style: 'margin-bottom:12px' },
      name,
      h('button', { class: 'pill-btn', onclick: async () => { const s = await api('/api/snapshots', { method: 'POST', body: { name: name.value.trim() || undefined } }); toast(`Saved ${s.name}`); render(); } }, 'Snapshot', h('span', { class: 'chip-icon' }, '⧉')),
      h('button', { class: 'pill-btn secondary', onclick: () => file.click() }, 'Import', h('span', { class: 'chip-icon' }, '↥')),
      file,
    ),
  );
  if (!data.items.length) {
    root.append(h('div', { class: 'empty' }, 'No snapshots yet. A snapshot captures every emulator state so an e2e run can start from it.'));
    return root;
  }
  const tbody = h('tbody');
  for (const s of data.items) {
    tbody.append(h('tr', {},
      h('td', {}, h('div', { class: 'label' }, s.name), h('div', { class: 'caption' }, new Date(s.at).toLocaleString())),
      h('td', {}, h('div', { class: 'chips' }, s.services.map((x) => h('span', { class: 'pill ok' }, x)), s.errors.map((x) => h('span', { class: 'pill bad' }, x)))),
      h('td', {}, h('div', { class: 'row' },
        h('button', { class: 'pill-btn sm', onclick: async () => { const r = await api(`/api/snapshots/${encodeURIComponent(s.name)}/restore`, { method: 'POST' }); toast(r.ok ? `Restored ${s.name}` : 'Restore partially failed'); } }, 'Restore', h('span', { class: 'chip-icon' }, '↺')),
        h('a', { class: 'icon-btn sm', href: `/api/snapshots/${encodeURIComponent(s.name)}`, download: `${s.name}.json`, title: 'Download' }, '↧'),
        h('button', { class: 'icon-btn sm', title: 'Delete', onclick: async () => { if (!confirm(`Delete snapshot ${s.name}?`)) return; await api(`/api/snapshots/${encodeURIComponent(s.name)}`, { method: 'DELETE' }); render(); } }, '✕'),
      )),
    ));
  }
  root.append(h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Name'), h('th', {}, 'Emulators'), h('th', {}, ''))), tbody));
  return root;
}

async function viewHealth() {
  await refreshHealth();
  const root = h('section', { class: 'card card-xl' },
    h('div', { class: 'row' }, h('h2', {}, 'Health board'), h('span', { class: 'spacer' }),
      h('button', { class: 'pill-btn sm', onclick: () => render() }, 'Refresh', h('span', { class: 'chip-icon' }, '↻'))),
  );
  const tbody = h('tbody');
  for (const i of (state.health && state.health.items) || []) {
    tbody.append(h('tr', {},
      h('td', {}, h('span', { class: `dotc ${i.ok ? 'ok' : ''}` })),
      h('td', {}, h('div', { class: 'label' }, i.label), h('div', { class: 'caption' }, i.group)),
      h('td', {}, i.ok ? h('span', { class: 'pill ok' }, `HTTP ${i.status}`) : h('span', { class: 'pill bad' }, i.error || `HTTP ${i.status}`)),
      h('td', { class: 'mono' }, `${i.ms} ms`),
      h('td', {}, h('div', { class: 'row' },
        h('a', { class: 'icon-btn sm', href: i.inspectorUrl, target: '_blank', rel: 'noopener', title: 'Inspector' }, '↗'),
        h('button', { class: 'icon-btn sm', title: 'Details', onclick: () => showJson(`${i.label} health`, i) }, '{}'),
      )),
    ));
  }
  root.append(h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Emulator'), h('th', {}, 'Status'), h('th', {}, 'Latency'), h('th', {}, ''))), tbody));
  if (state.health && state.health.console) root.append(h('div', { class: 'caption', style: 'margin-top:12px' }, `Console up ${state.health.console.uptimeS}s · ${state.health.console.stats.events} events buffered · ${state.health.console.stats.otps} OTPs captured`));
  return root;
}

const VIEWS = { timeline: viewTimeline, otp: viewOtp, emulators: viewEmulators, scenarios: viewScenarios, snapshots: viewSnapshots, health: viewHealth };

let renderSeq = 0;
async function render() {
  const seq = ++renderSeq;
  for (const b of document.querySelectorAll('#nav button')) b.classList.toggle('active', b.dataset.tab === state.tab);
  let node;
  try {
    node = await VIEWS[state.tab]();
  } catch (err) {
    node = h('section', { class: 'card' }, h('div', { class: 'empty' }, `Failed to load: ${err.message}`));
  }
  if (seq !== renderSeq) return;
  $('#view').replaceChildren(node);
  renderHealthStrip();
}

async function refreshHealth() {
  try {
    state.health = await api('/api/health');
  } catch {
    state.health = null;
  }
  renderHealthStrip();
}

function setLive(on) {
  $('#live-pill').classList.toggle('live', on);
  $('#live-text').textContent = on ? 'Live' : 'Offline';
}

function connect() {
  const es = new EventSource(`/events${state.lastSeq ? `?since=${state.lastSeq}` : ''}`);
  es.addEventListener('hello', () => setLive(true));
  es.addEventListener('event', (msg) => {
    const e = JSON.parse(msg.data);
    if (e.seq <= state.lastSeq) return;
    state.lastSeq = e.seq;
    state.events.push(e);
    if (state.events.length > MAX_EVENTS) state.events.splice(0, state.events.length - MAX_EVENTS);
    if (!state.paused && (state.tab === 'timeline' || state.tab === 'emulators')) refreshTimeline();
    if (e.otp && state.tab === 'otp') render();
  });
  es.addEventListener('cleared', () => {
    state.events = [];
    if (state.tab === 'timeline' || state.tab === 'emulators') refreshTimeline();
  });
  es.onerror = () => {
    setLive(false);
    es.close();
    setTimeout(connect, 2000);
  };
}

async function boot() {
  applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  $('#theme-btn').addEventListener('click', cycleTheme);
  $('#drawer-close').addEventListener('click', () => ($('#drawer').hidden = true));
  $('#drawer').addEventListener('click', (ev) => { if (ev.target.id === 'drawer') $('#drawer').hidden = true; });
  for (const b of document.querySelectorAll('#nav button')) b.addEventListener('click', () => { state.tab = b.dataset.tab; render(); });
  $('#reset-btn').addEventListener('click', async () => {
    if (!confirm('Reset every emulator and clear the timeline?')) return;
    const r = await api('/api/reset', { method: 'POST', body: {} }).catch((e) => ({ ok: false, results: [], error: e.message }));
    toast(r.ok ? 'All emulators reset' : `Reset finished with errors (${(r.results || []).filter((x) => !x.ok).map((x) => x.id).join(', ') || r.error})`);
    state.events = [];
    render();
  });
  $('#snapshot-btn').addEventListener('click', async () => {
    const s = await api('/api/snapshots', { method: 'POST', body: {} }).catch((e) => ({ error: e.message }));
    toast(s.name ? `Snapshot ${s.name} saved` : `Snapshot failed: ${s.error}`);
    if (state.tab === 'snapshots') render();
  });
  try {
    state.config = await api('/api/config');
    $('#subtitle').textContent = `${state.config.emulators.length} emulators · APP_ENV=${state.config.appEnv}`;
  } catch (err) {
    $('#subtitle').textContent = `Console API unreachable: ${err.message}`;
  }
  try {
    const initial = await api('/api/events?limit=500');
    state.events = initial.items;
    state.lastSeq = initial.items.length ? initial.items[initial.items.length - 1].seq : 0;
  } catch {}
  await render();
  refreshHealth();
  setInterval(refreshHealth, 10000);
  connect();
}

boot();
