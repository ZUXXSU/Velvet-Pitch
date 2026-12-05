import { shell } from './pages.js';

const CSS = `
.wrap { max-width: 1180px; margin: 0 auto; padding: 20px 20px 120px; }
.top { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; }
.top .grow { min-width: 200px; }
.nav { position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%); background: var(--nav-bg); border-radius: 999px; height: 76px; padding: 10px; display: flex; gap: 8px; box-shadow: var(--shadow-soft); z-index: 10; }
.nav button { width: 56px; height: 56px; border-radius: 50%; border: none; background: var(--nav-item); color: var(--nav-icon); cursor: pointer; display: flex; align-items: center; justify-content: center; position: relative; }
.nav button.on { background: var(--nav-active-bg); color: var(--nav-active-icon); }
.nav button svg { width: 22px; height: 22px; }
.nav button .badge { position: absolute; top: -2px; right: -2px; }
.layout { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 16px; align-items: start; }
.list { display: flex; flex-direction: column; gap: 6px; max-height: calc(100vh - 260px); overflow: auto; padding-right: 4px; }
.item { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 20px; background: var(--surface-solid); border: 1px solid var(--outline); cursor: pointer; min-width: 0; }
.item:hover { border-color: var(--accent); }
.item.sel { border-color: var(--primary); box-shadow: 0 0 0 2px var(--accent-soft); }
.item .path { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
pre.code { margin: 0; padding: 14px 16px; border-radius: 20px; background: var(--surface-solid); border: 1px solid var(--outline); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; line-height: 18px; overflow: auto; max-height: 360px; white-space: pre-wrap; word-break: break-word; }
.section { display: none; }
.section.on { display: block; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chips button { height: 32px; border-radius: 999px; border: none; padding: 0 12px; background: var(--chip); color: var(--on-surface); font: inherit; font-size: 12px; font-weight: 500; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
.chips button.on { background: var(--primary); color: var(--on-primary); }
.form { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; align-items: end; }
.form label { display: flex; flex-direction: column; gap: 4px; }
.kv { display: grid; grid-template-columns: max-content 1fr; gap: 4px 12px; font-size: 13px; }
.kv span:nth-child(odd) { color: var(--on-surface-variant); }
.toast { position: fixed; top: 16px; left: 50%; transform: translateX(-50%); z-index: 20; display: none; }
.toast.on { display: block; }
h3 { margin: 0 0 8px; font-size: 18px; line-height: 24px; font-weight: 600; }
.stack { display: flex; flex-direction: column; gap: 12px; }
.empty { padding: 24px; text-align: center; color: var(--on-surface-variant); }
@media (max-width: 860px) { .layout { grid-template-columns: 1fr; } .list { max-height: none; } }
`;

const SCRIPT = `
(function () {
  var state = { tab: 'requests', requests: [], selReq: null, entityType: null, entities: [], selEntity: null, webhooks: [], selHook: null, config: null, newReq: 0 };
  var ICON = {
    requests: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
    entities: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>',
    webhooks: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>',
    scenarios: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 3L5 14h6l-1 7 8-11h-6l1-7z"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
  };
  function $(id) { return document.getElementById(id); }
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === undefined || v === null || v === false) return;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = String(v);
      else if (k === 'html') e.innerHTML = v;
      else if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : String(v));
    });
    (kids || []).forEach(function (c) { if (c !== null && c !== undefined) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }
  function api(method, path, body) {
    return fetch(path, { method: method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status)); return j; }); });
  }
  function toast(msg, bad) {
    var t = $('toast');
    clear(t).appendChild(h('div', { class: 'chip ' + (bad ? 'bad' : 'ink'), text: msg, style: 'height:40px;padding:0 18px;font-size:13px' }));
    t.className = 'toast on';
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { t.className = 'toast'; }, 2600);
  }
  function run(p, ok) { return p.then(function (r) { if (ok) toast(ok); return r; }, function (e) { toast(e.message, true); }); }
  function pretty(v) {
    if (v === undefined || v === null || v === '') return '';
    if (typeof v === 'string') { try { return JSON.stringify(JSON.parse(v), null, 2); } catch (e) { return v; } }
    return JSON.stringify(v, null, 2);
  }
  function time(ms) { var d = new Date(ms); return d.toLocaleTimeString([], { hour12: false }) + '.' + String(d.getMilliseconds()).padStart(3, '0'); }
  function statusChip(s) {
    var v = String(s === null || s === undefined ? '-' : s);
    var u = v.toUpperCase();
    var cls = 'chip';
    if (/^2/.test(v) || ['CAPTURED', 'PAID', 'PROCESSED', 'SUCCESS', 'DELIVERED', 'COMPLETED', 'VALID', 'AUTHENTICATED', 'ACTIVE', 'VERIFIED'].indexOf(u) >= 0) cls += ' ok';
    else if (/^[45]/.test(v) || ['FAILED', 'REVERSED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'INVALID', 'DROPPED', 'USER_DROPPED', 'CONSENT_DENIED', 'TERMINATED'].indexOf(u) >= 0) cls += ' bad';
    else if (['PENDING', 'PROCESSING', 'QUEUED', 'CREATED', 'AUTHORIZED', 'RECEIVED', 'ATTEMPTED', 'DELIVERING'].indexOf(u) >= 0) cls += ' warn';
    return h('span', { class: cls, text: v });
  }
  function field(label, input) { return h('label', {}, [h('span', { class: 'label', text: label }), input]); }
  function input(id, ph, val, small) { return h('input', { id: id, class: 'input' + (small === false ? '' : ' small'), placeholder: ph || '', value: val === undefined ? '' : val }); }
  function select(id, opts, val) {
    var s = h('select', { id: id, class: 'input small' });
    opts.forEach(function (o) { var v = typeof o === 'string' ? o : o[0]; var l = typeof o === 'string' ? o : o[1]; var op = h('option', { value: v, text: l }); if (v === val) op.selected = true; s.appendChild(op); });
    return s;
  }
  function btn(label, cls, onclick) { return h('button', { class: 'pill-btn small ' + (cls || 'secondary'), type: 'button', text: label, onclick: onclick }); }
  function card(title, kids) { return h('section', { class: 'glass col' }, [title ? h('h3', { text: title }) : null].concat(kids)); }

  function nav() {
    var n = clear($('nav'));
    ['requests', 'entities', 'webhooks', 'scenarios', 'clock'].forEach(function (t) {
      var b = h('button', { class: state.tab === t ? 'on' : '', title: t.charAt(0).toUpperCase() + t.slice(1), 'aria-label': t, html: ICON[t], onclick: function () { show(t); } });
      if (t === 'requests' && state.newReq > 0 && state.tab !== 'requests') b.appendChild(h('span', { class: 'badge', text: String(Math.min(state.newReq, 99)) }));
      n.appendChild(b);
    });
  }
  function show(t) {
    state.tab = t;
    if (t === 'requests') state.newReq = 0;
    ['requests', 'entities', 'webhooks', 'scenarios', 'clock'].forEach(function (x) { $('s-' + x).className = 'section' + (x === t ? ' on' : ''); });
    nav();
    if (t === 'requests') renderRequests();
    if (t === 'entities') loadEntityTypes();
    if (t === 'webhooks') loadWebhooks();
    if (t === 'scenarios') loadScenarios();
    if (t === 'clock') loadClock();
  }

  function loadRequests() { return api('GET', '/_admin/requests?limit=300').then(function (r) { state.requests = r.data; renderRequests(); }); }
  function renderRequests() {
    var filter = ($('req-filter') && $('req-filter').value || '').toLowerCase();
    var list = clear($('req-list'));
    var rows = state.requests.filter(function (r) { return !filter || (r.path + ' ' + r.provider + ' ' + r.status + ' ' + (r.scenario || '')).toLowerCase().indexOf(filter) >= 0; });
    if (!rows.length) list.appendChild(h('div', { class: 'empty', text: 'No requests yet. Point your backend at this emulator.' }));
    rows.forEach(function (r) {
      list.appendChild(h('div', { class: 'item' + (state.selReq === r.id ? ' sel' : ''), onclick: function () { state.selReq = r.id; renderRequests(); loadRequest(r.id); } }, [
        h('span', { class: 'chip ink', text: r.method }),
        h('span', { class: 'path', text: r.path }),
        h('span', { class: 'chip', text: r.provider }),
        r.scenario ? h('span', { class: 'chip info', text: r.scenario }) : null,
        statusChip(r.status),
        h('span', { class: 'caption num', text: r.latencyMs + ' ms' }),
        h('span', { class: 'caption num', text: time(r.ts) })
      ]));
    });
  }
  function loadRequest(id) {
    api('GET', '/_admin/requests/' + encodeURIComponent(id)).then(function (r) {
      var d = clear($('req-detail'));
      d.appendChild(card(r.method + ' ' + r.path, [
        h('div', { class: 'row', style: 'flex-wrap:wrap' }, [statusChip(r.status), h('span', { class: 'chip', text: r.provider }), h('span', { class: 'chip', text: r.host }), r.credential ? h('span', { class: 'chip', text: r.credential }) : null, h('span', { class: 'caption num', text: r.latencyMs + ' ms' })]),
        h('div', { class: 'label', text: 'URL' }), h('pre', { class: 'code', text: r.url }),
        h('div', { class: 'label', text: 'Request headers' }), h('pre', { class: 'code', text: pretty(r.requestHeaders) }),
        h('div', { class: 'label', text: 'Request body' }), h('pre', { class: 'code', text: pretty(r.requestBody) || '(empty)' }),
        h('div', { class: 'label', text: 'Response body' }), h('pre', { class: 'code', text: pretty(r.responseBody) || '(empty)' })
      ]));
    });
  }

  function loadEntityTypes() {
    return api('GET', '/_admin/entities').then(function (r) {
      var c = clear($('ent-types'));
      if (!r.data.length) c.appendChild(h('span', { class: 'caption', text: 'No entities yet.' }));
      if (!state.entityType && r.data.length) state.entityType = r.data[0].type;
      r.data.forEach(function (t) {
        c.appendChild(h('button', { class: state.entityType === t.type ? 'on' : '', onclick: function () { state.entityType = t.type; state.selEntity = null; loadEntityTypes(); } }, [t.type, h('span', { class: 'badge', text: String(t.count) })]));
      });
      if (state.entityType) loadEntities();
    });
  }
  function loadEntities() {
    var q = ($('ent-filter') && $('ent-filter').value) || '';
    return api('GET', '/_admin/entities/' + encodeURIComponent(state.entityType) + '?q=' + encodeURIComponent(q)).then(function (r) {
      var l = clear($('ent-list'));
      if (!r.data.length) l.appendChild(h('div', { class: 'empty', text: 'Nothing here.' }));
      r.data.forEach(function (e) {
        l.appendChild(h('div', { class: 'item' + (state.selEntity === e.id ? ' sel' : ''), onclick: function () { state.selEntity = e.id; loadEntities(); loadEntity(); } }, [
          h('span', { class: 'path', text: e.id }),
          statusChip(e.status),
          h('span', { class: 'caption num', text: time(e.updatedAt) })
        ]));
      });
      if (state.selEntity) loadEntity();
    });
  }
  function loadEntity() {
    var type = state.entityType, id = state.selEntity;
    api('GET', '/_admin/entities/' + encodeURIComponent(type) + '/' + encodeURIComponent(id)).then(function (e) {
      var d = clear($('ent-detail'));
      var args = h('textarea', { class: 'input', id: 'ent-args', placeholder: '{"amount": 100000, "mode": "NEFT", "reason": "card_declined"}' });
      args.style.minHeight = '70px';
      var actions = h('div', { class: 'row', style: 'flex-wrap:wrap' });
      e.transitions.forEach(function (t) {
        actions.appendChild(btn(t.replace(/_/g, ' '), 'primary', function () {
          var extra = {};
          if (args.value.trim()) { try { extra = JSON.parse(args.value); } catch (err) { toast('Arguments must be JSON', true); return; } }
          extra.to = t;
          run(api('POST', '/_admin/entities/' + encodeURIComponent(type) + '/' + encodeURIComponent(id) + '/transition', extra), t + ' done').then(function () { loadEntityTypes(); });
        }));
      });
      var hooks = h('div', { class: 'col' });
      e.webhooks.forEach(function (w) {
        hooks.appendChild(h('div', { class: 'item', onclick: function () { state.selHook = w.id; show('webhooks'); } }, [h('span', { class: 'path', text: w.event }), statusChip(w.status), h('span', { class: 'caption', text: w.attempts + 'x' })]));
      });
      d.appendChild(card(id, [
        h('div', { class: 'row', style: 'flex-wrap:wrap' }, [h('span', { class: 'chip', text: e.type }), h('span', { class: 'chip', text: e.provider }), statusChip(e.status), e.parentId ? h('span', { class: 'chip', text: 'parent ' + e.parentId }) : null]),
        e.transitions.length ? h('div', { class: 'label', text: 'Transitions' }) : null,
        e.transitions.length ? actions : null,
        e.transitions.length ? args : null,
        e.webhooks.length ? h('div', { class: 'label', text: 'Webhooks' }) : null,
        e.webhooks.length ? hooks : null,
        h('div', { class: 'label', text: 'Data' }),
        h('pre', { class: 'code', text: pretty(e.data) })
      ]));
    }, function (err) { toast(err.message, true); });
  }

  function loadWebhooks() {
    var status = $('wh-status') ? $('wh-status').value : '';
    return api('GET', '/_admin/webhooks?limit=300' + (status ? '&status=' + status : '')).then(function (r) {
      state.webhooks = r.data;
      var l = clear($('wh-list'));
      if (!r.data.length) l.appendChild(h('div', { class: 'empty', text: 'Outbox is empty.' }));
      r.data.forEach(function (w) {
        l.appendChild(h('div', { class: 'item' + (state.selHook === w.id ? ' sel' : ''), onclick: function () { state.selHook = w.id; loadWebhooks(); } }, [
          h('span', { class: 'chip', text: w.channel }),
          h('span', { class: 'path', text: w.event }),
          w.faults.length ? h('span', { class: 'chip info', text: w.faults.join(', ') }) : null,
          statusChip(w.status),
          w.lastStatus ? statusChip(w.lastStatus) : null,
          h('span', { class: 'caption num', text: w.attempts + 'x' })
        ]));
      });
      renderHook();
      return loadFaults();
    });
  }
  function renderHook() {
    var d = clear($('wh-detail'));
    var w = state.webhooks.filter(function (x) { return x.id === state.selHook; })[0];
    if (!w) { d.appendChild(emitCard()); return; }
    function redeliver(v) { return function () { run(api('POST', '/_admin/webhooks/' + w.id + '/redeliver', { variant: v }), 'Queued ' + v).then(loadWebhooks); }; }
    d.appendChild(card(w.event, [
      h('div', { class: 'row', style: 'flex-wrap:wrap' }, [h('span', { class: 'chip', text: w.channel }), statusChip(w.status), h('span', { class: 'chip', text: 'attempts ' + w.attempts }), w.entityId ? h('span', { class: 'chip', text: w.entityId }) : null]),
      h('div', { class: 'row', style: 'flex-wrap:wrap' }, [
        btn('Resend', 'primary', redeliver('same')),
        btn('Re-sign', 'secondary', redeliver('resign')),
        btn('Bad signature', 'danger', redeliver('bad_signature')),
        btn('Stale timestamp', 'danger', redeliver('stale_timestamp')),
        btn('Duplicate', 'secondary', redeliver('duplicate')),
        (w.status === 'dropped' || w.status === 'failed') ? btn('Release', 'secondary', function () { run(api('POST', '/_admin/webhooks/' + w.id + '/release'), 'Released').then(loadWebhooks); }) : null,
        btn('New event', 'secondary', function () { state.selHook = null; renderHook(); })
      ]),
      h('div', { class: 'kv' }, [h('span', { text: 'URL' }), h('span', { text: w.url }), h('span', { text: 'Event id' }), h('span', { text: w.eventId }), h('span', { text: 'Due' }), h('span', { text: new Date(w.dueAt).toISOString() })]),
      h('div', { class: 'label', text: 'Headers' }), h('pre', { class: 'code', text: pretty(w.headers) }),
      h('div', { class: 'label', text: 'Body (raw, signed bytes)' }), h('pre', { class: 'code', text: w.body }),
      h('div', { class: 'label', text: 'Attempts' }), h('pre', { class: 'code', text: pretty(w.history) || '(none yet)' })
    ]));
  }
  function emitCard() {
    var channels = (state.config && state.config.channels) || ['razorpay'];
    var faults = (state.config && state.config.faults) || [];
    var box = h('div', { class: 'row', style: 'flex-wrap:wrap' });
    faults.forEach(function (f) { box.appendChild(h('label', { class: 'chip' }, [h('input', { type: 'checkbox', value: f, class: 'emit-fault' }), f])); });
    var payload = h('textarea', { class: 'input', id: 'emit-payload', placeholder: '{"payment": {...}}  or leave empty and set entity type + id' });
    return card('Fire custom event', [
      h('div', { class: 'form' }, [
        field('Channel', select('emit-channel', channels, 'razorpay')),
        field('Event', input('emit-event', 'payment.captured')),
        field('Entity type', input('emit-etype', 'rzp_payment')),
        field('Entity id', input('emit-eid', 'pay_...'))
      ]),
      payload, box,
      btn('Sign and send', 'primary', function () {
        var fl = Array.prototype.slice.call(document.querySelectorAll('.emit-fault')).filter(function (x) { return x.checked; }).map(function (x) { return x.value; });
        var p = payload.value.trim();
        var parsed;
        if (p) { try { parsed = JSON.parse(p); } catch (e) { toast('Payload must be JSON', true); return; } }
        run(api('POST', '/_admin/webhooks/emit', { channel: $('emit-channel').value, event: $('emit-event').value, entityType: $('emit-etype').value || undefined, entityId: $('emit-eid').value || undefined, payload: parsed, faults: fl }), 'Event queued').then(loadWebhooks);
      })
    ]);
  }
  function loadFaults() {
    return api('GET', '/_admin/webhooks/faults').then(function (r) {
      var c = clear($('wh-faults'));
      c.appendChild(h('div', { class: 'form' }, [
        field('Fault', select('fault-kind', r.faults, 'bad_signature')),
        field('Channel', select('fault-channel', [''].concat(r.channels), '')),
        field('Event', input('fault-event', 'any')),
        field('Times', input('fault-times', '1', '1')),
        field('Delay ms', input('fault-delay', '10000')),
        btn('Arm fault', 'primary', function () {
          run(api('POST', '/_admin/webhooks/faults', { fault: $('fault-kind').value, channel: $('fault-channel').value || undefined, event: $('fault-event').value || undefined, times: Number($('fault-times').value || 1), delayMs: $('fault-delay').value ? Number($('fault-delay').value) : undefined }), 'Fault armed').then(loadFaults);
        })
      ]));
      r.data.forEach(function (f) {
        c.appendChild(h('div', { class: 'item' }, [h('span', { class: 'chip bad', text: f.fault }), h('span', { class: 'path', text: (f.channel || 'any channel') + ' / ' + (f.event || 'any event') }), h('span', { class: 'caption', text: f.remaining + ' left' }), btn('Remove', 'secondary', function () { run(api('DELETE', '/_admin/webhooks/faults/' + f.id), 'Removed').then(loadFaults); })]));
      });
    });
  }

  function loadScenarios() {
    return api('GET', '/_admin/scenarios').then(function (r) {
      var c = clear($('sc-body'));
      var outcomes = [].concat(r.outcomes.payment, r.outcomes.payout, r.outcomes.refund, r.outcomes.validation, r.outcomes.vrs).filter(function (v, i, a) { return a.indexOf(v) === i; });
      var dl = h('datalist', { id: 'sc-outcomes' });
      outcomes.forEach(function (o) { dl.appendChild(h('option', { value: o })); });
      var oc = input('sc-outcome', 'success');
      oc.setAttribute('list', 'sc-outcomes');
      c.appendChild(card('Arm a scenario', [
        h('div', { class: 'caption', text: 'Consumed first-in first-out by the next matching request, after official magic values and amount suffixes.' }),
        h('div', { class: 'form' }, [
          field('Provider', select('sc-provider', ['', 'razorpay', 'razorpayx', 'cashfree', 'cashfree_payouts', 'cashfree_verification'], '')),
          field('Resource', select('sc-resource', ['payment', 'order', 'refund', 'payout', 'validation', 'transfer', 'pan', 'gstin', 'bank'], 'payment')),
          field('Field', input('sc-field', 'optional, e.g. order_id')),
          field('Equals', input('sc-equals', 'optional')),
          field('Outcome', oc),
          field('Times', input('sc-times', '1', '1')),
          field('Reason', input('sc-reason', 'optional')),
          btn('Arm', 'primary', function () {
            run(api('POST', '/_admin/scenarios', { provider: $('sc-provider').value || undefined, resource: $('sc-resource').value, field: $('sc-field').value || undefined, equals: $('sc-equals').value || undefined, outcome: $('sc-outcome').value, times: Number($('sc-times').value || 1), reason: $('sc-reason').value || undefined }), 'Scenario armed').then(loadScenarios);
          })
        ]), dl
      ]));
      var armed = h('div', { class: 'col' });
      if (!r.data.length) armed.appendChild(h('div', { class: 'empty', text: 'Queue is empty.' }));
      r.data.forEach(function (s) {
        armed.appendChild(h('div', { class: 'item' }, [h('span', { class: 'chip ink', text: s.outcome }), h('span', { class: 'path', text: (s.provider || 'any') + ' / ' + s.resource + (s.field ? ' / ' + s.field + '=' + s.equals : '') }), h('span', { class: 'caption', text: s.remaining + ' left' }), btn('Remove', 'secondary', function () { run(api('DELETE', '/_admin/scenarios/' + s.id), 'Removed').then(loadScenarios); })]));
      });
      c.appendChild(card('Armed queue', [armed, r.data.length ? btn('Clear all', 'danger', function () { run(api('DELETE', '/_admin/scenarios'), 'Cleared').then(loadScenarios); }) : null]));
      c.appendChild(card('Magic values', [h('pre', { class: 'code', style: 'max-height:520px', text: pretty(r.cheatSheet) })]));
    });
  }

  function loadClock() {
    return Promise.all([api('GET', '/_admin/clock'), api('GET', '/_admin/settings'), api('GET', '/_admin/balances')]).then(function (all) {
      var clk = all[0], s = all[1], b = all[2];
      var c = clear($('clk-body'));
      function adv(label, d) { return btn(label, 'secondary', function () { run(api('POST', '/_admin/clock/advance', { duration: d }), 'Advanced ' + d).then(loadClock); }); }
      var jobs = h('div', { class: 'col' });
      clk.jobs.slice(0, 30).forEach(function (j) { jobs.appendChild(h('div', { class: 'item' }, [h('span', { class: 'chip', text: j.kind }), h('span', { class: 'path', text: JSON.stringify(j.data) }), h('span', { class: 'caption num', text: Math.max(0, Math.round((j.dueAt - clk.now) / 1000)) + ' s' })])); });
      if (!clk.jobs.length) jobs.appendChild(h('div', { class: 'empty', text: 'No scheduled transitions.' }));
      c.appendChild(card('Virtual clock', [
        h('div', { class: 'display num', text: new Date(clk.now).toLocaleString() }),
        h('div', { class: 'caption', text: 'Offset ' + Math.round(clk.offsetMs / 1000) + ' s from wall time' }),
        h('div', { class: 'row', style: 'flex-wrap:wrap' }, [adv('+30s', '30s'), adv('+1m', '1m'), adv('+5m', '5m'), adv('+1h', '1h'), adv('+1d', '1d'), adv('+30d', '30d'), btn('Reset clock', 'danger', function () { run(api('POST', '/_admin/clock/reset'), 'Clock reset').then(loadClock); })]),
        h('div', { class: 'label', text: 'Scheduled transitions' }), jobs
      ]));
      var variant = h('div', { class: 'seg', style: 'max-width:320px' }, ['plain', 'dot'].map(function (v) { return h('button', { class: s.cashfreeSignatureVariant === v ? 'on' : '', type: 'button', text: v === 'plain' ? 'timestamp+body' : 'timestamp.body', onclick: function () { run(api('PATCH', '/_admin/settings', { cashfreeSignatureVariant: v }), 'Saved').then(loadClock); } }); }));
      function toggle(key, label) { return btn(label + ': ' + (s[key] ? 'on' : 'off'), s[key] ? 'primary' : 'secondary', function () { var p = {}; p[key] = !s[key]; run(api('PATCH', '/_admin/settings', p), 'Saved').then(loadClock); }); }
      var nums = ['webhookDelayMs', 'lifecycleStepMs', 'pendingMs', 'reversalMs', 'validationDelayMs', 'settlementDelayMs', 'timeoutSleepMs', 'payoutTimeoutSleepMs'];
      c.appendChild(card('Settings', [
        h('div', { class: 'row', style: 'flex-wrap:wrap' }, [toggle('strictAuth', 'Strict auth'), toggle('lenientVrs', 'Lenient Secure ID')]),
        h('div', { class: 'label', text: 'Cashfree signature input' }), variant,
        h('div', { class: 'form' }, nums.map(function (k) { return field(k, input('set-' + k, '', String(s[k]))); }).concat([btn('Save timings', 'primary', function () { var p = {}; nums.forEach(function (k) { p[k] = Number($('set-' + k).value); }); run(api('PATCH', '/_admin/settings', p), 'Saved').then(loadClock); })]))
      ]));
      function money(p) { return (p / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR' }); }
      c.appendChild(card('Balances', [
        h('div', { class: 'kv' }, [h('span', { text: 'RazorpayX' }), h('span', { class: 'num', text: money(b.razorpayx) }), h('span', { text: 'Cashfree Payouts' }), h('span', { class: 'num', text: money(b.cashfree_payouts) })]),
        h('div', { class: 'form' }, [
          field('Account', select('bal-acc', ['razorpayx', 'cashfree_payouts'], 'razorpayx')),
          field('Top up (paise)', input('bal-amt', '10000000', '10000000')),
          btn('Top up', 'primary', function () { run(api('POST', '/_admin/balances', { account: $('bal-acc').value, amountPaise: Number($('bal-amt').value) }), 'Balance updated').then(loadClock); })
        ])
      ]));
      c.appendChild(card('Danger zone', [btn('Reset everything', 'danger', function () { if (confirm('Delete all entities, requests, webhooks, scenarios and reset the clock?')) run(api('POST', '/_admin/reset'), 'Reset done').then(function () { state.requests = []; renderRequests(); loadClock(); }); })]));
    });
  }

  var refreshT = null;
  function refreshSoon() {
    clearTimeout(refreshT);
    refreshT = setTimeout(function () {
      if (state.tab === 'entities') loadEntityTypes();
      if (state.tab === 'webhooks') loadWebhooks();
      if (state.tab === 'clock') loadClock();
    }, 300);
  }
  function stream() {
    var es = new EventSource('/_admin/stream');
    es.addEventListener('hello', function () { $('live').className = 'live'; });
    es.addEventListener('request', function (e) {
      var r = JSON.parse(e.data);
      state.requests.unshift(r);
      if (state.requests.length > 500) state.requests.length = 500;
      if (state.tab === 'requests') renderRequests(); else { state.newReq++; nav(); }
    });
    ['entity', 'webhook', 'scenario', 'settings', 'balance'].forEach(function (k) { es.addEventListener(k, refreshSoon); });
    es.addEventListener('clock', function (e) { var c = JSON.parse(e.data); $('clock').textContent = new Date(c.now).toLocaleString(); refreshSoon(); });
    es.addEventListener('reset', function () { state.requests = []; renderRequests(); refreshSoon(); });
    es.onerror = function () { $('live').className = 'chip bad'; };
  }

  api('GET', '/_admin/config').then(function (cfg) {
    state.config = cfg;
    $('store').textContent = 'store: ' + cfg.store;
    $('ports').textContent = 'api :' + cfg.ports.api + '  admin :' + cfg.ports.admin;
  });
  api('GET', '/_admin/clock').then(function (c) { $('clock').textContent = new Date(c.now).toLocaleString(); });
  $('req-filter').addEventListener('input', renderRequests);
  $('ent-filter').addEventListener('input', function () { if (state.entityType) loadEntities(); });
  $('wh-status').addEventListener('change', loadWebhooks);
  nav();
  loadRequests();
  stream();
})();
`;

const BODY = `
<div id="toast" class="toast"></div>
<div class="wrap">
  <header class="top">
    <div class="avatar">V</div>
    <div class="col grow" style="gap:2px">
      <div class="wordmark">Velvet <b>Pitch</b></div>
      <div class="h1">Payments <em style="font-style:italic;color:var(--accent)">emulator</em></div>
      <div class="row" style="flex-wrap:wrap">
        <span id="live" class="chip">connecting</span>
        <span id="store" class="chip"></span>
        <span id="ports" class="chip"></span>
      </div>
    </div>
    <span class="chip ink num" id="clock" style="height:40px;padding:0 16px"></span>
  </header>

  <div id="s-requests" class="section on">
    <div class="layout">
      <section class="glass col">
        <div class="spread"><h3 style="margin:0">Live requests</h3><input id="req-filter" class="input small" style="max-width:240px" placeholder="Filter"></div>
        <div id="req-list" class="list"></div>
      </section>
      <div id="req-detail" class="stack"><section class="glass"><div class="empty">Select a request to inspect it.</div></section></div>
    </div>
  </div>

  <div id="s-entities" class="section">
    <section class="glass col" style="margin-bottom:16px"><div id="ent-types" class="chips"></div></section>
    <div class="layout">
      <section class="glass col">
        <div class="spread"><h3 style="margin:0">Entities</h3><input id="ent-filter" class="input small" style="max-width:240px" placeholder="Search id or data"></div>
        <div id="ent-list" class="list"></div>
      </section>
      <div id="ent-detail" class="stack"><section class="glass"><div class="empty">Select an entity to see its state and transitions.</div></section></div>
    </div>
  </div>

  <div id="s-webhooks" class="section">
    <div class="layout">
      <div class="stack">
        <section class="glass col">
          <div class="spread"><h3 style="margin:0">Outbox</h3><select id="wh-status" class="input small" style="max-width:180px"><option value="">all</option><option>pending</option><option>delivered</option><option>failed</option><option>dropped</option></select></div>
          <div id="wh-list" class="list"></div>
        </section>
        <section class="glass col"><h3>Fault injection</h3><div id="wh-faults" class="col"></div></section>
      </div>
      <div id="wh-detail" class="stack"></div>
    </div>
  </div>

  <div id="s-scenarios" class="section"><div id="sc-body" class="stack"></div></div>
  <div id="s-clock" class="section"><div id="clk-body" class="stack"></div></div>
</div>
<nav id="nav" class="nav"></nav>
`;

export function inspectorPage(): string {
  return shell('Payments emulator', BODY, SCRIPT, CSS);
}
