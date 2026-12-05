import type { App } from '../context.ts';
import { HOUR } from '../lib/time.ts';
import type { Media, Persona } from '../types.ts';

export function effectiveOwner(app: App, m: Media): string {
  for (const r of app.scenarios.all('ig.collab_not_owner')) {
    if (r.scope.mediaId === m.id && typeof r.params['ownerPersonaId'] === 'string' && r.params['ownerPersonaId']) {
      return r.params['ownerPersonaId'] as string;
    }
  }
  return m.ownerId;
}

export function isRemoved(app: App, m: Media): boolean {
  if (m.state === 'removed') return true;
  return app.scenarios.find('ig.media_removed', { personaId: m.ownerId, mediaId: m.id }) !== null;
}

export function isPrivate(app: App, m: Media): boolean {
  if (m.state === 'private') return true;
  return app.scenarios.find('ig.media_private', { personaId: m.ownerId, mediaId: m.id }) !== null;
}

export function isPersonal(app: App, p: Persona): boolean {
  return p.accountType === 'PERSONAL' || app.scenarios.find('ig.account_personal', { personaId: p.id }) !== null;
}

export function feedFor(app: App, personaId: string): Media[] {
  const out: Media[] = [];
  const own = app.store.mediaOf(personaId);
  const now = app.store.now();
  for (const m of own) {
    if (m.publishedAt > now || m.productType === 'STORY' || isRemoved(app, m)) continue;
    if (effectiveOwner(app, m) !== personaId) continue;
    out.push(m);
  }
  for (const r of app.scenarios.all('ig.collab_not_owner')) {
    if (r.params['ownerPersonaId'] !== personaId || !r.scope.mediaId) continue;
    const m = app.store.media(r.scope.mediaId);
    if (m && m.ownerId !== personaId && !isRemoved(app, m) && m.publishedAt <= now && !out.includes(m)) out.push(m);
  }
  return out.sort((a, b) => b.publishedAt - a.publishedAt);
}

export function activeStories(app: App, personaId: string): Media[] {
  const now = app.store.now();
  return app.store
    .mediaOf(personaId)
    .filter((m) => m.productType === 'STORY' && m.publishedAt <= now && now - m.publishedAt < 24 * HOUR && !isRemoved(app, m))
    .sort((a, b) => b.publishedAt - a.publishedAt);
}

export function canOwnerRead(app: App, personaId: string, m: Media): boolean {
  if (isRemoved(app, m)) return false;
  return effectiveOwner(app, m) === personaId || m.collaborators.includes(personaId);
}

export function publiclyVisible(app: App, m: Media): boolean {
  const owner = app.store.persona(m.ownerId);
  if (!owner || owner.ageGated) return false;
  return !isRemoved(app, m) && !isPrivate(app, m) && m.productType !== 'STORY' && m.publishedAt <= app.store.now();
}
