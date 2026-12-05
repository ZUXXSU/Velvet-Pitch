import type { VirtualClock } from './clock.js';
import type { PluginAppEnv } from './env.js';
import type { EventHub } from './events.js';
import type { RequestLog } from './request-log.js';
import type { ScenarioRegistry } from './scenarios.js';

export interface PluginContext {
  service: string;
  port: number;
  env: PluginAppEnv;
  strict: boolean;
  publicUrl: string;
  hub: EventHub;
  scenarios: ScenarioRegistry;
  log: RequestLog;
  clock: VirtualClock;
}
