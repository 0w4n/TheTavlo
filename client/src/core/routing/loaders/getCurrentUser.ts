import {
  onAuthStateChanged,
  type Auth,
  type User as FirebaseUser,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import type { GoogleUser, GuestUser, User } from "#core/auth/domain/user.entity";
import { firebaseService } from "#core/appCore/infrastructure/firebase/firebaseConfig";

const isDevCache = new Map<string, boolean>();

/**
 * Mismo mapeo que `FirebaseAuthRepository.mapFirebaseUser`, pero sin
 * depender de una instancia de esa clase (los loaders corren fuera de React,
 * no tienen acceso a los servicios armados por los providers).
 */
function mapFirebaseUser(firebaseUser: FirebaseUser, isDev: boolean): User {
  const base = {
    id: firebaseUser.uid,
    email: firebaseUser.email,
    displayName: firebaseUser.displayName,
    photoURL: firebaseUser.photoURL,
    createdAt: new Date(firebaseUser.metadata.creationTime ?? Date.now()),
    isDev,
  };

  return firebaseUser.isAnonymous
    ? ({ ...base, accountType: "guests", guestId: firebaseUser.uid, isDev: false } as GuestUser)
    : ({ ...base, accountType: "users" } as GoogleUser);
}

async function readIsDev(uid: string): Promise<boolean> {
  if (isDevCache.has(uid)) return isDevCache.get(uid)!;
  try {
    const snap = await getDoc(doc(firebaseService.firestore, "users", uid));
    const value = snap.exists() ? snap.data()?.isDev === true : false;
    isDevCache.set(uid, value);
    return value;
  } catch {
    // Do not cache failures; next loader call can retry.
    return false;
  }
}

/**
 * Espera a que Firebase Auth resuelva el estado inicial (o el siguiente
 * cambio) y devuelve el usuario de dominio, o `null` si no hay sesión.
 */
export function getCurrentUser(auth: Auth): Promise<User | null> {
  return new Promise((resolve, reject) => {
    const unsubscribe = onAuthStateChanged(
      auth,
      (firebaseUser) => {
        unsubscribe();
        if (!firebaseUser) {
          resolve(null);
          return;
        }
        void readIsDev(firebaseUser.uid).then((isDev) => resolve(mapFirebaseUser(firebaseUser, isDev)));
      },
      reject,
    );
  });
}
