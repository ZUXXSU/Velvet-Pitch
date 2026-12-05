import type { Scenarios } from './engine/scenarios.ts';
import type { Store } from './store.ts';
import type { Resolution } from './vhost.ts';

export interface App {
  store: Store;
  scenarios: Scenarios;
}

export interface ReqCtx {
  personaId: string | null;
  tokenKind: string | null;
  token: string | null;
  scenario: string | null;
  vh: Resolution | null;
  startedAt: number;
  resBody: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    hx: ReqCtx;
  }
}
