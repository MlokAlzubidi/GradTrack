import { getApp, getApps, initializeApp } from "firebase/app";
import { getMessaging, isSupported } from "firebase/messaging";

// Public Firebase web client configuration only.
// These values come from Firebase Console > Project settings > Your apps > Web app.
// They are not secrets. Never put Firebase Admin / service account values here.
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// Public Web Push certificate key (Cloud Messaging > Web Push certificates).
export const firebaseVapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;

const REQUIRED_KEYS = ["apiKey", "projectId", "messagingSenderId", "appId"];

export function isFirebaseConfigured() {
  return REQUIRED_KEYS.every((key) => Boolean(firebaseConfig[key]));
}

// Initialize the Firebase app once and reuse it.
export function getFirebaseApp() {
  if (!isFirebaseConfigured()) {
    throw new Error(
      "Firebase web config is missing. Fill the VITE_FIREBASE_* values in .env."
    );
  }

  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

// Returns the Messaging instance, or null when the browser cannot use FCM
// (no Service Worker / Push API support, or non-secure context).
export async function getFirebaseMessaging() {
  if (!(await isSupported())) {
    return null;
  }

  return getMessaging(getFirebaseApp());
}

// URL for registering public/firebase-messaging-sw.js.
// Service workers cannot read import.meta.env, so the public config is
// passed through the query string instead of being hardcoded in the worker.
export function getFirebaseServiceWorkerUrl() {
  const params = new URLSearchParams();

  Object.entries(firebaseConfig).forEach(([key, value]) => {
    if (value) {
      params.set(key, value);
    }
  });

  return `/firebase-messaging-sw.js?${params.toString()}`;
}
