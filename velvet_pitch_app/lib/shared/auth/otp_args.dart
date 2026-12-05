import '../../core/models/models.dart';

class OtpArgs {
  final OtpSent sent;

  final String identifier;

  final String roleHint;

  final String purpose;

  const OtpArgs({required this.sent, required this.identifier, required this.roleHint, this.purpose = 'login'});
}
