import { ArgumentsHost, Catch, HttpException, HttpStatus, Logger, type ExceptionFilter } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../errors.js';

interface ErrorBody {
  error: { code: string; message: string; details?: Record<string, unknown> };
}

const STATUS_CODES: Record<number, string> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  402: 'PAYMENT_REQUIRED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  422: 'UNPROCESSABLE',
  429: 'RATE_LIMITED',
  503: 'UNAVAILABLE',
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') throw exception;
    const ctx = host.switchToHttp();
    const reply = ctx.getResponse<FastifyReply>();
    const req = ctx.getRequest<FastifyRequest>();
    const { status, body } = this.map(exception);
    if (status >= 500) {
      this.logger.error(`${req.method} ${req.url} -> ${status}: ${(exception as Error)?.message}`, (exception as Error)?.stack);
    } else if (status === 401 || status === 403) {
      this.logger.warn(`${req.method} ${req.url} -> ${status} ${body.error.code}`);
    }
    if (reply.sent) return;
    void reply.status(status).header('Cache-Control', 'no-store').send(body);
  }

  private map(exception: unknown): { status: number; body: ErrorBody } {
    if (exception instanceof AppError) {
      return {
        status: exception.getStatus(),
        body: { error: { code: exception.code, message: exception.message, ...(exception.details ? { details: exception.details } : {}) } },
      };
    }
    if (exception instanceof ThrottlerException) {
      return { status: 429, body: { error: { code: 'RATE_LIMITED', message: 'Too many requests, slow down' } } };
    }
    if (exception instanceof ZodError) {
      return {
        status: 500,
        body: { error: { code: 'INTERNAL', message: 'Response validation failed' } },
      };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      if (response && typeof response === 'object' && 'error' in response && typeof (response as ErrorBody).error === 'object') {
        return { status, body: response as ErrorBody };
      }
      const message =
        typeof response === 'string'
          ? response
          : Array.isArray((response as { message?: unknown }).message)
            ? ((response as { message: string[] }).message.join('; '))
            : String((response as { message?: unknown }).message ?? exception.message);
      const details = (response as { errors?: unknown }).errors;
      return {
        status,
        body: { error: { code: STATUS_CODES[status] ?? (status >= 500 ? 'INTERNAL' : 'ERROR'), message, ...(details ? { details: { issues: details } } : {}) } },
      };
    }
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      switch (exception.code) {
        case 'P2002':
          return { status: 409, body: { error: { code: 'CONFLICT', message: 'A record with these values already exists', details: { target: exception.meta?.target as unknown } } } };
        case 'P2025':
          return { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Resource not found' } } };
        case 'P2003':
          return { status: 409, body: { error: { code: 'CONFLICT', message: 'Related record constraint failed' } } };
        case 'P2034':
          return { status: 409, body: { error: { code: 'CONFLICT', message: 'Concurrent update, please retry' } } };
        default:
          return { status: 500, body: { error: { code: 'INTERNAL', message: 'Database error' } } };
      }
    }
    const fastifyErr = exception as { statusCode?: number; code?: string; message?: string; validation?: unknown };
    if (typeof fastifyErr?.statusCode === 'number' && fastifyErr.statusCode >= 400 && fastifyErr.statusCode < 500) {
      const status = fastifyErr.statusCode;
      return { status, body: { error: { code: STATUS_CODES[status] ?? 'ERROR', message: fastifyErr.message ?? 'Bad request' } } };
    }
    return { status: HttpStatus.INTERNAL_SERVER_ERROR, body: { error: { code: 'INTERNAL', message: 'Something went wrong' } } };
  }
}
