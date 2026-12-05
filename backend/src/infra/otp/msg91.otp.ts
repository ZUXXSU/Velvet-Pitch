import { Injectable, Logger } from '@nestjs/common';
import { scrubPii } from '../../common/mask.js';
import { ConfigService } from '../../config/config.service.js';
import { postOrThrow, toMsisdn } from './http.util.js';
import { OtpProvider, type OtpSendInput, type OtpSendResult } from './otp.provider.js';

@Injectable()
export class Msg91OtpProvider extends OtpProvider {
  readonly name = 'msg91';
  private readonly logger = new Logger(Msg91OtpProvider.name);
  private readonly base: string;
  private readonly authKey: string;
  private readonly senderNumber: string;
  private readonly waTemplate: string;
  private readonly smsTemplateId: string | undefined;

  constructor(config: ConfigService) {
    super();
    this.base = config.get('MSG91_API_BASE').replace(/\/$/, '');
    const key = config.get('OTP_API_KEY');
    if (!key) throw new Error('OTP_API_KEY is required for OTP_PROVIDER=msg91');
    this.authKey = key;
    this.senderNumber = config.get('OTP_SENDER_ID');
    this.waTemplate = config.get('OTP_WHATSAPP_TEMPLATE');
    this.smsTemplateId = config.get('OTP_SMS_TEMPLATE_ID');
  }

  async send(input: OtpSendInput): Promise<OtpSendResult> {
    if (input.channel === 'email') throw new Error('Msg91OtpProvider does not deliver email OTPs');
    if (input.channel === 'whatsapp') {
      try {
        return await this.sendWhatsApp(input);
      } catch (err) {
        this.logger.warn(`MSG91 WhatsApp OTP failed, falling back to SMS: ${scrubPii((err as Error).message)}`);
      }
    }
    return this.sendSms(input);
  }

  private async sendWhatsApp(input: OtpSendInput): Promise<OtpSendResult> {
    const res = (await postOrThrow('MSG91 WhatsApp', `${this.base}/api/v5/whatsapp/whatsapp-outbound-message/bulk/`, {
      headers: { authkey: this.authKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        integrated_number: this.senderNumber,
        content_type: 'template',
        payload: {
          messaging_product: 'whatsapp',
          type: 'template',
          template: {
            name: this.waTemplate,
            language: { code: 'en', policy: 'deterministic' },
            namespace: null,
            to_and_components: [
              {
                to: [toMsisdn(input.to)],
                components: {
                  body_1: { type: 'text', value: input.code },
                  button_1: { subtype: 'url', type: 'text', value: input.code },
                },
              },
            ],
          },
        },
      }),
    })) as { request_id?: string; data?: string; status?: string };
    if (res.status && res.status !== 'success') throw new Error(`MSG91 WhatsApp status ${res.status}`);
    return { channel: 'whatsapp', providerRef: res.request_id ?? (typeof res.data === 'string' ? res.data : undefined) };
  }

  private async sendSms(input: OtpSendInput): Promise<OtpSendResult> {
    if (!this.smsTemplateId) throw new Error('OTP_SMS_TEMPLATE_ID is required for MSG91 SMS OTP (DLT template)');
    const res = (await postOrThrow('MSG91 SMS', `${this.base}/api/v5/flow`, {
      headers: { authkey: this.authKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        template_id: this.smsTemplateId,
        short_url: '0',
        recipients: [{ mobiles: toMsisdn(input.to), otp: input.code, minutes: String(input.ttlMinutes) }],
      }),
    })) as { type?: string; message?: string };
    if (res.type && res.type !== 'success') throw new Error(`MSG91 SMS rejected: ${res.type}`);
    return { channel: 'sms', providerRef: res.message };
  }
}
