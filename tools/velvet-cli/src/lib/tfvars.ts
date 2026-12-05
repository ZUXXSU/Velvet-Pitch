import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Ctx } from './clouds/types.js';

export type HclValue = string | number | boolean | null | HclValue[] | { [key: string]: HclValue };

export function hclString(value: string): string {
  return JSON.stringify(value).split('${').join('$${').split('%{').join('%%{');
}

function isIdentifier(key: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_-]*$/.test(key);
}

export function renderValue(value: HclValue, indent = 0): string {
  const pad = '  '.repeat(indent + 1);
  const close = '  '.repeat(indent);
  if (value === null) return 'null';
  if (typeof value === 'string') return hclString(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error(`Non-finite number in tfvars: ${value}`);
    return String(value);
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    if (value.every((v) => typeof v !== 'object' || v === null)) {
      return `[${value.map((v) => renderValue(v)).join(', ')}]`;
    }
    return `[\n${value.map((v) => `${pad}${renderValue(v, indent + 1)},`).join('\n')}\n${close}]`;
  }
  const entries = Object.entries(value);
  if (entries.length === 0) return '{}';
  const keyText = (k: string) => (isIdentifier(k) ? k : hclString(k));
  const width = Math.max(...entries.map(([k]) => keyText(k).length));
  return `{\n${entries
    .map(([k, v]) => `${pad}${keyText(k).padEnd(width)} = ${renderValue(v, indent + 1)}`)
    .join('\n')}\n${close}}`;
}

export function renderHcl(values: Record<string, HclValue>): string {
  const entries = Object.entries(values);
  for (const [k] of entries) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) throw new Error(`Invalid HCL attribute name: ${k}`);
  }
  const width = entries.length ? Math.max(...entries.map(([k]) => k.length)) : 0;
  const body = entries.map(([k, v]) => `${k.padEnd(width)} = ${renderValue(v)}`).join('\n');
  return `${body}\n`;
}

export async function writeHclFile(file: string, values: Record<string, HclValue>): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, renderHcl(values), 'utf8');
}

export function commonStackVars(ctx: Ctx): Record<string, HclValue> {
  const { cfg, env, envCfg } = ctx;
  return {
    project: cfg.project,
    env,
    region: envCfg.region,
    dr_region: envCfg.drRegion,
    size_preset: envCfg.sizePreset,
    domain: cfg.domain,
    api_subdomain: cfg.subdomains.api,
    web_subdomain: cfg.subdomains.web,
    admin_subdomain: cfg.subdomains.admin,
    cdn_subdomain: cfg.subdomains.cdn,
    email_provider: cfg.email.provider,
    email_from: cfg.email.from,
    email_sender_domain: cfg.email.senderDomain,
    github_repo: cfg.githubRepo,
    admin_allowed_cidrs: envCfg.adminAllowedCidrs,
    admin_host_enabled: envCfg.adminHostEnabled,
    cashfree_env: envCfg.cashfreeEnv,
    alarm_email: envCfg.alarmEmail,
    log_level: envCfg.logLevel,
    razorpay_key_id: envCfg.app.razorpayKeyId,
    razorpayx_account_no: envCfg.app.razorpayxAccountNo,
    meta_app_id: envCfg.app.metaAppId,
    fcm_project_id: envCfg.app.fcmProjectId,
    otp_provider: envCfg.app.otpProvider,
    kyc_provider: envCfg.app.kycProvider,
  };
}

