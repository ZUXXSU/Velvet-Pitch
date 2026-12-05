import { HttpException } from '@nestjs/common';

export class AppError extends HttpException {
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(code: string, message: string, status = 400, details?: Record<string, unknown>) {
    super({ error: { code, message, ...(details ? { details } : {}) } }, status);
    this.message = message;
    this.code = code;
    this.details = details;
  }

  static notFound(entity = 'Resource', details?: Record<string, unknown>): AppError {
    return new AppError('NOT_FOUND', `${entity} not found`, 404, details);
  }

  static forbidden(message = 'You do not have access to this resource', details?: Record<string, unknown>): AppError {
    return new AppError('FORBIDDEN', message, 403, details);
  }

  static unauthenticated(message = 'Authentication required'): AppError {
    return new AppError('UNAUTHENTICATED', message, 401);
  }

  static conflict(code: string, message: string, details?: Record<string, unknown>): AppError {
    return new AppError(code, message, 409, details);
  }

  static badRequest(code: string, message: string, details?: Record<string, unknown>): AppError {
    return new AppError(code, message, 400, details);
  }
}
