import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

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

export async function signInWithGoogle(): Promise<{ user: User; accessToken: string | null }> {
  const result = await signInWithPopup(auth, googleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken || null;
  setCachedToken(token);
  return { user: result.user, accessToken: token };
}

export async function signOutUser() {
  setCachedToken(null);
  return signOut(auth);
}
