import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

interface CapacitorRuntime {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  nativePromise?: <T = unknown>(
    pluginName: string,
    methodName: string,
    options?: Record<string, unknown>,
  ) => Promise<T>;
  addListener?: (
    pluginName: string,
    eventName: string,
    callback: (data: Record<string, unknown>) => void,
  ) => { remove?: () => Promise<void> | void } | Promise<{ remove?: () => Promise<void> | void }>;
}

const DEFAULT_AUTH_BRIDGE_BASE =
  'https://ais-pre-dzav2khhmmi4rup7g6a7g2-598087401281.us-east1.run.app';
const AUTH_BRIDGE_BASE = String(
  import.meta.env.VITE_AUTH_BRIDGE_URL ||
    import.meta.env.VITE_API_BASE ||
    DEFAULT_AUTH_BRIDGE_BASE,
)
  .trim()
  .replace(/\/+$/, '');
const ANDROID_AUTH_RETURN_URL = 'com.programledger.app://auth-callback';
const PENDING_NATIVE_STATE_KEY = 'pl-pending-native-auth-state';

const app = initializeApp(firebaseConfig);
const firestoreDatabaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-0b7916a2-13a4-4361-a7e8-29b2964d3762';
export const db = getFirestore(app, firestoreDatabaseId);
export const auth = getAuth(app);

export const GOOGLE_TASKS_SCOPES = ['https://www.googleapis.com/auth/tasks'] as const;

export const googleProvider = new GoogleAuthProvider();
GOOGLE_TASKS_SCOPES.forEach((scope) => googleProvider.addScope(scope));

// In-memory only OAuth access token cache (never written to localStorage/sessionStorage)
let cachedTasksAccessToken: string | null = null;
const tokenListeners = new Set<(token: string | null) => void>();

function setCachedToken(token: string | null) {
  cachedTasksAccessToken = token;
  tokenListeners.forEach((cb) => cb(token));
}

onAuthStateChanged(auth, (user: User | null) => {
  if (!user) {
    setCachedToken(null);
  }
});

export function subscribeTasksToken(cb: (token: string | null) => void): () => void {
  tokenListeners.add(cb);
  cb(cachedTasksAccessToken);
  return () => {
    tokenListeners.delete(cb);
  };
}

export function getTasksAccessToken(): string | null {
  return cachedTasksAccessToken;
}

export function clearTasksAccessToken(): void {
  setCachedToken(null);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

function getCapacitorRuntime(): CapacitorRuntime | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: CapacitorRuntime }).Capacitor;
  return cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform() ? cap : null;
}

function generateAuthNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

interface PendingNativeAuth {
  state: string;
  resolve: (res: { user: User; accessToken: string | null }) => void;
  reject: (err: Error) => void;
  timer: number;
}

let pendingAndroidAuth: PendingNativeAuth | null = null;
let nativeAuthInitialized = false;
let nativeAuthSuccessCallback: ((res: { user: User; accessToken: string | null }) => void) | null =
  null;

function readSavedNativeState(): string | null {
  try {
    return sessionStorage.getItem(PENDING_NATIVE_STATE_KEY);
  } catch {
    return null;
  }
}

function saveNativeState(state: string | null): void {
  try {
    if (state) {
      sessionStorage.setItem(PENDING_NATIVE_STATE_KEY, state);
    } else {
      sessionStorage.removeItem(PENDING_NATIVE_STATE_KEY);
    }
  } catch {
    // ignore storage limits
  }
}

async function completeWithGoogleTokens(
  idToken: string,
  accessToken: string | null,
): Promise<{ user: User; accessToken: string | null }> {
  const credential = GoogleAuthProvider.credential(idToken, accessToken || undefined);
  const result = await signInWithCredential(auth, credential);
  setCachedToken(accessToken);
  return { user: result.user, accessToken };
}

async function handleAndroidCallbackUrl(rawUrl: string): Promise<void> {
  if (!rawUrl || !rawUrl.startsWith(ANDROID_AUTH_RETURN_URL)) return;
  const hashIndex = rawUrl.indexOf('#');
  if (hashIndex === -1) return;

  const fragment = new URLSearchParams(rawUrl.slice(hashIndex + 1));
  const idToken = fragment.get('id_token') || '';
  const accessToken = fragment.get('access_token') || null;
  const returnedState = fragment.get('state') || '';

  const expectedState = pendingAndroidAuth?.state || readSavedNativeState();
  if (!idToken || !returnedState || !expectedState || returnedState !== expectedState) {
    return;
  }

  saveNativeState(null);
  const cap = getCapacitorRuntime();
  cap?.nativePromise?.('Browser', 'close', {}).catch(() => {});

  const pending = pendingAndroidAuth;
  pendingAndroidAuth = null;
  if (pending) {
    window.clearTimeout(pending.timer);
  }

  try {
    const signedIn = await completeWithGoogleTokens(idToken, accessToken);
    if (pending) {
      pending.resolve(signedIn);
    } else {
      nativeAuthSuccessCallback?.(signedIn);
    }
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    if (pending) {
      pending.reject(error);
    }
  }
}

export function initNativeAuthListener(
  onColdSignIn?: (res: { user: User; accessToken: string | null }) => void,
): void {
  if (onColdSignIn) {
    nativeAuthSuccessCallback = onColdSignIn;
  }
  if (nativeAuthInitialized) return;
  const cap = getCapacitorRuntime();
  if (!cap) return;
  nativeAuthInitialized = true;

  try {
    cap.addListener?.('App', 'appUrlOpen', (data) => {
      const url = typeof data?.url === 'string' ? data.url : '';
      if (url) {
        void handleAndroidCallbackUrl(url);
      }
    });
    cap
      .nativePromise?.<{ url?: string }>('App', 'getLaunchUrl', {})
      .then((launch) => {
        if (launch?.url) {
          void handleAndroidCallbackUrl(launch.url);
        }
      })
      .catch(() => {});
  } catch {
    // App plugin unavailable
  }
}

async function signInWithAndroidBrowser(
  cap: CapacitorRuntime,
): Promise<{ user: User; accessToken: string | null }> {
  initNativeAuthListener();
  const state = generateAuthNonce();
  saveNativeState(state);

  const bridgeUrl = `${AUTH_BRIDGE_BASE}/?nativeAuth=1&returnUrl=${encodeURIComponent(ANDROID_AUTH_RETURN_URL)}&state=${encodeURIComponent(state)}`;

  if (pendingAndroidAuth) {
    window.clearTimeout(pendingAndroidAuth.timer);
    pendingAndroidAuth.reject(new Error('Replaced by a newer sign-in attempt.'));
    pendingAndroidAuth = null;
  }

  const waitForCallback = new Promise<{ user: User; accessToken: string | null }>(
    (resolve, reject) => {
      const timer = window.setTimeout(() => {
        if (pendingAndroidAuth?.state === state) {
          pendingAndroidAuth = null;
          saveNativeState(null);
          reject(new Error('Sign-in timed out. Return to the app after completing Google Sign-In.'));
        }
      }, 3 * 60 * 1000);
      pendingAndroidAuth = { state, resolve, reject, timer };
    },
  );

  try {
    if (cap.nativePromise) {
      await cap.nativePromise('Browser', 'open', { url: bridgeUrl });
    } else {
      window.open(bridgeUrl, '_system');
    }
  } catch {
    // Fallback if @capacitor/browser is not installed in a custom local build
    window.location.href = bridgeUrl;
  }

  return waitForCallback;
}

export async function signInWithGoogle(): Promise<{ user: User; accessToken: string | null }> {
  const cap = getCapacitorRuntime();
  if (cap) {
    return signInWithAndroidBrowser(cap);
  }

  const desktopBridge = typeof window !== 'undefined' ? window.desktopBridge : undefined;

  try {
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const token = credential?.accessToken || null;
    setCachedToken(token);
    return { user: result.user, accessToken: token };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (
      desktopBridge?.isDesktop &&
      desktopBridge.startExternalAuth &&
      code !== 'auth/popup-closed-by-user' &&
      code !== 'auth/cancelled-popup-request'
    ) {
      const state = generateAuthNonce();
      const tokens = await desktopBridge.startExternalAuth(AUTH_BRIDGE_BASE, state);
      if (tokens.state !== state || !tokens.idToken) {
        throw new Error('Browser sign-in verification failed.');
      }
      return completeWithGoogleTokens(tokens.idToken, tokens.accessToken);
    }
    throw err;
  }
}

export function formatSignInError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Sign-in was cancelled before completing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Popup was blocked by browser settings. Allow popups for this site and try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return `This domain (${window.location.hostname}) is not authorized in Firebase Auth settings yet.`;
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to Google Sign-In. Check your internet connection.';
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Could not complete Google Sign-In.';
}

export async function signOutUser() {
  setCachedToken(null);
  return signOut(auth);
}
