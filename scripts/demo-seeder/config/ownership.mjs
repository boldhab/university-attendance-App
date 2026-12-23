export const DEMO_OWNER_TAG = "attendify-demo-seeder";

export function isOwnedFirestoreDoc(snap) {
  return Boolean(snap?.exists && snap.get("seededBy") === DEMO_OWNER_TAG);
}

export function isOwnedAuthUser(userRecord) {
  return Boolean(userRecord?.customClaims?.seededBy === DEMO_OWNER_TAG);
}

export async function safeSetOwnedDoc(db, path, data) {
  const ref = db.doc(path);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists && snap.get("seededBy") !== DEMO_OWNER_TAG) {
      throw new Error(`Refusing to modify unowned Firestore document: ${path}`);
    }
    tx.set(ref, { ...data, seededBy: DEMO_OWNER_TAG }, { merge: true });
  });
}
