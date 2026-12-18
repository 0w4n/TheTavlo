import { TRPCError } from "@trpc/server";
import type { Context } from "../../../trpc/context.js";

export interface UserProfile {
  isDev: boolean;
}

/**
 * Narrow profile read. Source of truth: Firestore `users/{uid}`.
 * Missing doc/field or non-boolean => false (fail closed).
 */
export async function getUserProfile(
  db: Context["db"],
  uid: string,
): Promise<UserProfile> {
  const snap = await db.doc(`users/${uid}`).get();
  const isDev = snap.exists ? snap.data()?.isDev : undefined;
  return { isDev: isDev === true };
}

export async function assertDevUser(ctx: Context): Promise<UserProfile> {
  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Necesitas iniciar sesión." });
  }
  const isDev = ctx.user.isDev === true || (await getUserProfile(ctx.db, ctx.user.uid)).isDev;
  if (!isDev) {
    throw new TRPCError({ code: "FORBIDDEN", message: "No tienes permisos de desarrollador." });
  }
  return { isDev: true };
}

