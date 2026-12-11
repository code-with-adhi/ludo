import { getApp, getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase } from 'firebase/database';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Object.values(firebaseConfig).every(Boolean);
let auth = null;
let db = null;
let signInPromise;

if (isFirebaseConfigured) {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getDatabase(app);

  if (import.meta.env.VITE_USE_EMULATOR === 'true') {
    connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
    connectDatabaseEmulator(db, 'localhost', 9000);
  }
}

export { auth, db };

/**
 * Resolves the current anonymous user, signing in when no user is persisted.
 * @returns {Promise<import('firebase/auth').User>}
 */
export function ensureSignedIn() {
  if (!isFirebaseConfigured) {
    return Promise.reject(new Error('Firebase is not configured. Copy .env.example to .env.local and add your Firebase settings.'));
  }
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  if (signInPromise) return signInPromise;

  signInPromise = new Promise((resolve, reject) => {
    const unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        unsubscribe();
        if (user) {
          resolve(user);
          return;
        }

        signInAnonymously(auth).then(
          (credential) => resolve(credential.user),
          reject,
        );
      },
      (error) => {
        unsubscribe();
        reject(error);
      },
    );
  });
  signInPromise = signInPromise.catch((error) => {
    signInPromise = undefined;
    throw error;
  });
  return signInPromise;
}
