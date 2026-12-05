import pc from 'picocolors';
import type { DnsRecord } from './tofu.js';
import { log, note, table } from './ui.js';

export function printDnsRecords(title: string, records: DnsRecord[] | undefined): void {
  if (!records || records.length === 0) {
    log.info(`${title}: none reported yet (they appear after the full apply; re-check with \`pnpm velvet doctor --dns\`).`);
    return;
  }
  const rows = records.map((r) => [r.type, r.name, r.value.length > 90 ? `${r.value.slice(0, 87)}...` : r.value, r.purpose]);
  note(table(['TYPE', 'NAME', 'VALUE', 'PURPOSE'], rows), title);
  const long = records.filter((r) => r.value.length > 90);
  for (const r of long) {
    log.message(`${pc.bold(`${r.type} ${r.name}`)}\n${r.value}`);
  }
}
