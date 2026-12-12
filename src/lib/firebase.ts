import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

// In-memory custom session token for email/password authentication (never stored in localStorage)
let customSessionToken: string | null = null;

export function setCustomSessionToken(token: string | null) {
  customSessionToken = token;
}

export function getCustomSessionToken(): string | null {
  return customSessionToken;
}

export const signInWithGoogle = async () => {
  const credential = await signInWithPopup(auth, googleAuthProvider);
  customSessionToken = null;
  return credential;
};

export const logOut = async () => {
  customSessionToken = null;
  if (auth.currentUser) {
    await signOut(auth);
  }
};

export async function getActiveBearerToken(): Promise<string | null> {
  if (customSessionToken) {
    return customSessionToken;
  }
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken();
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = await getActiveBearerToken();
  if (!token) {
    throw new Error('Avtorizatsiya talab qilinadi. Iltimos, tizimga kiring.');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
