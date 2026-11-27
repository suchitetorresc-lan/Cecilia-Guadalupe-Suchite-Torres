import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  collection,
  getDocsFromServer,
  getFirestore,
  limit,
  query,
  where,
  type Firestore,
} from 'firebase/firestore';
import type { DataSourceMode } from './types.ts';

const firebaseConfig: FirebaseOptions = {
  apiKey: 'AIzaSyCjpxYlRtPKB1XwDzuPG5ICNRQsP6dRJ_Y',
  authDomain: 'dulcette-pasteleria.firebaseapp.com',
  projectId: 'dulcette-pasteleria',
  storageBucket: 'dulcette-pasteleria.firebasestorage.app',
  messagingSenderId: '443134454028',
  appId: '1:443134454028:web:a3be02705b97e5d5c38129',
};

export const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth: Auth = getAuth(app);
export const db: Firestore = getFirestore(app);

export const DEFAULT_AUTH_SOURCE: DataSourceMode =
  import.meta.env.VITE_AUTH_SOURCE === 'local' ? 'local' : 'firebase';

export const DEFAULT_DATA_SOURCE: DataSourceMode =
  import.meta.env.VITE_DATA_SOURCE === 'firebase' ? 'firebase' : 'local';

export async function testFirestoreConnection(): Promise<{
  ok: boolean;
  count?: number;
  error?: string;
}> {
  try {
    const q = query(
      collection(db, 'products'),
      where('available', '==', true),
      limit(1)
    );
    const snapshot = await getDocsFromServer(q);
    return { ok: true, count: snapshot.size };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('the client is offline')) {
      return {
        ok: false,
        error: 'El cliente está sin conexión o la configuración de Firestore no responde.',
      };
    }
    return { ok: false, error: message };
  }
}
