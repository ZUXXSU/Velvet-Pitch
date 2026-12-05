import { Body, Controller, Delete, Get, Header, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import {
  WEB_AUTH,
  brandSignupBodySchema,
  creatorSignupBodySchema,
  googleAuthBodySchema,
  loginBodySchema,
  mfaVerifyBodySchema,
  otpSendBodySchema,
  otpSentSchema,
  otpVerifyBodySchema,
  passwordChangeBodySchema,
  passwordForgotBodySchema,
  passwordResetBodySchema,
  refreshBodySchema,
  stepUpVerifyBodySchema,
  totpEnableBodySchema,
  type BrandSignupBody,
  type CreatorSignupBody,
  type GoogleAuthBody,
  type LoginBody,
  type MfaVerifyBody,
  type OtpSendBody,
  type OtpVerifyBody,
  type PasswordChangeBody,
  type PasswordForgotBody,
  type PasswordResetBody,
  type RefreshBody,
  type StepUpVerifyBody,
  type TotpEnableBody,
} from '@velvet/shared';
import { ConfigService } from '../../../config/config.service.js';
import { Kinds } from '../../../common/decorators/roles.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Public } from '../../../common/decorators/public.decorator.js';
import { Serialize } from '../../../common/decorators/serialize.decorator.js';
import { DEFAULT_STEP_UP_MAX_AGE_SEC, RequireStepUp } from '../../../common/decorators/step-up.decorator.js';
import { AppError } from '../../../common/errors.js';
import { AuthThrottle, OtpThrottle } from '../../../infra/rate-limit/rate-limit.js';
import { ZodBody } from '../../../common/zod.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import type { VelvetRequest } from '../../../common/types/request.js';
import { assertCsrf, clearAuthCookies, isWebClient, readAuthCookie, readCookie, setAuthCookies } from '../../../common/web/web-auth.js';
import { AuthService, type AuthResult, type MfaChallengeResult } from './auth.service.js';
import { MfaService } from './mfa.service.js';
import { SessionService, type SessionContext } from './session.service.js';

const mfaTokenBodySchema = z.object({ mfaToken: z.string().min(20) });
const mfaWebauthnBodySchema = z.object({ mfaToken: z.string().min(20), response: z.record(z.string(), z.unknown()) });
const switchBrandBodySchema = z.object({ brandId: z.uuid() });
const webauthnRegisterBodySchema = z.object({ response: z.record(z.string(), z.unknown()), name: z.string().trim().min(1).max(60).optional() });
const credentialBodySchema = z.object({ credential: z.record(z.string(), z.unknown()), name: z.string().trim().min(1).max(60).optional() });
const mfaCredentialBodySchema = z.object({ mfaToken: z.string().min(20), credential: z.record(z.string(), z.unknown()) });
const stepUpCodeBodySchema = z.object({ code: z.string().regex(/^\d{6}$/) });
const deviceIdSchema = z.string().min(1).max(512);

async function asStepUpFailure<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (err instanceof AppError && err.getStatus() === 401) throw new AppError(err.code, err.message, 400, err.details);
    throw err;
  }
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly mfa: MfaService,
    private readonly sessions: SessionService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @OtpThrottle()
  @Post('otp/send')
  @HttpCode(200)
  @Serialize(otpSentSchema)
  sendOtp(@Req() req: VelvetRequest, @Body(ZodBody(otpSendBodySchema)) body: OtpSendBody) {
    return this.auth.sendOtp(body, req.ip);
  }

  @Public()
  @AuthThrottle()
  @Post('otp/verify')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async verifyOtp(@Req() req: VelvetRequest, @Res({ passthrough: true }) reply: FastifyReply, @Body(ZodBody(otpVerifyBodySchema)) body: OtpVerifyBody) {
    return this.respond(req, reply, await this.auth.verifyOtp(body.otpId, body.code, this.ctx(req)));
  }

  @Public()
  @OtpThrottle()
  @Post('creator/signup')
  @HttpCode(200)
  @Serialize(otpSentSchema)
  creatorSignup(@Req() req: VelvetRequest, @Body(ZodBody(creatorSignupBodySchema)) body: CreatorSignupBody) {
    return this.auth.creatorSignup(body, req.ip);
  }

  @Public()
  @OtpThrottle()
  @Post('brand/signup')
  @HttpCode(200)
  @Serialize(otpSentSchema)
  brandSignup(@Req() req: VelvetRequest, @Body(ZodBody(brandSignupBodySchema)) body: BrandSignupBody) {
    return this.auth.brandSignup(body, req.ip);
  }

  @Public()
  @AuthThrottle()
  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async login(@Req() req: VelvetRequest, @Res({ passthrough: true }) reply: FastifyReply, @Body(ZodBody(loginBodySchema)) body: LoginBody) {
    return this.respond(req, reply, await this.auth.login(body.email, body.password, this.ctx(req)));
  }

  @Public()
  @AuthThrottle()
  @Post('google')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async google(@Req() req: VelvetRequest, @Res({ passthrough: true }) reply: FastifyReply, @Body(ZodBody(googleAuthBodySchema)) body: GoogleAuthBody) {
    return this.respond(req, reply, await this.auth.loginWithGoogle(body.idToken, this.ctx(req)));
  }

  @Public()
  @AuthThrottle()
  @Post('mfa/verify')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async mfaVerify(@Req() req: VelvetRequest, @Res({ passthrough: true }) reply: FastifyReply, @Body(ZodBody(mfaVerifyBodySchema)) body: MfaVerifyBody) {
    return this.respond(req, reply, await this.auth.verifyMfa(body.mfaToken, body.code, this.ctx(req)));
  }

  @Public()
  @AuthThrottle()
  @Post('mfa/webauthn/options')
  @HttpCode(200)
  mfaWebauthnOptions(@Body(ZodBody(mfaTokenBodySchema)) body: { mfaToken: string }) {
    return this.auth.mfaWebauthnOptions(body.mfaToken);
  }

  @Public()
  @AuthThrottle()
  @Post('mfa/webauthn/verify')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async mfaWebauthnVerify(
    @Req() req: VelvetRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body(ZodBody(mfaWebauthnBodySchema)) body: { mfaToken: string; response: Record<string, unknown> },
  ) {
    return this.respond(req, reply, await this.auth.verifyMfaWebauthn(body.mfaToken, body.response, this.ctx(req)));
  }

  @Public()
  @AuthThrottle()
  @Post('mfa/totp/enroll')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  enrollTotp(@Body(ZodBody(mfaTokenBodySchema)) body: { mfaToken: string }) {
    return this.auth.enrollTotpWithMfaToken(body.mfaToken);
  }

  @Public()
  @AuthThrottle()
  @Post('mfa/totp/enroll/verify')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async enrollTotpVerify(
    @Req() req: VelvetRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body(ZodBody(mfaVerifyBodySchema)) body: MfaVerifyBody,
  ) {
    return this.respond(req, reply, await this.auth.enableTotpWithMfaToken(body.mfaToken, body.code, this.ctx(req)));
  }

  @Post('mfa/totp/setup')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  totpSetup(@CurrentUser() user: AuthUser) {
    return this.mfa.totpSetup(user.userId);
  }

  @Post('mfa/totp/enable')
  @HttpCode(200)
  async totpEnable(@CurrentUser() user: AuthUser, @Body(ZodBody(totpEnableBodySchema)) body: TotpEnableBody) {
    await this.mfa.totpEnable(user.userId, body.code);
    await this.sessions.markStepUp(user.sessionId, 'totp');
    return { ok: true as const };
  }

  @Post('webauthn/register/options')
  @HttpCode(200)
  webauthnRegisterOptions(@CurrentUser() user: AuthUser) {
    return this.mfa.webauthnRegisterOptions(user.userId);
  }

  @Post('webauthn/register/verify')
  @HttpCode(200)
  async webauthnRegisterVerify(
    @CurrentUser() user: AuthUser,
    @Body(ZodBody(webauthnRegisterBodySchema)) body: { response: Record<string, unknown>; name?: string },
  ) {
    const res = await this.mfa.webauthnRegisterVerify(user.userId, body.response, body.name);
    await this.sessions.markStepUp(user.sessionId, 'webauthn');
    return { ok: true as const, id: res.id };
  }

  @Post('step-up/options')
  @HttpCode(200)
  async stepUpOptions(@CurrentUser() user: AuthUser) {
    const [totp, passkeys] = await Promise.all([this.mfa.hasTotp(user.userId), this.mfa.hasAnyFactor(user.userId)]);
    const methods: string[] = [];
    if (totp) methods.push('totp');
    let webauthn: unknown = null;
    if (passkeys) {
      try {
        webauthn = await this.mfa.webauthnAuthOptions(user.userId);
        methods.push('webauthn');
      } catch {
        webauthn = null;
      }
    }
    if (!methods.length) throw new AppError('MFA_REQUIRED', 'Set up an authenticator app or passkey first', 403);
    return { methods, webauthn };
  }

  @Post('step-up/verify')
  @HttpCode(200)
  stepUpVerify(@CurrentUser() user: AuthUser, @Body(ZodBody(stepUpVerifyBodySchema)) body: StepUpVerifyBody) {
    return this.completeStepUp(user, body);
  }

  @Post('step-up')
  @HttpCode(200)
  stepUpWithCode(@CurrentUser() user: AuthUser, @Body(ZodBody(stepUpCodeBodySchema)) body: { code: string }) {
    return this.completeStepUp(user, { method: 'totp', code: body.code });
  }

  @Post('step-up/passkey/options')
  @HttpCode(200)
  stepUpPasskeyOptions(@CurrentUser() user: AuthUser) {
    return this.mfa.webauthnAuthOptions(user.userId);
  }

  @Post('step-up/passkey/verify')
  @HttpCode(200)
  stepUpPasskeyVerify(@CurrentUser() user: AuthUser, @Body(ZodBody(credentialBodySchema)) body: { credential: Record<string, unknown> }) {
    return this.completeStepUp(user, { method: 'webauthn', response: body.credential });
  }

  @Public()
  @AuthThrottle()
  @Post('mfa/passkey/options')
  @HttpCode(200)
  mfaPasskeyOptions(@Body(ZodBody(mfaTokenBodySchema)) body: { mfaToken: string }) {
    return this.auth.mfaWebauthnOptions(body.mfaToken);
  }

  @Public()
  @AuthThrottle()
  @Post('mfa/passkey/verify')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async mfaPasskeyVerify(
    @Req() req: VelvetRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body(ZodBody(mfaCredentialBodySchema)) body: { mfaToken: string; credential: Record<string, unknown> },
  ) {
    return this.respond(req, reply, await this.auth.verifyMfaWebauthn(body.mfaToken, body.credential, this.ctx(req)));
  }

  @Get('mfa/devices')
  @Header('Cache-Control', 'no-store')
  mfaDevices(@CurrentUser() user: AuthUser) {
    return this.mfa.listDevices(user.userId);
  }

  @Delete('mfa/devices/:id')
  @HttpCode(204)
  @RequireStepUp()
  async removeMfaDevice(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.mfa.removeDevice(user.userId, deviceIdSchema.parse(id), user.kind === 'admin');
  }

  @Post('mfa/totp/confirm')
  @HttpCode(200)
  async totpConfirm(@CurrentUser() user: AuthUser, @Body(ZodBody(totpEnableBodySchema)) body: TotpEnableBody) {
    await this.mfa.totpEnable(user.userId, body.code);
    await this.sessions.markStepUp(user.sessionId, 'totp');
    return { ok: true as const };
  }

  @Post('mfa/passkeys/options')
  @HttpCode(200)
  passkeyRegisterOptions(@CurrentUser() user: AuthUser) {
    return this.mfa.webauthnRegisterOptions(user.userId);
  }

  @Post('mfa/passkeys')
  @HttpCode(200)
  async passkeyRegister(@CurrentUser() user: AuthUser, @Body(ZodBody(credentialBodySchema)) body: { credential: Record<string, unknown>; name?: string }) {
    const res = await this.mfa.webauthnRegisterVerify(user.userId, body.credential, body.name);
    await this.sessions.markStepUp(user.sessionId, 'webauthn');
    return { ok: true as const, id: res.id };
  }

  private async completeStepUp(user: AuthUser, body: StepUpVerifyBody) {
    await asStepUpFailure(async () => {
      if (body.method === 'totp') await this.mfa.verifyTotp(user.userId, body.code);
      else await this.mfa.webauthnAuthVerify(user.userId, body.response);
    });
    const at = await this.sessions.markStepUp(user.sessionId, body.method);
    const until = new Date(at.getTime() + DEFAULT_STEP_UP_MAX_AGE_SEC * 1000).toISOString();
    return { ok: true as const, validUntil: until, stepUpUntil: until };
  }

  @Public()
  @AuthThrottle()
  @Post('refresh')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async refresh(@Req() req: VelvetRequest, @Res({ passthrough: true }) reply: FastifyReply, @Body(ZodBody(refreshBodySchema)) body: RefreshBody) {
    let token = body.refreshToken;
    if (!token) {
      token = readAuthCookie(req, 'refresh');
      if (token) assertCsrf(req, this.config.allowedOrigins);
    }
    if (!token) throw new AppError('REFRESH_INVALID', 'Session expired, sign in again', 401);
    try {
      return this.respond(req, reply, await this.auth.refresh(token, this.ctx(req)));
    } catch (err) {
      if (isWebClient(req)) clearAuthCookies(reply);
      throw err;
    }
  }

  @Kinds('brand_member')
  @Post('switch-brand')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async switchBrand(
    @CurrentUser() user: AuthUser,
    @Req() req: VelvetRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body(ZodBody(switchBrandBodySchema)) body: { brandId: string },
  ) {
    return this.respond(req, reply, await this.auth.switchBrand(user, body.brandId, this.ctx(req)));
  }

  @Post('logout')
  @HttpCode(200)
  async logout(@CurrentUser() user: AuthUser, @Res({ passthrough: true }) reply: FastifyReply) {
    await this.auth.logout(user.sessionId, user.userId);
    clearAuthCookies(reply);
    return { ok: true as const };
  }

  @Public()
  @OtpThrottle()
  @Post('password/forgot')
  @HttpCode(202)
  async forgot(@Body(ZodBody(passwordForgotBodySchema)) body: PasswordForgotBody) {
    await this.auth.forgotPassword(body.email);
    return { ok: true as const };
  }

  @Public()
  @AuthThrottle()
  @Post('password/reset')
  @HttpCode(200)
  async reset(@Body(ZodBody(passwordResetBodySchema)) body: PasswordResetBody) {
    await this.auth.resetPassword(body.token, body.password);
    return { ok: true as const };
  }

  @Public()
  @AuthThrottle()
  @Post('password/set')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async setPassword(@Req() req: VelvetRequest, @Res({ passthrough: true }) reply: FastifyReply, @Body(ZodBody(passwordResetBodySchema)) body: PasswordResetBody) {
    return this.respond(req, reply, await this.auth.setPasswordAndSignIn(body.token, body.password, this.ctx(req)));
  }

  @AuthThrottle()
  @Post('password/change')
  @HttpCode(200)
  async change(@CurrentUser() user: AuthUser, @Body(ZodBody(passwordChangeBodySchema)) body: PasswordChangeBody) {
    await this.auth.changePassword(user.userId, user.sessionId, body.currentPassword, body.newPassword);
    return { ok: true as const };
  }

  private ctx(req: VelvetRequest): SessionContext {
    const deviceId = req.headers['x-device-id'];
    return {
      clientType: isWebClient(req) ? 'web' : 'mobile',
      ip: req.ip,
      userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
      deviceId: typeof deviceId === 'string' ? deviceId.slice(0, 128) : undefined,
    };
  }

  private respond(req: VelvetRequest, reply: FastifyReply, result: AuthResult | MfaChallengeResult) {
    if ('mfaRequired' in result) return result;
    if (!isWebClient(req)) return result.body;
    setAuthCookies(reply, {
      accessToken: result.tokens.accessToken,
      accessTtlSec: result.tokens.expiresIn,
      refreshToken: result.tokens.refreshToken,
      refreshTtlSec: result.tokens.refreshTtlSec,
    });
    const { accessToken: _a, refreshToken: _r, ...rest } = result.body;
    return rest;
  }
}
