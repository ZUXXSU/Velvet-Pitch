'use client';

import { isPasskeySupported, useStepUp } from '@velvet/api-client';
import { Banner, Dialog, PillButton } from '@velvet/ui';
import { Fingerprint, ShieldCheck } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { errorMessage, isInvalidCodeError, isStepUpError } from '@/lib/errors';
import { OtpInput } from './otp-input';

const WINDOW_MS = 4.5 * 60_000;

interface StepUpRequest {
  title: string;
  description?: string;
  resolve: (ok: boolean) => void;
}

export interface StepUpOptions {
  title?: string;
  description?: string;
  force?: boolean;
}

interface StepUpContextValue {
  withStepUp: <T>(fn: () => Promise<T>, opts?: StepUpOptions) => Promise<T | undefined>;
  requestStepUp: (opts?: StepUpOptions) => Promise<boolean>;
  isFresh: () => boolean;
}

const StepUpContext = createContext<StepUpContextValue | null>(null);

export function StepUpProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<StepUpRequest | null>(null);
  const freshUntil = useRef(0);

  const isFresh = useCallback(() => Date.now() < freshUntil.current, []);

  const requestStepUp = useCallback(
    (opts: StepUpOptions = {}) =>
      new Promise<boolean>((resolve) => {
        setRequest({
          title: opts.title ?? 'Verify it’s you',
          description: opts.description,
          resolve,
        });
      }),
    [],
  );

  const withStepUp = useCallback(
    async <T,>(fn: () => Promise<T>, opts: StepUpOptions = {}): Promise<T | undefined> => {
      if (opts.force || !isFresh()) {
        const ok = await requestStepUp(opts);
        if (!ok) return undefined;
      }
      try {
        return await fn();
      } catch (e) {
        if (!isStepUpError(e)) throw e;
        freshUntil.current = 0;
        const ok = await requestStepUp(opts);
        if (!ok) return undefined;
        return fn();
      }
    },
    [isFresh, requestStepUp],
  );

  const finish = (ok: boolean, until?: string) => {
    if (ok) {
      const parsed = until ? Date.parse(until) : NaN;
      freshUntil.current = Number.isFinite(parsed) ? parsed - 5_000 : Date.now() + WINDOW_MS;
    }
    request?.resolve(ok);
    setRequest(null);
  };

  const value = useMemo(() => ({ withStepUp, requestStepUp, isFresh }), [withStepUp, requestStepUp, isFresh]);

  return (
    <StepUpContext.Provider value={value}>
      {children}
      {request ? <StepUpDialog request={request} onDone={finish} /> : null}
    </StepUpContext.Provider>
  );
}

function StepUpDialog({ request, onDone }: { request: StepUpRequest; onDone: (ok: boolean, until?: string) => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const stepUp = useStepUp();
  const passkey = isPasskeySupported();

  const submit = (value: string) => {
    if (value.length !== 6 || stepUp.isPending) return;
    setError(null);
    stepUp.mutate(
      { method: 'totp', code: value },
      {
        onSuccess: (r) => onDone(true, r?.stepUpUntil),
        onError: (e) => {
          setCode('');
          setError(isInvalidCodeError(e) ? 'That code is incorrect. Check your authenticator and try again.' : errorMessage(e));
        },
      },
    );
  };

  const usePasskey = () => {
    setError(null);
    stepUp.mutate(
      { method: 'passkey' },
      {
        onSuccess: (r) => onDone(true, r?.stepUpUntil),
        onError: (e) => setError(isInvalidCodeError(e) ? 'That passkey could not be verified. Try again or use your authenticator code.' : errorMessage(e)),
      },
    );
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onDone(false);
      }}
      size="sm"
      title={
        <span className="inline-flex items-center gap-2">
          <ShieldCheck className="size-5 text-accent-text" /> {request.title}
        </span>
      }
      description={request.description ?? 'This action is sensitive. Confirm with your authenticator code or passkey. It stays verified for 5 minutes.'}
      footer={
        <div className="flex w-full flex-col gap-2">
          <PillButton fullWidth loading={stepUp.isPending && code.length === 6} disabled={code.length !== 6} onClick={() => submit(code)}>
            Verify
          </PillButton>
          {passkey ? (
            <PillButton variant="secondary" fullWidth trailingIcon={<Fingerprint />} disabled={stepUp.isPending} onClick={usePasskey}>
              Use passkey
            </PillButton>
          ) : null}
        </div>
      }
    >
      <div className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <OtpInput value={code} onChange={setCode} onComplete={submit} disabled={stepUp.isPending} error={!!error} label="Authenticator code" />
      </div>
    </Dialog>
  );
}

export function useStepUpGate(): StepUpContextValue {
  const ctx = useContext(StepUpContext);
  if (!ctx) throw new Error('useStepUpGate must be used inside <StepUpProvider>');
  return ctx;
}
