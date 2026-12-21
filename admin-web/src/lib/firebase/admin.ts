import "server-only";

import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getApps, initializeApp } from "firebase-admin/app";
import { serverFirebaseProject } from "./environment";

export function getAdminFirebaseApp() {
  const projectId = serverFirebaseProject(process.env);
  const existing = getApps().find(
    (app) => app.name === "attendify-admin-server",
  );
  if (existing && existing.options.projectId !== projectId) {
    throw new Error(
      "The Firebase Admin instance targets an unexpected project.",
    );
  }
  return existing ?? initializeApp({ projectId }, "attendify-admin-server");
}

export function getAdminAuth() {
  return getAuth(getAdminFirebaseApp());
}

export function getAdminFirestore() {
  return getFirestore(getAdminFirebaseApp());
}

export { FieldValue, Timestamp } from "firebase-admin/firestore";
export type { Query, Firestore, Transaction } from "firebase-admin/firestore";
