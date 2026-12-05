import { http, requestRaw } from '../http';
import type { AuthTokens, LoginResult, Me, OtpChannel, OtpSent } from '../types';

export const authApi = {
  login: (body: { email: string; password: string }) => http.post<LoginResult>('/auth/login', body, { skipRefresh: true }),
  sendOtp: (body: { channel: OtpChannel; identifier: string; purpose: 'login' | 'signup' }) =>
    http.post<OtpSent>('/auth/otp/send', body, { skipRefresh: true }),
  verifyOtp: (body: { otpId: string; code: string }) => http.post<AuthTokens>('/auth/otp/verify', body, { skipRefresh: true }),
  brandSignup: (body: { companyName: string; gstin: string; workEmail: string; phone: string; password: string; contactName?: string }) =>
    http.post<OtpSent>('/auth/brand/signup', body, { skipRefresh: true }),
  creatorSignup: (body: {
    name: string;
    instagram: string;
    youtube?: string;
    email: string;
    whatsapp: string;
    yearsExperience: number;
    dateOfBirth?: string;
  }) => http.post<OtpSent>('/auth/creator/signup', body, { skipRefresh: true }),
  google: (body: { idToken: string }) => http.post<LoginResult>('/auth/google', body, { skipRefresh: true }),
  verifyMfa: (body: { mfaToken: string; code: string }) => http.post<AuthTokens>('/auth/mfa/verify', body, { skipRefresh: true }),
  logout: async () => {
    try {
      await requestRaw('/auth/logout', { method: 'POST', skipRefresh: true });
    } catch {
      return;
    }
  },
  forgotPassword: (body: { email: string }) => http.post<{ ok: true }>('/auth/password/forgot', body, { skipRefresh: true }),
  resetPassword: (body: { token: string; password: string }) => http.post<{ ok: true }>('/auth/password/reset', body, { skipRefresh: true }),
  setPassword: (body: { token: string; password: string }) => http.post<AuthTokens>('/auth/password/set', body, { skipRefresh: true }),
  changePassword: (body: { currentPassword: string; newPassword: string }) => http.post<{ ok: true }>('/auth/password/change', body),
  me: (signal?: AbortSignal) => http.get<Me>('/me', undefined, { signal }),
  registerDevice: (body: { token: string; platform: 'web' | 'android' | 'ios' }) => http.post<unknown>('/me/devices', body),
  removeDevice: (body: { token: string }) => http.del<unknown>('/me/devices', { body }),
};
