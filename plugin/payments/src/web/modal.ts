import { COMPONENT_CSS, FONT_HREF, MODAL_CSS, tokens } from './velvet.js';

const MODAL_BODY = `
var HZ_SVG = {
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" width="22" height="22"><path d="M5 12l5 5 9-10"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" width="22" height="22"><path d="M12 7v6M12 17h.01"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 3L5 14h6l-1 7 8-11h-6l1-7z"/></svg>'
};
var HZ_LABELS = { upi: 'UPI', card: 'Card', netbanking: 'Netbanking' };
var HZ_BANKS = [['HDFC', 'HDFC'], ['ICIC', 'ICICI'], ['SBIN', 'SBI'], ['UTIB', 'Axis'], ['KKBK', 'Kotak'], ['3333', 'TEST Bank']];
function hzFmt(paise, currency) {
  var n = Math.round(Number(paise) || 0);
  var neg = n < 0;
  n = Math.abs(n);
  var r = String(Math.floor(n / 100));
  var p = String(n % 100);
  if (p.length < 2) p = '0' + p;
  var last3 = r.slice(-3);
  var rest = r.slice(0, -3);
  var groups = '';
  while (rest.length > 2) { groups = ',' + rest.slice(-2) + groups; rest = rest.slice(0, -2); }
  var whole = rest ? rest + groups + ',' + last3 : last3;
  var sym = !currency || currency === 'INR' ? '₹' : currency + ' ';
  return (neg ? '-' : '') + sym + whole + '.' + p;
}
function hzEl(tag, cls, html) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined && html !== null) e.innerHTML = html;
  return e;
}
function hzTxt(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  e.textContent = text === undefined || text === null ? '' : String(text);
  return e;
}
function hzFont() {
  if (document.querySelector('link[data-hz-font]')) return;
  var l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = HZ_FONT;
  l.setAttribute('data-hz-font', '1');
  (document.head || document.documentElement).appendChild(l);
}
window.__velvetPayModal = function (opts) {
  opts = opts || {};
  hzFont();
  var host = document.createElement('div');
  host.setAttribute('data-velvet-pay', opts.brand || 'pay');
  if (!opts.embedded) host.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483647;';
  var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
  var style = document.createElement('style');
  style.textContent = HZ_CSS;
  root.appendChild(style);
  var scrim = hzEl('div', 'scrim hz' + (opts.embedded ? ' embedded' : ''));
  var sheet = hzEl('div', 'glass xl sheet col');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  scrim.appendChild(sheet);
  root.appendChild(scrim);

  var brand = hzEl('div', 'brandline');
  brand.appendChild(hzTxt('span', 'wordmark', 'Velvet Pitch'));
  brand.appendChild(hzTxt('span', 'sparkles', '\\u2726 \\u2727 \\u2726'));
  sheet.appendChild(brand);
  var head = hzEl('div', 'row');
  var merchant = String(opts.merchant || 'Merchant');
  var avatar = hzTxt('div', 'avatar', merchant.charAt(0).toUpperCase());
  var titleCol = hzEl('div', 'col grow');
  titleCol.style.gap = '2px';
  titleCol.appendChild(hzTxt('div', 'title', merchant));
  var sub = hzEl('div', 'row');
  sub.appendChild(hzTxt('span', 'caption', opts.brandLabel || 'Checkout'));
  sub.appendChild(hzTxt('span', 'chip', 'Test mode'));
  titleCol.appendChild(sub);
  var closeBtn = hzEl('button', 'icon-btn', HZ_SVG.close);
  closeBtn.setAttribute('aria-label', 'Dismiss');
  head.appendChild(avatar);
  head.appendChild(titleCol);
  if (!opts.hideClose) head.appendChild(closeBtn);
  sheet.appendChild(head);

  var amt = hzTxt('div', 'display num amount', hzFmt(opts.amount, opts.currency));
  sheet.appendChild(amt);
  if (opts.description) sheet.appendChild(hzTxt('div', 'muted', opts.description));
  var chips = hzEl('div', 'row');
  chips.style.flexWrap = 'wrap';
  if (opts.reference) chips.appendChild(hzTxt('span', 'chip', opts.reference));
  if (opts.badge) chips.appendChild(hzTxt('span', 'chip ink', opts.badge));
  if (chips.childNodes.length) sheet.appendChild(chips);

  var methods = opts.methods && opts.methods.length ? opts.methods : ['upi', 'card', 'netbanking'];
  var method = methods[0];
  var bank = 'HDFC';
  var seg = hzEl('div', 'seg');
  var panels = {};
  var segBtns = {};
  methods.forEach(function (m) {
    var b = hzTxt('button', m === method ? 'on' : '', HZ_LABELS[m] || m);
    b.type = 'button';
    b.onclick = function () {
      method = m;
      methods.forEach(function (x) {
        segBtns[x].className = x === m ? 'on' : '';
        panels[x].className = 'panel col' + (x === m ? ' on' : '');
      });
    };
    segBtns[m] = b;
    seg.appendChild(b);
  });
  sheet.appendChild(seg);
  var defaults = opts.defaults || {};

  var upi = hzEl('div', 'panel col');
  var vpa = hzEl('input', 'input');
  vpa.placeholder = 'UPI ID';
  vpa.value = defaults.vpa || '';
  vpa.autocomplete = 'off';
  upi.appendChild(vpa);
  if (defaults.vpaHint) upi.appendChild(hzTxt('div', 'caption', defaults.vpaHint));
  panels.upi = upi;

  var card = hzEl('div', 'panel col');
  var num = hzEl('input', 'input num');
  num.placeholder = 'Card number';
  num.inputMode = 'numeric';
  num.value = defaults.card || '';
  var g2 = hzEl('div', 'grid2');
  var exp = hzEl('input', 'input num');
  exp.placeholder = 'MM / YY';
  exp.value = defaults.expiry || '12 / 30';
  var cvv = hzEl('input', 'input num');
  cvv.placeholder = 'CVV';
  cvv.value = defaults.cvv || '123';
  g2.appendChild(exp);
  g2.appendChild(cvv);
  card.appendChild(num);
  card.appendChild(g2);
  if (defaults.cardHint) card.appendChild(hzTxt('div', 'caption', defaults.cardHint));
  panels.card = card;

  var nb = hzEl('div', 'panel col');
  var banks = hzEl('div', 'banks');
  var bankBtns = [];
  HZ_BANKS.forEach(function (pair) {
    var b = hzTxt('button', pair[0] === bank ? 'on' : '', pair[1]);
    b.type = 'button';
    b.onclick = function () {
      bank = pair[0];
      bankBtns.forEach(function (x) { x.className = x === b ? 'on' : ''; });
    };
    bankBtns.push(b);
    banks.appendChild(b);
  });
  nb.appendChild(banks);
  panels.netbanking = nb;

  methods.forEach(function (m) {
    if (!panels[m]) panels[m] = hzEl('div', 'panel col');
    panels[m].className = 'panel col' + (m === method ? ' on' : '');
    sheet.appendChild(panels[m]);
  });

  var status = hzEl('div', 'status');
  sheet.appendChild(status);

  var pay = hzEl('button', 'pill-btn primary');
  pay.type = 'button';
  pay.appendChild(hzTxt('span', '', opts.payLabel || 'Pay ' + hzFmt(opts.amount, opts.currency)));
  pay.appendChild(hzEl('span', 'chip-circle', HZ_SVG.arrow));
  sheet.appendChild(pay);

  var reasons = opts.failReasons || [];
  var failRow = hzEl('div', 'row fail-row');
  var sel = hzEl('select', 'input small');
  reasons.forEach(function (r) {
    var o = document.createElement('option');
    o.value = r.value;
    o.textContent = r.label;
    sel.appendChild(o);
  });
  var fail = hzEl('button', 'pill-btn small danger');
  fail.type = 'button';
  fail.textContent = 'Fail';
  failRow.appendChild(sel);
  failRow.appendChild(fail);
  if (reasons.length) sheet.appendChild(failRow);

  var dismiss = hzEl('button', 'pill-btn secondary');
  dismiss.type = 'button';
  dismiss.appendChild(hzTxt('span', '', opts.dismissLabel || 'Dismiss'));
  dismiss.appendChild(hzEl('span', 'chip-circle', HZ_SVG.close));
  if (!opts.hideDismiss) sheet.appendChild(dismiss);

  var foot = hzTxt('div', 'caption foot', opts.footer || 'Simulated by Velvet Pitch Local Payments. No real money moves.');
  sheet.appendChild(foot);

  var buttons = [pay, fail, dismiss, closeBtn];
  var closed = false;
  function setBusy(on, text) {
    buttons.forEach(function (b) { b.disabled = !!on; });
    if (on) {
      status.className = 'status on';
      status.innerHTML = '';
      status.appendChild(hzEl('span', 'spinner'));
      status.appendChild(hzTxt('span', 'msg', text || 'Processing'));
    }
  }
  function show(kind, text) {
    status.className = 'status on ' + kind;
    status.innerHTML = '';
    status.appendChild(hzEl('span', 'result-icon ' + kind, kind === 'ok' ? HZ_SVG.check : HZ_SVG.alert));
    status.appendChild(hzTxt('span', 'msg', text));
  }
  function choice(outcome, reason) {
    return {
      outcome: outcome,
      reason: reason,
      method: method,
      vpa: method === 'upi' ? vpa.value.trim() : undefined,
      card: method === 'card' ? { number: num.value.replace(/[^0-9]/g, ''), expiry: exp.value, cvv: cvv.value } : undefined,
      bank: method === 'netbanking' ? bank : undefined
    };
  }
  function act(outcome, reason) {
    if (closed) return;
    setBusy(true, outcome === 'success' ? 'Processing payment' : 'Simulating ' + (reason || outcome));
    Promise.resolve()
      .then(function () { return opts.onAction(choice(outcome, reason)); })
      .then(function (r) {
        r = r || {};
        if (r.ok) {
          show('ok', r.message || 'Payment successful');
          setTimeout(function () { api.close(); if (r.after) r.after(); }, r.delay === undefined ? 900 : r.delay);
        } else if (r.dismissed) {
          api.close();
          if (r.after) r.after();
        } else {
          show('bad', r.message || 'Payment failed');
          setBusy(false);
          if (r.closeAfter) setTimeout(function () { api.close(); if (r.after) r.after(); }, 1400);
        }
      }, function (err) {
        show('bad', String((err && err.message) || err || 'Something went wrong'));
        setBusy(false);
      });
  }
  function doDismiss() {
    if (closed) return;
    api.close();
    if (opts.onDismiss) opts.onDismiss();
  }
  function onKey(e) { if (e.key === 'Escape' && !opts.embedded) doDismiss(); }
  pay.onclick = function () { act('success'); };
  fail.onclick = function () {
    var picked = reasons.filter(function (r) { return r.value === sel.value; })[0] || {};
    act(picked.outcome || 'fail', picked.outcome ? undefined : sel.value);
  };
  dismiss.onclick = doDismiss;
  closeBtn.onclick = doDismiss;
  document.addEventListener('keydown', onKey);
  var api = {
    close: function () {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      if (opts.embedded) { buttons.forEach(function (b) { b.disabled = true; }); return; }
      if (host.parentNode) host.parentNode.removeChild(host);
    },
    error: function (msg) { show('bad', msg); },
    busy: setBusy,
    root: root
  };
  (opts.mount || document.body || document.documentElement).appendChild(host);
  if (opts.initialError) {
    show('bad', opts.initialError);
    pay.disabled = true;
    fail.disabled = true;
  }
  return api;
};
`;

export function modalScript(): string {
  const css = `${tokens(':host')}\n${COMPONENT_CSS}\n${MODAL_CSS}`;
  return `var HZ_CSS = ${JSON.stringify(css)};\nvar HZ_FONT = ${JSON.stringify(FONT_HREF)};\n${MODAL_BODY}`;
}
