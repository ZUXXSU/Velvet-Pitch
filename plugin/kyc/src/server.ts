import { createPluginServer, registerUiScenarioRoutes, startPluginServer } from '@velvet-plugin/shared';
import { registerDigilockerConsent } from './digilocker.js';
import { registerIdfy } from './idfy.js';
import { registerSignzy } from './signzy.js';
import { KycStore } from './store.js';
import { registerKycAdmin, registerKycUi } from './ui.js';
import { KYC_SCENARIOS, VerdictEngine } from './verdicts.js';

const server = createPluginServer({
  service: 'kyc',
  defaultPort: 4720,
  scenarios: KYC_SCENARIOS,
  passthrough: ['/ui', '/digilocker', '/favicon.ico'],
  routes: [
    { upstream: 'signzy', prefix: '/signzy', hosts: ['api.signzy.app', 'api-preproduction.signzy.app', 'signzy.tech', 'preproduction.signzy.tech'] },
    { upstream: 'idfy', prefix: '/idfy', hosts: ['eve.idfy.com', 'api.idfy.com'] },
  ],
  log: {
    skip: (path) => path === '/' || path.startsWith('/__admin') || path.startsWith('/ui') || path.startsWith('/digilocker') || path === '/favicon.ico',
  },
});

const verdicts = new VerdictEngine();
const store = new KycStore(verdicts);
const deps = { ctx: server.ctx, store, verdicts };

registerSignzy(server.app, deps, '/signzy');
registerSignzy(server.app, deps, '/signzy/api/v3');
registerIdfy(server.app, deps, '/idfy');
registerIdfy(server.app, deps, '/idfy/v3');
registerDigilockerConsent(server.app, server.ctx, store);
registerKycAdmin(server.app, deps);
registerKycUi(server.app, deps);
registerUiScenarioRoutes(server.app, server.ctx);
server.app.get('/favicon.ico', async (_req, reply) => reply.status(204).send());

await startPluginServer(server, store);
