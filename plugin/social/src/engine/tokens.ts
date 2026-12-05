import type { Store } from '../store.ts';
import type { Token, TokenKind } from '../types.ts';

export interface IssueInput {
  kind: TokenKind;
  token: string;
  clientId: string;
  personaId: string | null;
  scopes: string[];
  ttlSec: number | null;
  parent?: string | null;
  subject?: string | null;
}

export function issueToken(store: Store, input: IssueInput): Token {
  const now = store.now();
  return store.addToken({
    token: input.token,
    kind: input.kind,
    clientId: input.clientId,
    personaId: input.personaId,
    scopes: input.scopes,
    issuedAt: now,
    expiresAt: input.ttlSec === null ? null : now + input.ttlSec * 1000,
    revoked: false,
    revokedReason: null,
    parent: input.parent ?? null,
    subject: input.subject ?? null,
  });
}

export function revokeToken(store: Store, t: Token, reason: string): void {
  t.revoked = true;
  t.revokedReason = reason;
  for (const child of Object.values(store.state.tokens)) {
    if (child.parent === t.token && !child.revoked) {
      child.revoked = true;
      child.revokedReason = reason;
    }
  }
  store.touch();
  store.emit('token.revoked', { kind: t.kind, personaId: t.personaId, reason });
}

export function revokePersonaTokens(store: Store, personaId: string, kinds: TokenKind[], reason: string): number {
  let n = 0;
  for (const t of Object.values(store.state.tokens)) {
    if (t.personaId === personaId && kinds.includes(t.kind) && !t.revoked) {
      t.revoked = true;
      t.revokedReason = reason;
      n++;
    }
  }
  if (n > 0) store.touch();
  return n;
}

export function isExpired(t: Token, now: number): boolean {
  return t.expiresAt !== null && t.expiresAt <= now;
}

export function redactToken(token: string): string {
  if (token.length <= 16) return token;
  return `${token.slice(0, 10)}…${token.slice(-6)}`;
}
