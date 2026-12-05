import { Injectable } from '@nestjs/common';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { ConfigService } from '../../../config/config.service.js';
import { MailService, type RawMail } from './mail.service.js';

@Injectable()
export class SesMailService extends MailService {
  protected readonly from: string;
  private readonly client: SESv2Client;

  constructor(config: ConfigService) {
    super();
    this.from = config.get('EMAIL_FROM');
    const endpoint = config.awsEndpoint('ses');
    this.client = new SESv2Client({ region: config.get('AWS_REGION'), ...(endpoint ? { endpoint } : {}) });
  }

  protected async deliver(mail: RawMail): Promise<{ messageId?: string }> {
    const res = await this.client.send(
      new SendEmailCommand({
        FromEmailAddress: mail.from,
        Destination: { ToAddresses: mail.to },
        ...(mail.replyTo ? { ReplyToAddresses: [mail.replyTo] } : {}),
        Content: {
          Simple: {
            Subject: { Data: mail.subject, Charset: 'UTF-8' },
            Body: { Html: { Data: mail.html, Charset: 'UTF-8' }, Text: { Data: mail.text, Charset: 'UTF-8' } },
          },
        },
      }),
    );
    return { messageId: res.MessageId };
  }
}
