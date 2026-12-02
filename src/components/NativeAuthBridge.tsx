import { useEffect, useState } from 'react';
import {
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import { auth, googleProvider } from '../services/firebase';

const BRIDGE_STORAGE_KEY = 'pl-native-auth-bridge-params';

interface BridgeParams {
  returnUrl: string;
  state: string;
}

export function isValidNativeReturnUrl(raw: string): boolean {
  if (raw === 'com.programledger.app://auth-callback') return true;
  return /^http:\/\/(127\.0\.0\.1|localhost):\d{4,5}\/auth-callback$/.test(raw);
}

function readBridgeParams(): BridgeParams | null {
  const params = new URLSearchParams(window.location.search);
  const urlReturn = params.get('returnUrl') || '';
  const urlState = params.get('state') || '';
  if (urlReturn && isValidNativeReturnUrl(urlReturn) && urlState) {
    const valid = { returnUrl: urlReturn, state: urlState };
    try {
      sessionStorage.setItem(BRIDGE_STORAGE_KEY, JSON.stringify(valid));
    } catch {
      // ignore storage failure
    }
    return valid;
  }

  try {
    const saved = sessionStorage.getItem(BRIDGE_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<BridgeParams>;
      if (parsed.returnUrl && isValidNativeReturnUrl(parsed.returnUrl) && parsed.state) {
        return { returnUrl: parsed.returnUrl, state: parsed.state };
      }
    }
  } catch {
    // ignore storage failure
  }
  return null;
}

function buildCallbackUrl(params: BridgeParams, idToken: string, accessToken: string | null): string {
  const hash = new URLSearchParams();
  hash.set('id_token', idToken);
  if (accessToken) hash.set('access_token', accessToken);
  hash.set('state', params.state);
  return `${params.returnUrl}#${hash.toString()}`;
}

export function NativeAuthBridge() {
  const [params] = useState<BridgeParams | null>(() => readBridgeParams());
  const [status, setStatus] = useState<'ready' | 'working' | 'returning' | 'error'>('ready');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [callbackHref, setCallbackHref] = useState<string>('');

  const completeWithCredential = (idToken: string | undefined, accessToken: string | undefined) => {
    if (!params) return;
    if (!idToken) {
      setStatus('error');
      setErrorMsg('Google did not return an ID token. Please try again.');
      return;
    }
    try {
      sessionStorage.removeItem(BRIDGE_STORAGE_KEY);
    } catch {
      // ignore
    }
    const href = buildCallbackUrl(params, idToken, accessToken || null);
    setCallbackHref(href);
    setStatus('returning');
    window.location.replace(href);
  };

  useEffect(() => {
    if (!params) return;
    let active = true;
    getRedirectResult(auth)
      .then((result) => {
        if (!active || !result) return;
        const cred = GoogleAuthProvider.credentialFromResult(result);
        completeWithCredential(cred?.idToken, cred?.accessToken);
      })
      .catch((err) => {
        if (!active) return;
        const code = typeof err?.code === 'string' ? err.code : '';
        if (code) {
          setStatus('error');
          setErrorMsg(`Sign-in error (${code}). Please tap Continue with Google to retry.`);
        }
      });
    return () => {
      active = false;
    };
  }, [params]);

  const handleContinue = async () => {
    if (!params) return;
    setStatus('working');
    setErrorMsg('');
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      completeWithCredential(cred?.idToken, cred?.accessToken);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirErr: unknown) {
          setStatus('error');
          setErrorMsg(
            (redirErr as { message?: string })?.message ||
              'Could not launch Google sign-in redirect.',
          );
          return;
        }
      }
      setStatus('error');
      setErrorMsg(
        code === 'auth/popup-closed-by-user'
          ? 'Sign-in window was closed. Tap Continue with Google to try again.'
          : `Sign-in failed (${code || 'unknown error'}).`,
      );
    }
  };

  if (!params) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink)] p-6">
        <div className="max-w-sm w-full rounded-[10px] border border-[var(--line)] bg-[var(--panel)] p-6 space-y-3">
          <h1 className="font-display text-lg font-semibold">Invalid sign-in request</h1>
          <p className="text-sm text-[var(--muted)]">
            Please start Google Sign-In again from the Program Ledger app.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink)] p-6">
      <div className="max-w-sm w-full rounded-[10px] border border-[var(--line)] bg-[var(--panel)] p-6 space-y-4">
        <div className="space-y-1.5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]">
            Program Ledger
          </div>
          <h1 className="font-display text-xl font-semibold tracking-tight">
            Sign in with Google
          </h1>
          <p className="text-sm text-[var(--muted)] leading-relaxed">
            Authenticate in your browser to sync your study ledger and Google Tasks back to the app.
          </p>
        </div>

        {status === 'returning' && callbackHref ? (
          <div className="space-y-3">
            <p className="text-sm font-medium text-[var(--ink)]">
              Signed in. Returning to Program Ledger…
            </p>
            <a
              href={callbackHref}
              className="block w-full text-center rounded-[8px] px-4 py-2.5 text-sm font-medium bg-[var(--accent)] text-[var(--panel)] hover:opacity-90 transition-opacity"
            >
              Open Program Ledger
            </a>
          </div>
        ) : (
          <button
            type="button"
            disabled={status === 'working'}
            onClick={handleContinue}
            className="w-full rounded-[8px] px-4 py-2.5 text-sm font-medium bg-[var(--accent)] text-[var(--panel)] hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
          >
            {status === 'working' ? 'Connecting to Google…' : 'Continue with Google'}
          </button>
        )}

        {errorMsg && (
          <p className="text-xs text-[#b42318] dark:text-[#f97066] leading-relaxed">{errorMsg}</p>
        )}
      </div>
    </div>
  );
}
