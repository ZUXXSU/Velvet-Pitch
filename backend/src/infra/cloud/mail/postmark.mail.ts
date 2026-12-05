import { Injectable } from '@nestjs/common';
import { ConfigService } from '../../../config/config.service.js';
import { assertOk } from './http-mail.util.js';
import { MailService, type RawMail } from './mail.service.js';

@Injectable()
export class PostmarkMailService extends MailService {
  protected readonly from: string;
  private readonly token: string;

  constructor(config: ConfigService) {
    super();
    this.from = config.get('EMAIL_FROM');
    const key = config.get('EMAIL_API_KEY');
    if (!key) throw new Error('EMAIL_API_KEY is required for EMAIL_PROVIDER=postmark');
    this.token = key;
  }

  protected async deliver(mail: RawMail): Promise<{ messageId?: string }> {
    const res = await fetch('https://api.postmarkapp.com/email', {
      method: 'POST',
      headers: {
        'X-Postmark-Server-Token': this.token,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        From: mail.from,
        To: mail.to.join(','),
        Subject: mail.subject,
        HtmlBody: mail.html,
        TextBody: mail.text,
        MessageStream: 'outbound',
        ...(mail.replyTo ? { ReplyTo: mail.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    await assertOk(res, 'Postmark');
    const json = (await res.json()) as { MessageID?: string };
    return { messageId: json.MessageID };
  }
}
