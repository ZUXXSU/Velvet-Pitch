import type { ConfigService } from '../../config/config.service.js';
import type { MailService } from '../cloud/mail/mail.service.js';
import { EmailOtpProvider } from './email.otp.js';
import { GupshupOtpProvider } from './gupshup.otp.js';
import { Msg91OtpProvider } from './msg91.otp.js';
import { OtpProvider, type OtpSendInput, type OtpSendResult } from './otp.provider.js';

export class RoutingOtpProvider extends OtpProvider {
  readonly name: string;

  constructor(
    private readonly email: OtpProvider,
    private readonly phone: OtpProvider | null,
  ) {
    super();
    this.name = phone ? `${phone.name}+email` : 'email';
  }

  async send(input: OtpSendInput): Promise<OtpSendResult> {
    if (input.channel === 'email') return this.email.send(input);
    if (!this.phone) {
      throw new Error(`OTP channel "${input.channel}" is unavailable: OTP_PROVIDER=email only delivers email OTPs`);
    }
    return this.phone.send(input);
  }
}

export function createOtpProvider(config: ConfigService, mail: MailService): OtpProvider {
  const email = new EmailOtpProvider(mail);
  switch (config.get('OTP_PROVIDER')) {
    case 'msg91':
      return new RoutingOtpProvider(email, new Msg91OtpProvider(config));
    case 'gupshup':
      return new RoutingOtpProvider(email, new GupshupOtpProvider(config));
    case 'email':
      return new RoutingOtpProvider(email, null);
  }
}
