'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Banner, CheckboxRow, PillButton, PillInput, toast } from '@velvet/ui';
import { RedirectIfAuthenticated, useAuth } from '@velvet/web-auth';
import { Building2, FileText, Lock, Mail, Phone } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { PageLoading } from '@/components/app-shell';
import { AuthHeading } from '@/features/auth/auth-heading';
import { PasswordHints } from '@/features/auth/password-hints';
import { savePendingReferral } from '@/features/growth/redeem-referral';
import { gstinRegex, passwordSchema, workEmailSchema } from '@/features/auth/schemas';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

const schema = z
  .object({
    companyName: z.string().trim().min(2, 'Enter your company name').max(120, 'Too long'),
    gstin: z
      .string()
      .trim()
      .refine((v) => gstinRegex.test(v.toUpperCase()), 'Enter a valid 15-character GSTIN'),
    workEmail: workEmailSchema,
    phone: z
      .string()
      .trim()
      .refine((v) => /^[6-9]\d{9}$/.test(v.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')), 'Enter a valid 10-digit Indian mobile number'),
    password: passwordSchema,
    confirm: z.string(),
    terms: z.boolean().refine((v) => v, 'Please accept the terms to continue'),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords don’t match' });

type Values = z.infer<typeof schema>;

function SignupForm() {
  const t = useTranslations('auth');
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next');
  const [referral, setReferral] = useState(() => params.get('ref') ?? '');
  const { signupBrand } = useAuth();
  const {
    register,
    handleSubmit,
    control,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { companyName: '', gstin: '', workEmail: '', phone: '', password: '', confirm: '', terms: false },
  });

  const onSubmit = handleSubmit(async (v) => {
    const digits = v.phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
    try {
      const sent = await signupBrand({
        companyName: v.companyName.trim(),
        gstin: v.gstin.trim().toUpperCase(),
        workEmail: v.workEmail.trim().toLowerCase(),
        phone: `+91${digits}`,
        password: v.password,
      });
      savePendingReferral(referral);
      toast.success(`Code sent to ${sent.maskedTarget}`);
      router.push(next ? `${routes.verifyOtp}?next=${encodeURIComponent(next)}` : routes.verifyOtp);
    } catch (e) {
      setError('root', { message: errorMessage(e) });
    }
  });

  return (
    <div>
      <AuthHeading title={t('signupTitle')} subtitle={t('signupSubtitle')} />
      {errors.root?.message ? (
        <Banner tone="danger" className="mb-5">
          {errors.root.message}
        </Banner>
      ) : null}
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <PillInput
          label={t('companyName')}
          autoComplete="organization"
          leadingIcon={<Building2 />}
          placeholder="Acme Beauty Pvt Ltd"
          error={errors.companyName?.message}
          required
          {...register('companyName')}
        />
        <PillInput
          label={t('gstin')}
          autoComplete="off"
          leadingIcon={<FileText />}
          placeholder="27ABCDE1234F1Z5"
          maxLength={15}
          className="uppercase"
          hint="Used for GST tax invoices."
          error={errors.gstin?.message}
          required
          {...register('gstin')}
        />
        <PillInput
          label={t('email')}
          type="email"
          inputMode="email"
          autoComplete="email"
          leadingIcon={<Mail />}
          placeholder="you@company.com"
          error={errors.workEmail?.message}
          required
          {...register('workEmail')}
        />
        <PillInput
          label={t('phone')}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          leadingIcon={<Phone />}
          prefix="+91"
          placeholder="98765 43210"
          maxLength={14}
          error={errors.phone?.message}
          required
          {...register('phone')}
        />
        <PillInput
          label={t('password')}
          type="password"
          autoComplete="new-password"
          leadingIcon={<Lock />}
          error={errors.password?.message}
          required
          {...register('password')}
        />
        <PasswordHints value={watch('password')} />
        <PillInput
          label={t('confirmPassword')}
          type="password"
          autoComplete="new-password"
          leadingIcon={<Lock />}
          error={errors.confirm?.message}
          required
          {...register('confirm')}
        />
        <PillInput
          label="Referral code (optional)"
          placeholder="e.g. VELVET50"
          maxLength={32}
          value={referral}
          onChange={(e) => setReferral(e.target.value)}
        />
        <Controller
          control={control}
          name="terms"
          render={({ field }) => (
            <div>
              <CheckboxRow
                checked={field.value}
                onCheckedChange={field.onChange}
                title="I agree to the Terms of Service and Privacy Policy"
                description="Including the no-disintermediation policy: creator contact details are never shared."
              />
              {errors.terms?.message ? <p className="px-2 text-caption text-danger">{errors.terms.message}</p> : null}
            </div>
          )}
        />
        <PillButton type="submit" fullWidth loading={isSubmitting}>
          {t('createAccount')}
        </PillButton>
      </form>
      <p className="mt-8 text-center text-body text-on-surface-variant">
        {t('haveAccount')}{' '}
        <Link
          href={next ? `${routes.login}?next=${encodeURIComponent(next)}` : routes.login}
          className="font-semibold text-on-surface underline-offset-4 hover:underline"
        >
          {t('login')}
        </Link>
      </p>
    </div>
  );
}

export default function SignupPage() {
  return (
    <RedirectIfAuthenticated to={routes.dashboard} fallback={<PageLoading />}>
      <SignupForm />
    </RedirectIfAuthenticated>
  );
}
