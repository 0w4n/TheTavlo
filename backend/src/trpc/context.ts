import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { Firestore } from "firebase-admin/firestore";
import { adminAuth, adminDb, firebaseApp } from "../firebase/config.js";

export interface AuthedUser {
  uid: string;
  email: string | null;
  /** true si es una sesión anónima de Firebase Auth (invitado sin cuenta). */
  isAnonymous: boolean;
  /** Flag de privilegio de desarrollador (users/{uid}.isDev). Por defecto false. */
  isDev: boolean;
}

export interface Context {
  user: AuthedUser | null;
  db: Firestore;
  appCheckToken: string | null;
}

const IS_DEV_CACHE_TTL_MS = 5 * 60 * 1000;
const isDevCache = new Map<string, { value: boolean; expiresAt: number }>();

async function readIsDev(db: Firestore, uid: string): Promise<boolean> {
  const cached = isDevCache.get(uid);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  return db
    .doc(`users/${uid}`)
    .get()
    .then((snap) => {
      const value = snap.exists ? snap.data()?.isDev === true : false;
      isDevCache.set(uid, { value, expiresAt: Date.now() + IS_DEV_CACHE_TTL_MS });
      return value;
    })
    .catch((error) => {
      console.error("[auth] no se pudo leer el perfil de usuario; isDev=false", { uid, error });
      return false;
    });
}

/**
 * El cliente manda `Authorization: Bearer <idToken>` (el ID token que ya
 * obtiene del SDK de Firebase Auth con `getIdToken()`). Si falta o es
 * inválido, `user` queda en `null` — algunos procedures (resolveAccess)
 * deben poder llamarse sin sesión, así que NO lanzamos aquí; cada
 * procedure decide si exige `ctx.user` (ver `protectedProcedure`).
 */
export async function createContext({ req }: CreateExpressContextOptions): Promise<Context> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) return { user: null, db: adminDb, appCheckToken: null };

  const idToken = authHeader.slice("Bearer ".length).trim();
  if (!idToken) return { user: null, db: adminDb, appCheckToken: null };
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const isDev = await readIsDev(adminDb, decoded.uid);
    return {
      user: {
        uid: decoded.uid,
        email: decoded.email ?? null,
        isAnonymous: decoded.firebase.sign_in_provider === "anonymous",
        isDev,
      },
      db: adminDb,
      appCheckToken: req.headers["x-firebase-appcheck"] as string | null,
    };
  } catch (error) {
    const verificationError = error as { code?: string; message?: string };
    console.error("EXACT FIREBASE TOKEN VERIFICATION ERROR:", error, " as: ", verificationError);
    // Preserve authz: invalid token => unauthenticated context; protectedProcedure rejects.
    return { user: null, db: adminDb, appCheckToken: req.headers["x-firebase-appcheck"] as string | null };
  }
}
