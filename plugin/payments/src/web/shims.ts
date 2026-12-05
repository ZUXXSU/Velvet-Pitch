import { CASHFREE_FAIL_REASONS, RAZORPAY_FAIL_REASONS } from '../scenarios.js';
import { modalScript } from './modal.js';

export function razorpayFailReasons(): Array<{ value: string; label: string; outcome?: string }> {
  return Object.values(RAZORPAY_FAIL_REASONS).map((r) => ({ value: r.reason, label: r.reason.replace(/_/g, ' ') }));
}

export function cashfreeFailReasons(): Array<{ value: string; label: string; outcome?: string }> {
  return [
    ...Object.values(CASHFREE_FAIL_REASONS).map((r) => ({ value: r.code, label: r.code.replace(/_/g, ' ').toLowerCase() })),
    { value: 'USER_DROPPED', label: 'user dropped', outcome: 'drop' },
  ];
}

const RAZORPAY_BODY = `
function hzPost(path, body) {
  return fetch(HZ_ORIGIN + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit' })
    .then(function (r) { return r.json(); });
}
function hzGet(path) {
  return fetch(HZ_ORIGIN + path, { credentials: 'omit' }).then(function (r) { return r.json(); });
}
function hzPostForm(url, fields) {
  var f = document.createElement('form');
  f.method = 'POST';
  f.action = url;
  f.style.display = 'none';
  Object.keys(fields).forEach(function (k) {
    var i = document.createElement('input');
    i.type = 'hidden';
    i.name = k;
    i.value = fields[k] === undefined || fields[k] === null ? '' : String(fields[k]);
    f.appendChild(i);
  });
  document.body.appendChild(f);
  f.submit();
}
function hzErrorFields(err) {
  err = err || {};
  return {
    'error[code]': err.code,
    'error[description]': err.description,
    'error[source]': err.source,
    'error[step]': err.step,
    'error[reason]': err.reason,
    'error[metadata]': JSON.stringify(err.metadata || {})
  };
}
function Razorpay(options) {
  if (!(this instanceof Razorpay)) return new Razorpay(options);
  if (!options || !options.key) throw new Error('No key passed');
  this.options = options;
  this._ev = {};
  this._modal = null;
}
Razorpay.prototype.on = function (name, cb) { this._ev[name] = cb; return this; };
Razorpay.prototype.off = function (name) { delete this._ev[name]; return this; };
Razorpay.prototype.close = function () { if (this._modal) { this._modal.close(); this._modal = null; } };
Razorpay.prototype.open = function () {
  var self = this;
  var o = this.options;
  var prefill = o.prefill || {};
  var q = '?key=' + encodeURIComponent(o.key) + (o.order_id ? '&order_id=' + encodeURIComponent(o.order_id) : '') + (o.amount ? '&amount=' + encodeURIComponent(o.amount) : '') + (o.currency ? '&currency=' + encodeURIComponent(o.currency) : '');
  var modalCfg = o.modal || {};
  hzGet('/_checkout/razorpay/preview' + q).then(function (info) {
    self._modal = window.__velvetPayModal({
      brand: 'razorpay',
      brandLabel: 'Razorpay Checkout',
      merchant: o.name || info.merchant,
      description: o.description || '',
      amount: info.amount !== undefined && info.amount !== null ? info.amount : o.amount,
      currency: info.currency || o.currency || 'INR',
      reference: o.order_id || '',
      methods: ['upi', 'card', 'netbanking'],
      defaults: {
        vpa: prefill.vpa || 'success@razorpay',
        vpaHint: 'success@razorpay succeeds, failure@razorpay fails',
        card: '4100280000001007',
        cardHint: 'Failure cards from the Razorpay test list fail with their real reason'
      },
      failReasons: HZ_REASONS,
      initialError: info.ok ? null : (info.error && info.error.description) || 'Checkout could not be loaded',
      onDismiss: function () { if (modalCfg.ondismiss) modalCfg.ondismiss(); },
      onAction: function (choice) {
        choice.key = o.key;
        choice.order_id = o.order_id;
        choice.amount = o.amount;
        choice.currency = o.currency;
        choice.email = prefill.email;
        choice.contact = prefill.contact;
        choice.description = o.description;
        return hzPost('/_checkout/razorpay/pay', choice).then(function (r) {
          if (r.ok) {
            return {
              ok: true,
              message: r.pending ? 'Payment submitted, awaiting confirmation' : 'Payment successful',
              after: function () {
                self._modal = null;
                if (o.callback_url && o.redirect) return hzPostForm(o.callback_url, r.handler);
                if (typeof o.handler === 'function') o.handler(r.handler);
              }
            };
          }
          if (r.dismissed) {
            return { dismissed: true, after: function () { self._modal = null; if (modalCfg.ondismiss) modalCfg.ondismiss(); } };
          }
          var payload = { error: r.error };
          if (self._ev['payment.failed']) self._ev['payment.failed'](payload);
          if (o.callback_url && o.redirect) {
            return { ok: false, message: r.error && r.error.description, closeAfter: true, after: function () { hzPostForm(o.callback_url, hzErrorFields(r.error)); } };
          }
          return { ok: false, message: (r.error && r.error.description) || 'Payment failed' };
        });
      }
    });
  }, function () {
    if (self._ev['payment.failed']) self._ev['payment.failed']({ error: { code: 'BAD_REQUEST_ERROR', description: 'Checkout could not be reached', source: 'NA', step: 'NA', reason: 'NA', metadata: {} } });
  });
};
Razorpay.version = 'velvet-emulator';
window.Razorpay = Razorpay;
`;

const CASHFREE_BODY = `
function hzPost(path, body) {
  return fetch(HZ_ORIGIN + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit' })
    .then(function (r) { return r.json(); });
}
function hzGet(path) {
  return fetch(HZ_ORIGIN + path, { credentials: 'omit' }).then(function (r) { return r.json(); });
}
function hzNavigate(url, target) {
  if (target === '_blank') { window.open(url, '_blank'); return; }
  if (target === '_top' && window.top) { window.top.location.href = url; return; }
  window.location.href = url;
}
function Cashfree(config) {
  if (!(this instanceof Cashfree)) return new Cashfree(config);
  this.mode = (config && config.mode) || 'sandbox';
}
Cashfree.prototype.version = function () { return '3.0.0-velvet'; };
Cashfree.prototype.create = function () { throw new Error('Velvet Pitch payments emulator: Cashfree components are not emulated, use checkout()'); };
Cashfree.prototype.checkout = function (opts) {
  opts = opts || {};
  var target = opts.redirectTarget || '_self';
  var sid = opts.paymentSessionId || '';
  return new Promise(function (resolve) {
    hzGet('/_checkout/cashfree/session?payment_session_id=' + encodeURIComponent(sid)).then(function (info) {
      window.__velvetPayModal({
        brand: 'cashfree',
        brandLabel: 'Cashfree Checkout',
        merchant: info.merchant,
        description: info.order_note || '',
        amount: info.amount_paise,
        currency: info.currency || 'INR',
        reference: info.order_id || '',
        methods: ['upi', 'card', 'netbanking'],
        defaults: {
          vpa: 'testsuccess@gocash',
          vpaHint: 'testsuccess@gocash succeeds, testfailure@gocash fails, testinvalid@gocash is invalid',
          card: '4706131211212123',
          expiry: '03 / 28',
          cvv: '123'
        },
        failReasons: HZ_REASONS,
        initialError: info.ok ? null : (info.error && info.error.message) || 'payment_session_id is invalid',
        onDismiss: function () { resolve({ error: { code: 'payment_aborted', message: 'Customer closed the checkout', type: 'user_aborted' } }); },
        onAction: function (choice) {
          choice.payment_session_id = sid;
          return hzPost('/_checkout/cashfree/pay', choice).then(function (r) {
            function finish() {
              if (target === '_modal' || !r.return_url) {
                if (r.ok) resolve({ paymentDetails: { paymentMessage: r.message || 'Payment finished. Check status.' } });
                else resolve({ error: r.error });
                return;
              }
              resolve({ redirect: true });
              hzNavigate(r.return_url, target);
            }
            if (r.ok) return { ok: true, message: r.pending ? 'Payment pending' : 'Payment successful', after: finish };
            if (r.dismissed) return { dismissed: true, after: function () { resolve({ error: r.error }); } };
            return { ok: false, message: (r.error && r.error.message) || 'Payment failed', closeAfter: true, after: finish };
          });
        }
      });
    }, function () {
      resolve({ error: { code: 'network_error', message: 'Checkout could not be reached', type: 'api_connection_error' } });
    });
  });
};
Cashfree.load = function (config) { return Promise.resolve(new Cashfree(config)); };
window.Cashfree = Cashfree;
`;

function wrap(origin: string, reasons: unknown, body: string): string {
  return `(function () {\nif (typeof window === 'undefined') return;\nvar HZ_ORIGIN = ${JSON.stringify(origin)};\nvar HZ_REASONS = ${JSON.stringify(reasons)};\n${modalScript()}\n${body}\n})();\n`;
}

export function razorpayShim(origin: string): string {
  return wrap(origin, razorpayFailReasons(), RAZORPAY_BODY);
}

export function cashfreeShim(origin: string): string {
  return wrap(origin, cashfreeFailReasons(), CASHFREE_BODY);
}
