import { renderMailTemplate, type MailTemplateName } from './templates.js';

export interface SendMailInput {
  to: string | string[];
  template: MailTemplateName;
  data: Record<string, unknown>;
  subject?: string;
  replyTo?: string;
}

export interface RawMail {
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}

export abstract class MailService {
  protected abstract readonly from: string;

  async send(input: SendMailInput): Promise<{ messageId?: string }> {
    const rendered = renderMailTemplate(input.template, input.data);
    const to = Array.isArray(input.to) ? input.to : [input.to];
    return this.deliver({
      from: this.from,
      to,
      subject: input.subject ?? rendered.subject,
      html: rendered.html,
      text: rendered.text,
      replyTo: input.replyTo,
    });
  }

  protected abstract deliver(mail: RawMail): Promise<{ messageId?: string }>;
}
