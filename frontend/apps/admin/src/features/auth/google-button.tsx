'use client';

import { toast } from '@velvet/ui';
import Script from 'next/script';
import { useCallback, useEffect, useRef, useState } from 'react';

interface GoogleCredentialResponse {
  credential?: string;
}
interface GoogleIdApi {
  initialize: (opts: {
    client_id: string;
    callback: (resp: GoogleCredentialResponse) => void;
    ux_mode?: 'popup' | 'redirect';
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    use_fedcm_for_prompt?: boolean;
    hd?: string;
  }) => void;
  renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
  cancel: () => void;
}
declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleIdApi } };
  }
}

export interface GoogleButtonProps {
  onCredential: (idToken: string) => void;
  disabled?: boolean;
  text?: 'signin_with' | 'signup_with' | 'continue_with';
}

const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

export function GoogleButton({ onCredential, disabled, text = 'continue_with' }: GoogleButtonProps) {
  const ref = useRef<HTMLDivElement>(null);
  const cbRef = useRef(onCredential);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    cbRef.current = onCredential;
  }, [onCredential]);

  const render = useCallback(() => {
    const api = window.google?.accounts?.id;
    const el = ref.current;
    if (!api || !el || !clientId) return;
    api.initialize({
      client_id: clientId,
      ux_mode: 'popup',
      cancel_on_tap_outside: true,
      use_fedcm_for_prompt: true,
      hd: process.env.NEXT_PUBLIC_GOOGLE_HOSTED_DOMAIN || undefined,
      callback: (resp) => {
        if (resp.credential) cbRef.current(resp.credential);
        else toast.error('Google sign-in was cancelled.');
      },
    });
    el.innerHTML = '';
    api.renderButton(el, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      text,
      logo_alignment: 'left',
      width: Math.min(400, Math.max(240, el.clientWidth)),
    });
    setReady(true);
  }, [text]);

  useEffect(() => {
    if (window.google?.accounts?.id) render();
  }, [render]);

  if (!clientId) return null;

  return (
    <>
      <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onLoad={render} />
      <div
        className={disabled ? 'pointer-events-none opacity-50' : undefined}
        aria-busy={!ready || undefined}
      >
        <div ref={ref} className="flex min-h-11 w-full justify-center" />
      </div>
    </>
  );
}
