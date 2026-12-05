import type { FastifyInstance } from 'fastify';
import type { PluginContext } from './context.js';
import { asRecord, asString } from './text.js';
import { esc, pill } from './ui.js';

export function registerUiScenarioRoutes(app: FastifyInstance, ctx: PluginContext): void {
  app.post('/ui/scenario', async (req, reply) => {
    const b = asRecord(req.body);
    let params: Record<string, unknown> = {};
    const rawParams = asString(b.params);
    if (rawParams && rawParams.trim()) {
      try {
        params = asRecord(JSON.parse(rawParams));
      } catch {
        params = {};
      }
    }
    const times = asString(b.times);
    ctx.scenarios.set({ id: String(b.id ?? ''), target: asString(b.target), params, times: times ? Number(times) : undefined });
    ctx.hub.publish({ type: 'scenario', summary: `${String(b.id)}${b.target ? `@${String(b.target)}` : ''}` });
    return reply.redirect(safeRedirect(asString(b.redirect)), 303);
  });

  app.post('/ui/scenario/clear', async (req, reply) => {
    const b = asRecord(req.body);
    ctx.scenarios.clear(asString(b.id), asString(b.target));
    ctx.hub.publish({ type: 'scenario', summary: 'cleared' });
    return reply.redirect(safeRedirect(asString(b.redirect)), 303);
  });
}

export function activeScenarioList(ctx: PluginContext, redirect: string, target?: string): string {
  const items = ctx.scenarios.list().filter((s) => target === undefined || s.target === target || s.target === undefined);
  if (!items.length) return `<p class="caption">No active scenarios.</p>`;
  return `<div class="stack">${items
    .map(
      (s) => `<form class="spread" method="post" action="/ui/scenario/clear">
<div class="row">${pill(s.id, 'chip')}${s.target ? pill(s.target) : pill('global', 'ink')}${s.remaining !== undefined ? pill(`${s.remaining} left`) : ''}<span class="caption">${esc(JSON.stringify(s.params))}</span></div>
<input type="hidden" name="id" value="${esc(s.id)}"><input type="hidden" name="target" value="${esc(s.target ?? '')}"><input type="hidden" name="redirect" value="${esc(redirect)}">
<button class="btn sm secondary" type="submit">Clear</button></form>`,
    )
    .join('')}</div>`;
}

function safeRedirect(target: string | undefined): string {
  return target && target.startsWith('/') && !target.startsWith('//') ? target : '/';
}
