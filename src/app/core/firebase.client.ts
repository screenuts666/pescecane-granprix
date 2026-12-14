import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import {
  CollectionReference,
  DocumentReference,
  Firestore,
  collection,
  doc,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { environment } from '../../environments/environment';

export const APP_ENVIRONMENT = environment;

export const FIREBASE_WEB_CONFIG = {
  apiKey: 'AIzaSyDhfDli2fz0U9ZL6hIVEdgJ8hApu9FrgzI',
  authDomain: 'pescecane-granprix.firebaseapp.com',
  projectId: 'pescecane-granprix',
  storageBucket: 'pescecane-granprix.firebasestorage.app',
  messagingSenderId: '96536895920',
  appId: '1:96536895920:web:c445e42ac90dd79424b675',
} as const;

export const SUPERMASTER_BOOTSTRAP_EMAIL = 'giradischi666@gmail.com';

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (cachedApp) {
    return cachedApp;
  }
  cachedApp = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_WEB_CONFIG);
  return cachedApp;
}

export function getFirebaseAuth(): Auth {
  if (cachedAuth) {
    return cachedAuth;
  }
  cachedAuth = getAuth(getFirebaseApp());
  return cachedAuth;
}

export function getFirebaseDb(): Firestore {
  if (cachedDb) {
    return cachedDb;
  }
  const app = getFirebaseApp();
  try {
    cachedDb = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    try {
      cachedDb = getFirestore(app);
    } catch {
      cachedDb = initializeFirestore(app, {
        localCache: memoryLocalCache(),
      });
    }
  }
  return cachedDb;
}

/**
 * Environment-isolated Firestore document helper:
 * routes to /environments/{dev|prod}/{path}/{...pathSegments}
 */
export function envDoc(
  db: Firestore,
  path: string,
  ...pathSegments: string[]
): DocumentReference {
  return doc(db, 'environments', environment.firestoreEnv, path, ...pathSegments);
}

/**
 * Environment-isolated Firestore collection helper:
 * routes to /environments/{dev|prod}/{path}/{...pathSegments}
 */
export function envCollection(
  db: Firestore,
  path: string,
  ...pathSegments: string[]
): CollectionReference {
  return collection(db, 'environments', environment.firestoreEnv, path, ...pathSegments);
}
