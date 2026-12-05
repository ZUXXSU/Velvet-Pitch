import Handlebars from 'handlebars';
import { APP_NAME } from '../../../common/app-name.js';

export type MailTemplateName =
  | 'otp'
  | 'password_reset'
  | 'brand_invite'
  | 'staff_invite'
  | 'welcome_creator'
  | 'welcome_brand'
  | 'notification'
  | 'job_ready'
  | 'generic';

export interface RenderedMail {
  subject: string;
  html: string;
  text: string;
}

interface TemplateSource {
  subject: string;
  html: string;
  text: string;
}

const hb = Handlebars.create();

hb.registerHelper('cta', (url: unknown, label: unknown) => {
  const href = hb.escapeExpression(String(url ?? ''));
  const text = hb.escapeExpression(String(label ?? 'Open'));
  if (!href) return '';
  return new hb.SafeString(
    `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:28px 0"><tr><td align="center" bgcolor="#D6277F" style="background:#D6277F;background-image:linear-gradient(135deg,#FF4D9D,#D6277F);border-radius:999px;box-shadow:0 8px 20px rgba(214,39,127,.35)">` +
      `<a href="${href}" style="display:inline-block;padding:16px 30px;font-family:Figtree,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:999px;border:1px solid #FF8DC2">${text} &nbsp;&rarr;</a>` +
      `</td></tr></table>`,
  );
});

const LAYOUT = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>{{subject}}</title>
</head>
<body style="margin:0;padding:0;background:#FFDDEB;font-family:Figtree,'Segoe UI',Helvetica,Arial,sans-serif;color:#2B0F20">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FFDDEB;background-image:linear-gradient(180deg,#FFB3D1 0%,#FFDDEB 45%,#EFE2FF 100%);padding:32px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px">
<tr><td align="center" style="padding:0 8px 18px"><table role="presentation" cellspacing="0" cellpadding="0"><tr><td width="56" height="56" style="width:56px;height:56px"><img src="{{logoUrl}}" width="56" height="56" alt="{{appName}}" style="display:block;border:0;width:56px;height:56px;border-radius:28px"></td><td style="padding-left:12px;font-family:'Great Vibes','Snell Roundhand','Apple Chancery',cursive;font-size:36px;line-height:56px;color:#8E1559">{{appName}}</td></tr></table></td></tr>
<tr><td style="background:#FFFFFF;border:1px solid #F3D3E3;border-radius:32px;padding:32px 28px;box-shadow:0 14px 36px rgba(255,77,157,.22)">
{{{body}}}
</td></tr>
<tr><td style="padding:20px 12px;font-size:12px;line-height:16px;color:#7E5C70;text-align:center">
<span style="font-family:'Great Vibes','Snell Roundhand','Apple Chancery',cursive;font-size:22px;line-height:26px;color:#8E1559">{{appName}}</span><br><span style="color:#FF4D9D;letter-spacing:6px">&#10022; &#9825; &#10022;</span><br>
{{appName}} · Managed influencer marketplace, India<br>
You received this email because of activity on your {{appName}} account.
{{#if privacyUrl}}<br><a href="{{privacyUrl}}" style="color:#D6277F">Privacy notice &amp; grievance officer</a>{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

const P = (inner: string) => `<p style="margin:0 0 14px;font-size:15px;line-height:22px">${inner}</p>`;
const H = (inner: string) => `<h1 style="margin:0 0 16px;font-family:Fraunces,Georgia,'Times New Roman',serif;font-size:24px;line-height:30px;font-weight:600;color:#2B0F20">${inner}</h1>`;

const TEMPLATES: Record<MailTemplateName, TemplateSource> = {
  otp: {
    subject: '{{code}} is your {{appName}} code',
    html:
      H('Your verification code') +
      P('Use this code to {{#if (eq purpose "signup")}}finish signing up{{else}}sign in{{/if}}. It expires in {{ttlMinutes}} minutes.') +
      `<div style="margin:24px 0;padding:18px 0;text-align:center;background:#FFF0F6;border:1px solid #F3D3E3;color:#D6277F;border-radius:28px;font-size:34px;font-weight:600;letter-spacing:10px;font-variant-numeric:tabular-nums">{{code}}</div>` +
      P('<span style="color:#7E5C70">Never share this code. {{appName}} staff will never ask for it.</span>'),
    text: 'Your {{appName}} code is {{code}}. It expires in {{ttlMinutes}} minutes. Never share this code.',
  },
  password_reset: {
    subject: 'Reset your {{appName}} password',
    html:
      H('Reset your password') +
      P('Hi {{name}}, we received a request to reset your password. This link expires in {{ttlMinutes}} minutes.') +
      '{{cta resetUrl "Reset password"}}' +
      P('<span style="color:#7E5C70">If you did not request this, you can ignore this email — your password stays the same.</span>'),
    text: 'Hi {{name}}, reset your {{appName}} password here (expires in {{ttlMinutes}} minutes): {{resetUrl}}\nIf you did not request this, ignore this email.',
  },
  brand_invite: {
    subject: '{{inviterName}} invited you to {{brandName}} on {{appName}}',
    html:
      H('Join {{brandName}}') +
      P('{{inviterName}} invited you to join <strong>{{brandName}}</strong> on {{appName}} as <strong>{{roleLabel}}</strong>.') +
      '{{cta acceptUrl "Accept invite"}}' +
      P('<span style="color:#7E5C70">This invite expires on {{expiresOn}}.</span>'),
    text: '{{inviterName}} invited you to join {{brandName}} on {{appName}} as {{roleLabel}}. Accept: {{acceptUrl}} (expires {{expiresOn}}).',
  },
  staff_invite: {
    subject: 'You have been added to the {{appName}} admin console',
    html:
      H('Welcome to the team') +
      P('Hi {{name}}, {{inviterName}} added you to the {{appName}} admin console with the roles: <strong>{{roles}}</strong>.') +
      P('Set your password and enrol a passkey or authenticator app — MFA is required for staff accounts.') +
      '{{cta setupUrl "Set up account"}}',
    text: 'Hi {{name}}, {{inviterName}} added you to the {{appName}} admin console ({{roles}}). Set up your account (MFA required): {{setupUrl}}',
  },
  welcome_creator: {
    subject: 'Welcome to {{appName}}, {{name}}',
    html:
      H('Welcome, {{name}}') +
      P('Your creator profile is live. You have <strong>{{credits}} free credits</strong> this month to apply to campaigns.') +
      P('Connect Instagram or YouTube to unlock verified stats and a higher trust score.') +
      '{{cta appUrl "Explore campaigns"}}',
    text: 'Welcome to {{appName}}, {{name}}! You have {{credits}} free credits this month. Explore campaigns: {{appUrl}}',
  },
  welcome_brand: {
    subject: '{{brandName}} is on {{appName}}',
    html:
      H('Welcome, {{brandName}}') +
      P('Hi {{name}}, your brand workspace is ready. Our team verifies your GSTIN shortly; meanwhile you can draft your first campaign or ask us to run one for you.') +
      '{{cta appUrl "Open workspace"}}',
    text: 'Hi {{name}}, the {{brandName}} workspace on {{appName}} is ready: {{appUrl}}',
  },
  notification: {
    subject: '{{title}}',
    html: H('{{title}}') + P('{{body}}') + '{{#if url}}{{cta url "Open {{appName}}"}}{{/if}}',
    text: '{{title}}\n\n{{body}}{{#if url}}\n\n{{url}}{{/if}}',
  },
  job_ready: {
    subject: 'Your {{label}} is ready',
    html:
      H('Your {{label}} is ready') +
      P('The file you requested has been generated. The download link is valid for a limited time.') +
      '{{cta url "Download"}}',
    text: 'Your {{label}} is ready: {{url}} (link valid for a limited time).',
  },
  generic: {
    subject: '{{subject}}',
    html: '{{#if heading}}' + H('{{heading}}') + '{{/if}}{{#each paragraphs}}' + P('{{this}}') + '{{/each}}{{#if url}}{{cta url ctaLabel}}{{/if}}',
    text: '{{#if heading}}{{heading}}\n\n{{/if}}{{#each paragraphs}}{{this}}\n\n{{/each}}{{#if url}}{{url}}{{/if}}',
  },
};

hb.registerHelper('eq', (a: unknown, b: unknown) => a === b);

const compiledLayout = hb.compile(LAYOUT, { strict: false });
const compiled = new Map<MailTemplateName, { subject: TplFn; html: TplFn; text: TplFn }>();
for (const [name, src] of Object.entries(TEMPLATES) as [MailTemplateName, TemplateSource][]) {
  compiled.set(name, {
    subject: hb.compile(src.subject, { noEscape: true }),
    html: hb.compile(src.html),
    text: hb.compile(src.text, { noEscape: true }),
  });
}

type TplFn = (context: unknown) => string;

export function isMailTemplate(name: string): name is MailTemplateName {
  return Object.prototype.hasOwnProperty.call(TEMPLATES, name);
}

export function renderMailTemplate(name: MailTemplateName, data: Record<string, unknown>): RenderedMail {
  const tpl = compiled.get(name);
  if (!tpl) throw new Error(`Unknown mail template: ${String(name)}`);
  const ctx = { ...data, appName: APP_NAME, logoUrl: `${(process.env.PUBLIC_WEB_URL ?? 'http://localhost:8080').replace(/\/$/, '')}/images/brand/logo_mark.png` };
  const subject = tpl.subject(ctx).replace(/[\r\n]+/g, ' ').trim();
  const body = tpl.html(ctx);
  const html = compiledLayout({ ...ctx, subject, body });
  const text = `${tpl.text(ctx).trim()}\n\n—\n${APP_NAME}${data.privacyUrl ? `\nPrivacy: ${String(data.privacyUrl)}` : ''}\n`;
  return { subject, html, text };
}
