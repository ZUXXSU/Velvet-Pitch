import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AuthUser } from './auth-user.js';

export interface VelvetRequest extends FastifyRequest {
  user?: AuthUser;
  rawBody?: Buffer;
}

export type VelvetReply = FastifyReply;
