import 'package:dio/dio.dart';

class ApiException implements Exception {
  final int? status;
  final String code;
  final String message;
  final Map<String, dynamic> details;

  const ApiException({this.status, required this.code, required this.message, this.details = const {}});

  static const network = 'NETWORK';
  static const timeout = 'TIMEOUT';
  static const unauthorized = 'UNAUTHORIZED';
  static const unknown = 'UNKNOWN';
  static const insufficientCredits = 'INSUFFICIENT_CREDITS';
  static const alreadyApplied = 'ALREADY_APPLIED';

  bool get isUnauthorized => status == 401 || code == unauthorized;
  bool get isNetwork => code == network || code == timeout;

  factory ApiException.fromDio(DioException e) {
    if (e.error is ApiException) return e.error as ApiException;
    switch (e.type) {
      case DioExceptionType.connectionTimeout:
      case DioExceptionType.sendTimeout:
      case DioExceptionType.receiveTimeout:
        return const ApiException(code: timeout, message: 'The server took too long to respond. Try again.');
      case DioExceptionType.connectionError:
        return const ApiException(code: network, message: 'No connection. Check your internet and try again.');
      case DioExceptionType.cancel:
        return const ApiException(code: 'CANCELLED', message: 'Request cancelled.');
      default:
        break;
    }
    final res = e.response;
    final status = res?.statusCode;
    final data = res?.data;
    if (data is Map && data['error'] is Map) {
      final err = Map<String, dynamic>.from(data['error'] as Map);
      return ApiException(
        status: status,
        code: err['code']?.toString() ?? _codeFor(status),
        message: err['message']?.toString() ?? 'Something went wrong.',
        details: err['details'] is Map ? Map<String, dynamic>.from(err['details'] as Map) : const {},
      );
    }
    return ApiException(status: status, code: _codeFor(status), message: _messageFor(status));
  }

  factory ApiException.from(Object e) {
    if (e is ApiException) return e;
    if (e is DioException) return ApiException.fromDio(e);
    return ApiException(code: unknown, message: e.toString());
  }

  static String _codeFor(int? s) => switch (s) {
    400 => 'BAD_REQUEST',
    401 => unauthorized,
    402 => 'PAYMENT_REQUIRED',
    403 => 'FORBIDDEN',
    404 => 'NOT_FOUND',
    409 => 'CONFLICT',
    422 => 'VALIDATION_FAILED',
    429 => 'RATE_LIMITED',
    _ => (s ?? 0) >= 500 ? 'SERVER_ERROR' : unknown,
  };

  static String _messageFor(int? s) => switch (s) {
    401 => 'Your session expired. Please log in again.',
    403 => "You don't have permission to do that.",
    404 => 'Not found.',
    429 => 'Too many attempts. Please wait a moment.',
    _ => 'Something went wrong. Please try again.',
  };

  @override
  String toString() => 'ApiException($status, $code): $message';
}
