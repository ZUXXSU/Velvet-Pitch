import { escapeHtml, inr } from '../util.js';
import { COMPONENT_CSS, FONT_HREF, PAGE_CSS, tokens } from './velvet.js';
import { modalScript } from './modal.js';

export function shell(title: string, bodyHtml: string, script = '', extraCss = ''): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="${FONT_HREF}">
<style>
${tokens(':root')}
${COMPONENT_CSS}
${PAGE_CSS}
${extraCss}
</style>
</head>
<body class="hz">
${bodyHtml}
${script ? `<script>${script.replace(/<\/script/gi, '<\\/script')}</script>` : ''}
</body>
</html>`;
}

export interface HostedCheckout {
  title: string;
  brand: 'razorpay' | 'cashfree';
  brandLabel: string;
  merchant: string;
  description?: string;
  amountPaise: number;
  currency: string;
  reference?: string;
  badge?: string;
  actionUrl: string;
  extra?: Record<string, unknown>;
  failReasons: Array<{ value: string; label: string; outcome?: string }>;
  defaults: Record<string, string>;
  initialError?: string;
  cancelUrl?: string;
}

export function hostedCheckoutPage(c: HostedCheckout): string {
  const cfg = {
    brand: c.brand,
    brandLabel: c.brandLabel,
    merchant: c.merchant,
    description: c.description ?? '',
    amount: c.amountPaise,
    currency: c.currency,
    reference: c.reference ?? '',
    badge: c.badge,
    failReasons: c.failReasons,
    defaults: c.defaults,
    initialError: c.initialError,
    embedded: true,
  };
  const script = `${modalScript()}
(function () {
  var CFG = ${JSON.stringify(cfg)};
  var ACTION = ${JSON.stringify(c.actionUrl)};
  var EXTRA = ${JSON.stringify(c.extra ?? {})};
  var CANCEL = ${JSON.stringify(c.cancelUrl ?? '')};
  function submitForm(form) {
    var f = document.createElement('form');
    f.method = form.method || 'POST';
    f.action = form.url;
    f.style.display = 'none';
    Object.keys(form.fields || {}).forEach(function (k) {
      var i = document.createElement('input');
      i.type = 'hidden';
      i.name = k;
      i.value = form.fields[k] === null || form.fields[k] === undefined ? '' : String(form.fields[k]);
      f.appendChild(i);
    });
    document.body.appendChild(f);
    f.submit();
  }
  function go(r) {
    if (r.form) return submitForm(r.form);
    if (r.redirect) window.location.href = r.redirect;
  }
  CFG.onDismiss = function () {
    if (CANCEL) { window.location.href = CANCEL; return; }
    document.getElementById('hz-dismissed').style.display = 'block';
  };
  CFG.onAction = function (choice) {
    Object.keys(EXTRA).forEach(function (k) { choice[k] = EXTRA[k]; });
    return fetch(ACTION, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(choice) })
      .then(function (res) { return res.json(); })
      .then(function (r) {
        if (r.ok) return { ok: true, message: r.message || 'Payment successful', delay: 700, after: function () { go(r); } };
        if (r.dismissed) return { dismissed: true, after: function () { if (r.redirect || r.form) go(r); else CFG.onDismiss(); } };
        var msg = (r.error && (r.error.description || r.error.message)) || 'Payment failed';
        return { ok: false, message: msg, closeAfter: !!(r.redirect || r.form), after: function () { go(r); } };
      });
  };
  window.__velvetPayModal(CFG);
})();`;
  const body = `<div id="hz-dismissed" class="glass" style="display:none;max-width:440px;margin:24px auto;text-align:center">
<div class="title">Checkout closed</div>
<div class="caption" style="margin-top:6px">You can close this tab or reload to try again.</div>
</div>`;
  return shell(c.title, body, script);
}

export function resultPage(kind: 'ok' | 'bad' | 'info', title: string, message: string, details: Array<[string, string]> = []): string {
  const icon =
    kind === 'ok'
      ? '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>'
      : '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 7v6M12 17h.01"/></svg>';
  const color = kind === 'ok' ? 'var(--success)' : kind === 'bad' ? 'var(--danger)' : 'var(--info)';
  const rows = details
    .map(([k, v]) => `<div class="spread"><span class="caption">${escapeHtml(k)}</span><span class="label num">${escapeHtml(v)}</span></div>`)
    .join('');
  const body = `<main style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px">
<section class="glass xl col" style="max-width:440px;width:100%;text-align:center;align-items:center;gap:12px">
<div class="brandline"><span class="wordmark">Velvet <b>Pitch</b></span><span class="sparkles" aria-hidden="true">&#10022; &#10023; &#10022;</span></div>
<div style="width:64px;height:64px;border-radius:50%;background:${color};color:#fff;display:flex;align-items:center;justify-content:center">${icon}</div>
<div class="h2">${escapeHtml(title)}</div>
<div class="muted">${escapeHtml(message)}</div>
${rows ? `<div class="col" style="width:100%;margin-top:8px">${rows}</div>` : ''}
<div class="caption" style="margin-top:8px">Simulated by Velvet Pitch Local Payments</div>
</section>
</main>`;
  return shell(title, body);
}

export interface DigilockerView {
  reference: string;
  verificationId: string;
  documents: string[];
  status: string;
  merchant: string;
  error?: string;
  values?: { mobile?: string; name?: string; dob?: string; gender?: string; aadhaarLast4?: string };
}

export function digilockerPage(v: DigilockerView): string {
  const val = v.values ?? {};
  const pending = v.status === 'PENDING';
  const docs = v.documents.map((d) => `<span class="chip">${escapeHtml(d)}</span>`).join('');
  const gender = val.gender ?? 'M';
  const body = `<main style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px">
<form method="POST" action="" class="glass xl col" style="max-width:460px;width:100%;gap:12px">
<div class="brandline" style="align-self:center"><span class="wordmark">Velvet <b>Pitch</b></span><span class="sparkles" aria-hidden="true">&#10022; &#10023; &#10022;</span></div>
<div class="row">
<div class="avatar">D</div>
<div class="col grow" style="gap:2px">
<div class="title">DigiLocker</div>
<div class="row"><span class="caption">Consent requested by ${escapeHtml(v.merchant)}</span><span class="chip">Test mode</span></div>
</div>
</div>
<div class="h2">Share your documents</div>
<div class="muted">Allow ${escapeHtml(v.merchant)} to fetch these documents from your DigiLocker account.</div>
<div class="row" style="flex-wrap:wrap">${docs}<span class="chip ink num">Ref ${escapeHtml(v.reference)}</span></div>
${v.error ? `<div class="glass" style="padding:14px 18px;color:var(--danger)">${escapeHtml(v.error)}</div>` : ''}
${
  pending
    ? `<label class="label">Mobile linked to DigiLocker</label>
<input class="input num" name="mobile" inputmode="numeric" value="${escapeHtml(val.mobile ?? '9988001234')}" autocomplete="off">
<div class="caption">Numbers starting with 9988 have a DigiLocker account in the sandbox.</div>
<label class="label">Name on Aadhaar</label>
<input class="input" name="name" value="${escapeHtml(val.name ?? 'Test Creator')}">
<div class="grid2" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
<div class="col"><label class="label">Date of birth</label><input class="input num" type="date" name="dob" value="${escapeHtml(val.dob ?? '1995-01-01')}"></div>
<div class="col"><label class="label">Aadhaar last 4</label><input class="input num" name="aadhaarLast4" maxlength="4" value="${escapeHtml(val.aadhaarLast4 ?? '1234')}"></div>
</div>
<label class="label">Gender</label>
<select class="input" name="gender">
<option value="M"${gender === 'M' ? ' selected' : ''}>Male</option>
<option value="F"${gender === 'F' ? ' selected' : ''}>Female</option>
<option value="O"${gender === 'O' ? ' selected' : ''}>Other</option>
</select>
<button class="pill-btn primary" type="submit" name="decision" value="allow"><span>Allow access</span><span class="chip-circle"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></button>
<div class="row">
<button class="pill-btn danger small grow" type="submit" name="decision" value="deny">Deny</button>
<button class="pill-btn secondary small grow" type="submit" name="decision" value="expire">Let it expire</button>
</div>`
    : `<div class="glass" style="padding:14px 18px">This request is <b>${escapeHtml(v.status)}</b>.</div>`
}
<div class="caption" style="text-align:center">Simulated by Velvet Pitch Local Payments. No real DigiLocker data is used.</div>
</form>
</main>`;
  return shell('DigiLocker consent', body);
}

export function aadhaarXml(reference: string, name: string, dob: string, gender: string, last4: string): string {
  const e = escapeHtml;
  return `<?xml version="1.0" encoding="UTF-8"?>
<OfflinePaperlessKyc referenceId="${e(reference)}">
<UidData>
<Poi dob="${e(dob)}" gender="${e(gender)}" name="${e(name)}"/>
<Poa careof="S/O: TEST GUARDIAN" country="India" dist="Mumbai Suburban" house="12" landmark="Near Test Park" loc="Bandra West" pc="400050" po="Bandra West" state="Maharashtra" street="Hill Road" subdist="Andheri" vtc="Mumbai"/>
<Pht></Pht>
<MaskedUid>xxxxxxxx${e(last4)}</MaskedUid>
</UidData>
</OfflinePaperlessKyc>`;
}

export function formatAmount(paise: number): string {
  return inr(paise);
}
