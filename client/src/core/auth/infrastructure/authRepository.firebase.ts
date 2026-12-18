import {
  signInAnonymously as firebaseSignInAnonymously,
  signInWithPopup,
  getAdditionalUserInfo,
  GoogleAuthProvider,
  linkWithPopup,
  onAuthStateChanged as firebaseOnAuthStateChanged,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
  type Auth,
} from "firebase/auth";
import { doc, getDoc, type Firestore } from "firebase/firestore";
import type { GoogleUser, GuestUser, User } from "../domain/user.entity";
import type { AuthRepository } from "../app/authRepository.interface";

export class FirebaseAuthRepository implements AuthRepository {
  private googleProvider: GoogleAuthProvider;
  private isDevCache = new Map<string, boolean>();

  constructor(private auth: Auth, private firestore?: Firestore) {
    this.googleProvider = new GoogleAuthProvider();
    this.googleProvider.setCustomParameters({
      prompt: "select_account",
    });
  }

  private async readIsDev(uid: string): Promise<boolean> {
    if (!this.firestore) return false;
    if (this.isDevCache.has(uid)) return this.isDevCache.get(uid)!;
    try {
      const snap = await getDoc(doc(this.firestore, "users", uid));
      const value = snap.exists() ? (snap.data()?.isDev === true) : false;
      this.isDevCache.set(uid, value);
      return value;
    } catch (error) {
      console.error("[auth] no se pudo leer isDev; default false", error);
      return false;
    }
  }

  private mapFirebaseUser(firebaseUser: FirebaseUser, isDev = false): User {
    const isAnonymous = firebaseUser.isAnonymous;

    const baseUser = {
      id: firebaseUser.uid,
      email: firebaseUser.email,
      displayName: firebaseUser.displayName,
      photoURL: firebaseUser.photoURL,
      createdAt: new Date(firebaseUser.metadata.creationTime!),
      isDev,
    };

    if (isAnonymous) {
      return {
        ...baseUser,
        accountType: "guests" as const,
        guestId: firebaseUser.uid,
        isDev: false,
      } as GuestUser;
    } else {
      return {
        ...baseUser,
        accountType: "users" as const,
        email: firebaseUser.email!,
      } as GoogleUser;
    }
  }

  async signInAnonymously(): Promise<GuestUser> {
    const userCredential = await firebaseSignInAnonymously(this.auth);
    return this.mapFirebaseUser(userCredential.user, false) as GuestUser;
  }

  async signInWithGoogle(): Promise<{ user: GoogleUser; isNewUser: boolean }> {
    try {
      const userCredential = await signInWithPopup(
        this.auth,
        this.googleProvider,
      );
      const isDev = await this.readIsDev(userCredential.user.uid);
      return {
        user: this.mapFirebaseUser(userCredential.user, isDev) as GoogleUser,
        isNewUser: getAdditionalUserInfo(userCredential)?.isNewUser ?? false,
      };
    } catch (error) {
      console.error("Google sign-in error:", error);
      throw error;
    }
  }

  async linkGoogleAccount(): Promise<GoogleUser> {
    const currentUser = this.auth.currentUser;
    if (!currentUser || !currentUser.isAnonymous) {
      throw new Error("No hay sesión de invitado activa");
    }

    const userCredential = await linkWithPopup(
      currentUser,
      this.googleProvider,
    );
    const isDev = await this.readIsDev(userCredential.user.uid);
    return this.mapFirebaseUser(userCredential.user, isDev) as GoogleUser;
  }

  getCurrentUser(): User | null {
    const firebaseUser = this.auth.currentUser;
    if (!firebaseUser) return null;
    const cachedIsDev = this.isDevCache.get(firebaseUser.uid) ?? false;
    return this.mapFirebaseUser(firebaseUser, cachedIsDev);
  }

  onAuthStateChanged(callback: (user: User | null) => void): () => void {
    return firebaseOnAuthStateChanged(this.auth, (firebaseUser) => {
      if (!firebaseUser) {
        callback(null);
        return;
      }
      void this.readIsDev(firebaseUser.uid).then((isDev) => {
        // Evita pisar un estado más nuevo si la sesión cambió mientras leíamos.
        if (this.auth.currentUser?.uid !== firebaseUser.uid) return;
        callback(this.mapFirebaseUser(firebaseUser, isDev));
      });
    });
  }

  async signOut(): Promise<void> {
    await firebaseSignOut(this.auth);
  }
}
