"use client";

import { deleteApp, initializeApp } from "firebase/app";
import {
  connectAuthEmulator,
  initializeAuth,
  inMemoryPersistence,
} from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { authHost, browserFirebaseConfig } from "./environment";

type BrowserFirebase = ReturnType<typeof initialize>;
const browser = globalThis as typeof globalThis & {
  attendifyBrowserFirebase?: BrowserFirebase;
};

function initialize(config: ReturnType<typeof browserFirebaseConfig>) {
  const { mode, ...firebaseOptions } = config;
  const app = initializeApp(firebaseOptions, "attendify-admin-browser");
  try {
    const auth = initializeAuth(app, { persistence: inMemoryPersistence });
    const firestore = getFirestore(app);
    if (mode === "emulator") {
      connectAuthEmulator(auth, `http://${authHost}`);
      connectFirestoreEmulator(firestore, "127.0.0.1", 8080);
    }
    return { auth, firestore };
  } catch (error) {
    void deleteApp(app);
    throw error;
  }
}

export function getBrowserFirebase() {
  if (typeof window === "undefined")
    throw new Error("Firebase browser SDK requires a browser.");
  const config = browserFirebaseConfig(
    {
      NEXT_PUBLIC_ATTENDIFY_DATA_MODE:
        process.env.NEXT_PUBLIC_ATTENDIFY_DATA_MODE,
      NEXT_PUBLIC_FIREBASE_PROJECT_ID:
        process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
      NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
      NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL:
        process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL,
      NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST:
        process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST,
    },
    window.location.hostname,
  );
  return (browser.attendifyBrowserFirebase ??= initialize(config));
}
