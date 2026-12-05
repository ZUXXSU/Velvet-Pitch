import { AsyncLocalStorage } from 'node:async_hooks';
import type { AuthUser } from '../types/auth-user.js';

export interface RequestContextStore {
  requestId?: string;
  ip?: string;
  userAgent?: string;
  user?: AuthUser;
  path?: string;
  method?: string;
}

const als = new AsyncLocalStorage<RequestContextStore>();

export const RequestContext = {
  run<T>(store: RequestContextStore, fn: () => T): T {
    return als.run(store, fn);
  },
  get(): RequestContextStore | undefined {
    return als.getStore();
  },
  set(patch: Partial<RequestContextStore>): void {
    const store = als.getStore();
    if (store) Object.assign(store, patch);
  },
};
