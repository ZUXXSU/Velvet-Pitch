import { Injectable } from '@nestjs/common';
import { EmailClient } from '@azure/communication-email';
import { DefaultAzureCredential } from '@azure/identity';
import { ConfigService } from '../../../config/config.service.js';
import { MailService, type RawMail } from './mail.service.js';

@Injectable()
export class AcsMailService extends MailService {
  protected readonly from: string;
  private readonly client: EmailClient;

  constructor(config: ConfigService) {
    super();
    this.from = config.get('EMAIL_FROM');
    const endpoint = config.get('AZURE_COMMUNICATION_ENDPOINT');
    if (!endpoint) throw new Error('AZURE_COMMUNICATION_ENDPOINT is required for EMAIL_PROVIDER=acs');
    this.client = new EmailClient(endpoint, new DefaultAzureCredential(config.azureCredentialOptions));
  }

  private senderAddress(): string {
    const m = /<([^>]+)>/.exec(this.from);
    return (m?.[1] ?? this.from).trim();
  }

  protected async deliver(mail: RawMail): Promise<{ messageId?: string }> {
    const poller = await this.client.beginSend({
      senderAddress: this.senderAddress(),
      content: { subject: mail.subject, html: mail.html, plainText: mail.text },
      recipients: { to: mail.to.map((address) => ({ address })) },
      ...(mail.replyTo ? { replyTo: [{ address: mail.replyTo }] } : {}),
    });
    const result = await poller.pollUntilDone();
    if (result.status !== 'Succeeded') {
      throw new Error(`ACS email failed: ${result.status} ${result.error?.message ?? ''}`.trim());
    }
    return { messageId: result.id };
  }
}
