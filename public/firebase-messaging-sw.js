/* global importScripts, firebase */

// Firebase Cloud Messaging service worker (infrastructure only).
// Served from the site root so FCM can use it for background messages.
//
// Keep FIREBASE_SDK_VERSION equal to the "firebase" version installed in package.json.
const FIREBASE_SDK_VERSION = "13.3.0";

importScripts(
  `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-app-compat.js`
);
importScripts(
  `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-messaging-compat.js`
);

// Public web config is passed in the registration URL
// (see getFirebaseServiceWorkerUrl in src/config/firebase.js).
const params = new URL(self.location.href).searchParams;

const firebaseConfig = {
  apiKey: params.get("apiKey"),
  authDomain: params.get("authDomain"),
  projectId: params.get("projectId"),
  storageBucket: params.get("storageBucket"),
  messagingSenderId: params.get("messagingSenderId"),
  appId: params.get("appId"),
};

if (firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId) {
  firebase.initializeApp(firebaseConfig);
  // Initializing Messaging lets FCM display notification payloads
  // while the app is in the background.
  firebase.messaging();
}
