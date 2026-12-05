import { Injectable } from '@nestjs/common';
import { ConfigService } from '../../../config/config.service.js';
import { assertOk } from './http-mail.util.js';
import { MailService, type RawMail } from './mail.service.js';

@Injectable()
export class ResendMailService extends MailService {
  protected readonly from: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(config: ConfigService) {
    super();
    this.from = config.get('EMAIL_FROM');
    const key = config.get('EMAIL_API_KEY');
    if (!key) throw new Error('EMAIL_API_KEY is required for EMAIL_PROVIDER=resend');
    this.apiKey = key;
    this.baseUrl = config.get('RESEND_BASE_URL').replace(/\/$/, '');
  }

  protected async deliver(mail: RawMail): Promise<{ messageId?: string }> {
    const res = await fetch(`${this.baseUrl}/emails`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: mail.from,
        to: mail.to,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        ...(mail.replyTo ? { reply_to: mail.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    await assertOk(res, 'Resend');
    const json = (await res.json()) as { id?: string };
    return { messageId: json.id };
  }
}
