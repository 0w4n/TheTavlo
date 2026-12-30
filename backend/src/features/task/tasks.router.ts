import { TRPCError } from "@trpc/server";
import { router, protectedProcedure } from "../../trpc/trpc.js";
import { asObject, asString } from "../../trpc/validate.js";

const ACCOUNT_TYPES = ["users", "guests"] as const;
type AccountType = (typeof ACCOUNT_TYPES)[number];

function parseScope(raw: unknown) {
  const value = asObject(raw);
  const ownerAccountType = asString(value.ownerAccountType, "ownerAccountType") as AccountType;
  if (!ACCOUNT_TYPES.includes(ownerAccountType)) throw new Error('"ownerAccountType" no es válido.');
  return { ownerId: asString(value.ownerId, "ownerId"), ownerAccountType, panelId: asString(value.panelId, "panelId") };
}

function parseData(raw: unknown) {
  const value = asObject(raw);
  return { ...parseScope(value), data: asObject(value.data ?? {}) };
}

function serialize(value: unknown): unknown {
  if (value && typeof value === "object" && "path" in value && typeof value.path === "string") return value.path;
  if (value && typeof value === "object" && "toDate" in value && typeof value.toDate === "function") return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(serialize);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, nested]) => [key, serialize(nested)]));
  return value;
}

const accessCache = new Map<string, { status?: string; role?: string; expiresAt: number }>();
const ACCESS_CACHE_TTL_MS = 30_000;

async function assertAccess(ctx: any, scope: { ownerId: string; panelId: string }, write = false) {
  if (ctx.user.uid === scope.ownerId) return;

  const cacheKey = `${ctx.user.uid}:${scope.panelId}`;
  const cached = accessCache.get(cacheKey);
  let data: { status?: string; role?: string } | undefined;

  if (cached && cached.expiresAt > Date.now()) {
    data = { status: cached.status, role: cached.role };
  } else {
    const index = await ctx.db.doc(`sharedPanelIndex/${ctx.user.uid}/panels/${scope.panelId}`).get();
    data = index.exists ? (index.data() as { status?: string; role?: string } | undefined) : undefined;
    if (data && ["accepted", "active"].includes(data.status ?? "")) {
      accessCache.set(cacheKey, {
        status: data.status,
        role: data.role,
        expiresAt: Date.now() + ACCESS_CACHE_TTL_MS,
      });
    } else {
      accessCache.delete(cacheKey);
    }
  }

  if (!data || !["accepted", "active"].includes(data.status ?? "")) {
    throw new TRPCError({ code: "FORBIDDEN", message: "No tienes acceso a este panel." });
  }
  if (write && data.role !== "editor") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Solo el dueño o un editor pueden modificar tareas." });
  }
}

function collection(ctx: any, scope: { ownerAccountType: AccountType; ownerId: string; panelId: string }) {
  return ctx.db.collection(`${scope.ownerAccountType}/${scope.ownerId}/panels/${scope.panelId}/tasks`);
}

export const tasksRouter = router({
  all: protectedProcedure.input(parseScope).query(async ({ ctx, input }) => {
    await assertAccess(ctx, input);
    const snapshot = await collection(ctx, input).get();
    return snapshot.docs.map((document: any) => serialize({ id: document.id, ...document.data() }));
  }),

  byId: protectedProcedure.input((raw) => {
    const value = asObject(raw);
    return { ...parseScope(value), id: asString(value.id, "id") };
  }).query(async ({ ctx, input }) => {
    await assertAccess(ctx, input);
    const document = await collection(ctx, input).doc(input.id).get();
    return document.exists ? serialize({ id: document.id, ...document.data() }) : null;
  }),

  create: protectedProcedure.input(parseData).mutation(async ({ ctx, input }) => {
    await assertAccess(ctx, input, true);
    const now = new Date();
    const document = await collection(ctx, input).add({ ...input.data, createdAt: now, updatedAt: now });
    return serialize({ id: document.id, ...input.data, createdAt: now, updatedAt: now });
  }),

  update: protectedProcedure.input((raw) => {
    const value = asObject(raw);
    return { ...parseData(value), id: asString(value.id, "id") };
  }).mutation(async ({ ctx, input }) => {
    await assertAccess(ctx, input, true);
    const data = { ...input.data, updatedAt: new Date() };
    await collection(ctx, input).doc(input.id).update(data);
    const document = await collection(ctx, input).doc(input.id).get();
    return serialize({ id: document.id, ...document.data() });
  }),

  remove: protectedProcedure.input((raw) => {
    const value = asObject(raw);
    return { ...parseScope(value), id: asString(value.id, "id") };
  }).mutation(async ({ ctx, input }) => {
    await assertAccess(ctx, input, true);
    await collection(ctx, input).doc(input.id).delete();
  }),
});
