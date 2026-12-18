export type AccountType = "guests" | "users";

export interface User {
  id: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  accountType: AccountType;
  createdAt: Date;
  migratedFrom?: string; // guestId del que migró
  /** Privilegio de desarrollador (users/{uid}.isDev). Por defecto false. */
  isDev: boolean;
}

export interface GuestUser extends User {
  accountType: "guests";
  guestId: string;
}

export interface GoogleUser extends User {
  accountType: "users";
  email: string;
}
