import { fileURLToPath } from 'node:url';
import {
  createPluginServer,
  defaultTrustedServiceAccounts,
  envStr,
  GoogleTokenIssuer,
  loadServiceAccount,
  registerGoogleTokenRoute,
  registerUiScenarioRoutes,
  startPluginServer,
  type ServiceAccount,
} from '@velvet-plugin/shared';
import { PUSH_SCENARIOS } from './fcm.js';
import { FcmRelay } from './relay.js';
import { registerFcm, registerPushAdmin, registerPushUi } from './routes.js';
import { PushStore } from './store.js';

const server = createPluginServer({
  service: 'push',
  defaultPort: 4710,
  scenarios: PUSH_SCENARIOS,
  passthrough: ['/device', '/ui', '/favicon.ico'],
  routes: [
    { upstream: 'fcm', prefix: '/fcm', hosts: ['fcm.googleapis.com'] },
    { upstream: 'google-token', prefix: '/google', hosts: ['oauth2.googleapis.com'] },
  ],
  log: {
    skip: (path) => path === '/' || path.startsWith('/__admin') || path.startsWith('/ui') || path.startsWith('/device') || path === '/favicon.ico',
  },
});

const bundled = loadServiceAccount(envStr('PUSH_DEFAULT_SA_FILE', fileURLToPath(new URL('../../shared/gcp-dummy-sa.json', import.meta.url))));
const trusted: ServiceAccount[] = [...defaultTrustedServiceAccounts(), ...(bundled ? [bundled] : [])];
const issuer = new GoogleTokenIssuer({ strict: server.ctx.strict, trustedServiceAccounts: trusted, now: () => server.ctx.clock.now() });
const store = new PushStore();
const relay = new FcmRelay();
const projectIds = (envStr('FCM_PROJECT_IDS') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const deps = { ctx: server.ctx, store, issuer, relay, projectIds };

registerGoogleTokenRoute(server.app, server.ctx, issuer, ['/token', '/oauth2/v4/token', '/google/token', '/google/oauth2/v4/token']);
registerFcm(server.app, deps);
server.app.register(
  async (scoped) => {
    registerFcm(scoped, deps);
  },
  { prefix: '/fcm' },
);
registerPushAdmin(server.app, deps);
registerPushUi(server.app, deps);
registerUiScenarioRoutes(server.app, server.ctx);
server.app.get('/favicon.ico', async (_req, reply) => reply.status(204).send());

await startPluginServer(server, {
  reset: () => {
    store.reset();
    issuer.reset();
  },
  snapshot: () => store.snapshot(),
  restore: (data) => store.restore(data),
  stats: () => ({ ...store.stats(), relay: relay.describe() }),
});
