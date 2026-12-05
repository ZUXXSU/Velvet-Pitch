import 'fastify';

declare module 'fastify' {
  interface FastifyRequest {
    rawBody?: string;
    startedAt?: number;
    responsePayload?: unknown;
    upstream?: string;
  }
}

export type Json = Record<string, unknown>;
