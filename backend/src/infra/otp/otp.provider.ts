import type { OtpChannel } from '@velvet/shared';

export interface OtpSendInput {
  channel: OtpChannel;
  to: string;
  code: string;
  purpose: 'login' | 'signup';
  ttlMinutes: number;
}

export interface OtpSendResult {
  providerRef?: string;
  channel: OtpChannel;
}

export abstract class OtpProvider {
  abstract readonly name: string;
  abstract send(input: OtpSendInput): Promise<OtpSendResult>;
}
