import { Injectable, Logger } from '@nestjs/common';
import { scrubPii } from '../../common/mask.js';
import { ConfigService } from '../../config/config.service.js';
import { postOrThrow, toMsisdn } from './http.util.js';
import { OtpProvider, type OtpSendInput, type OtpSendResult } from './otp.provider.js';
import { APP_NAME } from '../../common/app-name.js';

@Injectable()
export class GupshupOtpProvider extends OtpProvider {
  readonly name = 'gupshup';
  private readonly logger = new Logger(GupshupOtpProvider.name);
  private readonly base: string;
  private readonly apiKey: string;
  private readonly source: string;
  private readonly waTemplate: string;
  private readonly smsTemplateId: string | undefined;
  private readonly smsBase: string;
  private readonly smsUserId: string | undefined;
  private readonly smsPassword: string | undefined;

  constructor(config: ConfigService) {
    super();
    this.base = config.get('GUPSHUP_API_BASE').replace(/\/$/, '');
    const key = config.get('OTP_API_KEY');
    if (!key) throw new Error('OTP_API_KEY is required for OTP_PROVIDER=gupshup');
    this.apiKey = key;
    this.source = config.get('OTP_SENDER_ID');
    this.waTemplate = config.get('OTP_WHATSAPP_TEMPLATE');
    this.smsTemplateId = config.get('OTP_SMS_TEMPLATE_ID');
    this.smsBase = config.get('GUPSHUP_SMS_API_BASE').replace(/\/$/, '');
    this.smsUserId = config.get('GUPSHUP_SMS_USER_ID');
    this.smsPassword = config.get('GUPSHUP_SMS_PASSWORD');
  }

  async send(input: OtpSendInput): Promise<OtpSendResult> {
    if (input.channel === 'email') throw new Error('GupshupOtpProvider does not deliver email OTPs');
    if (input.channel === 'whatsapp') {
      try {
        return await this.sendWhatsApp(input);
      } catch (err) {
        this.logger.warn(`Gupshup WhatsApp OTP failed, falling back to SMS: ${scrubPii((err as Error).message)}`);
      }
    }
    return this.sendSms(input);
  }

  private async sendWhatsApp(input: OtpSendInput): Promise<OtpSendResult> {
    const form = new URLSearchParams({
      channel: 'whatsapp',
      source: this.source,
      destination: toMsisdn(input.to),
      'src.name': this.source,
      template: JSON.stringify({ id: this.waTemplate, params: [input.code] }),
    });
    const res = (await postOrThrow('Gupshup WhatsApp', `${this.base}/wa/api/v1/template/msg`, {
      headers: { apikey: this.apiKey, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: form.toString(),
    })) as { status?: string; messageId?: string; raw?: string };
    if (typeof res.raw === 'string') throw new Error(`Gupshup WhatsApp unrecognised response: ${res.raw}`);
    if (res.status && res.status !== 'submitted' && res.status !== 'success') throw new Error(`Gupshup WhatsApp status ${res.status}`);
    return { channel: 'whatsapp', providerRef: res.messageId };
  }

  private async sendSms(input: OtpSendInput): Promise<OtpSendResult> {
    if (!this.smsUserId || !this.smsPassword) throw new Error('GUPSHUP_SMS_USER_ID and GUPSHUP_SMS_PASSWORD are required for Gupshup SMS');
    const form = new URLSearchParams({
      method: 'SendMessage',
      send_to: toMsisdn(input.to),
      msg: `${input.code} is your ${APP_NAME} verification code. It expires in ${input.ttlMinutes} minutes. Do not share it.`,
      msg_type: 'TEXT',
      userid: this.smsUserId,
      password: this.smsPassword,
      auth_scheme: 'plain',
      v: '1.1',
      format: 'json',
      mask: this.source,
      ...(this.smsTemplateId ? { dltTemplateId: this.smsTemplateId } : {}),
    });
    const res = (await postOrThrow('Gupshup SMS', `${this.smsBase}/GatewayAPI/rest`, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: form.toString(),
    })) as { response?: { status?: string; id?: string; details?: string }; raw?: string };
    if (typeof res.raw === 'string') {
      const [state, code, ...rest] = res.raw.split('|').map((part) => part.trim());
      if (state?.toLowerCase() !== 'success') throw new Error(`Gupshup SMS ${state || 'unrecognised response'} ${code ?? ''} ${rest.join(' ')}`.trim());
      return { channel: 'sms', providerRef: rest.at(-1) || code };
    }
    const status = res.response?.status;
    if (!status || status.toLowerCase() !== 'success') throw new Error(`Gupshup SMS status ${status ?? 'missing'}: ${res.response?.details ?? ''}`);
    return { channel: 'sms', providerRef: res.response?.id };
  }
}
