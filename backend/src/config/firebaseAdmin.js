import {
    applicationDefault,
    getApp,
    getApps,
    initializeApp
} from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";

// Firebase Admin infrastructure only.
// Initialization is lazy: importing this module never reads credentials
// or contacts Google, so existing tests run without Firebase configured.

export const isFirebaseAdminConfigured = () =>
    Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS);

export const getFirebaseAdminApp = () => {
    // Reuse the existing app so Firebase Admin is initialized only once.
    if (getApps().length > 0) {
        return getApp();
    }

    if (!isFirebaseAdminConfigured()) {
        const error = new Error(
            "Firebase Admin is not configured. Set GOOGLE_APPLICATION_CREDENTIALS in backend/.env."
        );
        error.code = "firebase-admin/not-configured";
        throw error;
    }

    const options = {
        // Application Default Credentials: reads the service account file
        // referenced by GOOGLE_APPLICATION_CREDENTIALS.
        credential: applicationDefault()
    };

    if (process.env.FIREBASE_PROJECT_ID) {
        options.projectId = process.env.FIREBASE_PROJECT_ID;
    }

    return initializeApp(options);
};

export const getFirebaseMessaging = () => getMessaging(getFirebaseAdminApp());
