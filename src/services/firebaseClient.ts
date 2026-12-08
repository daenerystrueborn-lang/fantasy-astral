import { Capacitor } from '@capacitor/core';
import { SocialLogin } from '@capgo/capacitor-social-login';
import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInAnonymously,
  signInWithCredential,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const firebaseApp = initializeApp(firebaseConfig);
export const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);

function createPersistentAuth(): Auth {
  try {
    return initializeAuth(firebaseApp, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    });
  } catch {
    return getAuth(firebaseApp);
  }
}

export const auth = createPersistentAuth();

let nativeSocialLoginReady = false;

async function ensureNativeGoogleLoginInitialized(): Promise<void> {
  if (nativeSocialLoginReady) return;
  const webClientId = String(firebaseConfig.oAuthClientId ?? '').trim();
  if (!webClientId) {
    throw new Error(
      'Missing Google Web Client ID in firebase-applet-config.json for native Android sign-in.'
    );
  }
  await SocialLogin.initialize({
    google: {
      webClientId,
      mode: 'online',
      skipAuthOnlyAuthorizationAfterSignIn: true,
    },
  });
  nativeSocialLoginReady = true;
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
  path: string | null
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

let connectionTested = false;

export async function testFirestoreConnection(): Promise<boolean> {
  if (connectionTested) return true;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export function isAnonymousProviderError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  const msg = error instanceof Error ? error.message : String(error ?? '');
  return (
    code === 'auth/operation-not-allowed' ||
    code === 'auth/admin-restricted-operation' ||
    msg.includes('operation-not-allowed') ||
    msg.includes('admin-restricted-operation')
  );
}

export async function signInAnonymouslyForFirebase(): Promise<User> {
  if (auth.currentUser) {
    return auth.currentUser;
  }
  try {
    const cred = await signInAnonymously(auth);
    return cred.user;
  } catch (error) {
    if (isAnonymousProviderError(error)) {
      throw new Error(
        'Anonymous Cloud Chat is not enabled yet in Firebase Console (Authentication → Sign-in method → Anonymous).'
      );
    }
    throw error;
  }
}

export async function signInWithGoogleForFirebase(): Promise<User> {
  if (Capacitor.isNativePlatform()) {
    await ensureNativeGoogleLoginInitialized();
    const res = await SocialLogin.login({
      provider: 'google',
      options: {
        style: 'standard',
      },
    });
    const idToken =
      res.result.responseType === 'online' ? res.result.idToken : null;
    if (!idToken) {
      throw new Error(
        'Google sign-in did not return an ID token. Verify your Android app package ID and SHA-1 fingerprint are added in Firebase Console.'
      );
    }
    const credential = GoogleAuthProvider.credential(idToken);
    const cred = await signInWithCredential(auth, credential);
    return cred.user;
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutFirebase(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await SocialLogin.logout({ provider: 'google' }).catch(() => {});
  }
  await signOut(auth);
}

export function subscribeFirebaseAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}
