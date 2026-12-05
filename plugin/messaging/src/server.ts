import { asRecord, asString, createPluginServer, registerUiScenarioRoutes, startPluginServer, toE164 } from '@velvet-plugin/shared';
import { config } from './config.js';
import { MESSAGING_SCENARIOS } from './faults.js';
import { registerMessagingAdmin } from './routes/admin.js';
import { registerGupshup, registerGupshupEnterprise } from './routes/gupshup.js';
import { registerInbox } from './routes/inbox.js';
import { registerMeta } from './routes/meta.js';
import { registerMsg91 } from './routes/msg91.js';
import { registerResend } from './routes/resend.js';
import { MessagingStore } from './store.js';

const server = createPluginServer({
  service: 'messaging',
  defaultPort: 4700,
  scenarios: MESSAGING_SCENARIOS,
  passthrough: ['/phone', '/ui', '/favicon.ico'],
  routes: [
    { upstream: 'msg91', prefix: '/msg91', hosts: ['control.msg91.com', 'api.msg91.com'] },
    { upstream: 'gupshup-sms', prefix: '/gupshup-sms', hosts: ['enterprise.smsgupshup.com'] },
    { upstream: 'gupshup', prefix: '/gupshup', hosts: ['api.gupshup.io'] },
    { upstream: 'meta-wa', prefix: '/meta', hosts: ['graph.facebook.com'] },
    { upstream: 'resend', prefix: '/resend', hosts: ['api.resend.com'] },
  ],
  log: {
    skip: (path) => path === '/' || path.startsWith('/__admin') || path.startsWith('/ui') || path.startsWith('/phone') || path === '/favicon.ico',
    describe: (req) => {
      const q = { ...asRecord(req.query), ...asRecord(req.body) };
      const raw = asString(q.mobile) ?? asString(q.destination) ?? asString(q.send_to) ?? asString(q.to) ?? asString(q.recipient_number);
      return raw ? { phone: toE164(raw) } : undefined;
    },
  },
});

const store = new MessagingStore(config.retention);
const deps = { ctx: server.ctx, store };

registerMsg91(server.app, deps, '/msg91');
registerGupshup(server.app, deps, '/gupshup');
registerGupshupEnterprise(server.app, deps, '/gupshup-sms');
registerGupshupEnterprise(server.app, deps, '/gupshup');
registerMeta(server.app, deps, '/meta');
registerMeta(server.app, deps, '');
registerResend(server.app, deps, '/resend');
registerMessagingAdmin(server.app, deps);
registerInbox(server.app, deps);
registerUiScenarioRoutes(server.app, server.ctx);

server.app.get('/favicon.ico', async (_req, reply) => reply.status(204).send());

await startPluginServer(server, store);
