import { z } from 'zod';
import { OTP_CHANNELS, OTP_PURPOSES } from '../enums.js';
import {
  emailSchema,
  gstinSchema,
  indianMobileSchema,
  instagramHandleSchema,
  meSchema,
  passwordSchema,
  youtubeHandleSchema,
} from './common.js';

export const otpSendBodySchema = z.object({
  channel: z.enum(OTP_CHANNELS),
  identifier: z.string().trim().min(3).max(254),
  purpose: z.enum(OTP_PURPOSES),
});
export type OtpSendBody = z.infer<typeof otpSendBodySchema>;

export const otpSentSchema = z.object({
  otpId: z.uuid(),
  maskedTarget: z.string(),
  channel: z.enum(OTP_CHANNELS),
  resendAfterSec: z.number().int(),
  expiresInSec: z.number().int(),
});
export type OtpSent = z.infer<typeof otpSentSchema>;

export const otpVerifyBodySchema = z.object({
  otpId: z.uuid(),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
});
export type OtpVerifyBody = z.infer<typeof otpVerifyBodySchema>;

export const creatorSignupBodySchema = z.object({
  name: z.string().trim().min(2).max(80),
  instagram: instagramHandleSchema,
  youtube: youtubeHandleSchema.optional(),
  email: emailSchema,
  whatsapp: indianMobileSchema,
  yearsExperience: z.number().int().min(0).max(60),
  dateOfBirth: z.iso.date().optional(),
});
export type CreatorSignupBody = z.infer<typeof creatorSignupBodySchema>;

export const brandSignupBodySchema = z.object({
  companyName: z.string().trim().min(2).max(120),
  gstin: gstinSchema,
  workEmail: emailSchema,
  phone: indianMobileSchema,
  password: passwordSchema,
  contactName: z.string().trim().min(2).max(80).optional(),
});
export type BrandSignupBody = z.infer<typeof brandSignupBodySchema>;

export const loginBodySchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
export type LoginBody = z.infer<typeof loginBodySchema>;

export const googleAuthBodySchema = z.object({ idToken: z.string().min(20) });
export type GoogleAuthBody = z.infer<typeof googleAuthBodySchema>;

export const mfaVerifyBodySchema = z.object({
  mfaToken: z.string().min(20),
  code: z.string().trim().regex(/^\d{6}$/),
});
export type MfaVerifyBody = z.infer<typeof mfaVerifyBodySchema>;

export const mfaRequiredSchema = z.object({ mfaRequired: z.literal(true), mfaToken: z.string() });
export type MfaRequired = z.infer<typeof mfaRequiredSchema>;

export const refreshBodySchema = z.object({ refreshToken: z.string().min(20).optional() });
export type RefreshBody = z.infer<typeof refreshBodySchema>;

export const passwordForgotBodySchema = z.object({ email: emailSchema });
export type PasswordForgotBody = z.infer<typeof passwordForgotBodySchema>;

export const passwordResetBodySchema = z.object({ token: z.string().min(20), password: passwordSchema });
export type PasswordResetBody = z.infer<typeof passwordResetBodySchema>;

export const passwordChangeBodySchema = z.object({ currentPassword: z.string().min(1), newPassword: passwordSchema });
export type PasswordChangeBody = z.infer<typeof passwordChangeBodySchema>;

export const authTokensSchema = z.object({
  accessToken: z.string().optional(),
  refreshToken: z.string().optional(),
  expiresIn: z.number().int(),
  user: meSchema,
  isNewUser: z.boolean(),
});
export type AuthTokens = z.infer<typeof authTokensSchema>;

export const loginResultSchema = z.union([authTokensSchema, mfaRequiredSchema]);
export type LoginResult = z.infer<typeof loginResultSchema>;

export const totpSetupResponseSchema = z.object({ secret: z.string(), otpauthUrl: z.string() });
export type TotpSetupResponse = z.infer<typeof totpSetupResponseSchema>;
export const totpEnableBodySchema = z.object({ code: z.string().regex(/^\d{6}$/) });
export type TotpEnableBody = z.infer<typeof totpEnableBodySchema>;

export const webauthnResponseBodySchema = z.object({ response: z.record(z.string(), z.unknown()) });
export type WebauthnResponseBody = z.infer<typeof webauthnResponseBodySchema>;

export const stepUpVerifyBodySchema = z.union([
  z.object({ method: z.literal('totp'), code: z.string().regex(/^\d{6}$/) }),
  z.object({ method: z.literal('webauthn'), response: z.record(z.string(), z.unknown()) }),
]);
export type StepUpVerifyBody = z.infer<typeof stepUpVerifyBodySchema>;

export const stepUpResultSchema = z.object({ ok: z.literal(true), validUntil: z.iso.datetime({ offset: true }), stepUpUntil: z.iso.datetime({ offset: true }).optional() });
export type StepUpResult = z.infer<typeof stepUpResultSchema>;
