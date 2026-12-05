import { Injectable } from '@nestjs/common';
import { MailService } from '../cloud/mail/mail.service.js';
import { OtpProvider, type OtpSendInput, type OtpSendResult } from './otp.provider.js';

@Injectable()
export class EmailOtpProvider extends OtpProvider {
  readonly name = 'email';

  constructor(private readonly mail: MailService) {
    super();
  }

  async send(input: OtpSendInput): Promise<OtpSendResult> {
    if (input.channel !== 'email') throw new Error('EmailOtpProvider only delivers email OTPs');
    const res = await this.mail.send({
      to: input.to,
      template: 'otp',
      data: { code: input.code, purpose: input.purpose, ttlMinutes: input.ttlMinutes },
    });
    return { channel: 'email', providerRef: res.messageId };
  }
}
