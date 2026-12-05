import { clock, RingBuffer, type StatefulService } from '@velvet-plugin/shared';
import type { VerdictEngine } from './verdicts.js';

export type ProviderKey = 'signzy' | 'idfy';
export type Kind = 'pan' | 'pan_aadhaar_link' | 'gstin' | 'bank' | 'digilocker';

export interface Verification {
  id: string;
  provider: ProviderKey;
  kind: Kind;
  key: string;
  outcome: string;
  status: 'completed' | 'pending' | 'failed';
  request: unknown;
  response: unknown;
  createdAt: number;
  updatedAt: number;
}

export interface DigilockerSession {
  requestId: string;
  provider: ProviderKey;
  verificationId?: string;
  redirectUrl: string;
  status: 'pending' | 'completed' | 'denied' | 'expired';
  aadhaarLast4?: string;
  name?: string;
  dob?: string;
  gender?: string;
  taskId?: string;
  groupId?: string;
  createdAt: number;
  completedAt?: number;
}

export interface IdfyTask {
  request_id: string;
  task_id: string;
  group_id: string;
  type: string;
  action: string;
  status: 'completed' | 'in_progress' | 'failed';
  created_at: string;
  completed_at?: string;
  result: Record<string, unknown>;
}

export class KycStore implements StatefulService {
  private verifications = new RingBuffer<Verification>(2000);
  private sessions = new Map<string, DigilockerSession>();
  private tasks = new Map<string, IdfyTask>();

  constructor(private readonly verdicts: VerdictEngine) {}

  record(v: Omit<Verification, 'createdAt' | 'updatedAt'>): Verification {
    const now = clock.now();
    const entry = { ...v, createdAt: now, updatedAt: now };
    this.verifications.push(entry);
    return entry;
  }

  update(id: string, patch: Partial<Verification>): Verification | undefined {
    const v = this.verifications.find((x) => x.id === id);
    if (!v) return undefined;
    Object.assign(v, patch, { updatedAt: clock.now() });
    return v;
  }

  list(limit = 200): Verification[] {
    return this.verifications.latest(limit);
  }

  putSession(s: DigilockerSession): DigilockerSession {
    this.sessions.set(s.requestId, s);
    return s;
  }

  session(id: string): DigilockerSession | undefined {
    return this.sessions.get(id);
  }

  allSessions(): DigilockerSession[] {
    return [...this.sessions.values()].sort((a, b) => b.createdAt - a.createdAt);
  }

  putTask(t: IdfyTask): IdfyTask {
    this.tasks.set(t.request_id, t);
    return t;
  }

  task(id: string): IdfyTask | undefined {
    return this.tasks.get(id);
  }

  reset(): void {
    this.verifications.clear();
    this.sessions.clear();
    this.tasks.clear();
    this.verdicts.clearOverride();
  }

  snapshot(): unknown {
    return { verifications: this.verifications.all(), sessions: [...this.sessions.values()], tasks: [...this.tasks.values()], overrides: this.verdicts.listOverrides() };
  }

  restore(data: unknown): void {
    const d = (data ?? {}) as { verifications?: Verification[]; sessions?: DigilockerSession[]; tasks?: IdfyTask[]; overrides?: unknown };
    this.verifications.replace(d.verifications ?? []);
    this.sessions = new Map((d.sessions ?? []).map((s) => [s.requestId, s]));
    this.tasks = new Map((d.tasks ?? []).map((t) => [t.request_id, t]));
    this.verdicts.restore(d.overrides);
  }

  stats(): Record<string, unknown> {
    return { verifications: this.verifications.size, digilockerSessions: this.sessions.size, idfyTasks: this.tasks.size, overrides: this.verdicts.listOverrides().length };
  }
}
