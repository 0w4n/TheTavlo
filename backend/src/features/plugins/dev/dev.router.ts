import { TRPCError } from "@trpc/server";
import { protectedProcedure, router } from "../../../trpc/trpc.js";
import { assertDevUser } from "../app/devUser.js";
import { parsePluginManifest, type PluginManifest } from "../domain/manifest.validator.js";
import { asBoolean, asObject, asOptional, asString, badRequest } from "../domain/validators.js";
import { PluginStore } from "../infrastructure/pluginStore.firestore.js";
import type { DevPluginRecord, DevPluginStatus } from "../domain/plugin.types.js";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function parseLoopbackUrl(raw: unknown): string {
  const value = asString(raw, "source.url", { max: 300 });
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return badRequest('"source.url" debe ser una URL válida.');
  }
  const host = url.hostname.toLowerCase();
  const isLoopback = LOOPBACK_HOSTS.has(host);
  const isAllowedProtocol = url.protocol === "http:" || (url.protocol === "https:" && isLoopback);
  if (!isLoopback || !isAllowedProtocol) {
    badRequest('"source.url" debe apuntar a localhost/127.0.0.1/[::1] (http, o https solo localhost).');
  }
  if (url.username || url.password) badRequest('"source.url" no puede incluir credenciales.');
  return url.toString();
}

function parseManifestInput(raw: unknown): PluginManifest {
  // Permite enviar el manifiesto como objeto o como string JSON (comodidad para dev UI).
  const value = typeof raw === "string" ? (() => {
    try { return JSON.parse(raw) as unknown; } catch { return badRequest('"manifest" no es JSON válido.'); }
  })() : raw;
  return parsePluginManifest(value);
}

const parseRegisterInput = (raw: unknown) => {
  const o = asObject(raw, ["manifest", "sourceUrl", "enabled"]);
  return {
    manifest: parseManifestInput(o.manifest),
    sourceUrl: parseLoopbackUrl(o.sourceUrl),
    enabled: asOptional(o.enabled, (v) => asBoolean(v, "enabled")) ?? true,
  };
};

const parsePluginIdInput = (raw: unknown) => {
  const o = asObject(raw, ["pluginId"]);
  return { pluginId: asString(o.pluginId, "pluginId", { max: 64 }) };
};

const parseSetEnabledInput = (raw: unknown) => {
  const o = asObject(raw, ["pluginId", "enabled"]);
  return {
    pluginId: asString(o.pluginId, "pluginId", { max: 64 }),
    enabled: asBoolean(o.enabled, "enabled"),
  };
};

function toPublicRecord(record: DevPluginRecord) {
  return {
    pluginId: record.pluginId,
    manifest: record.manifest,
    source: record.source,
    enabled: record.enabled,
    status: record.status,
    lastError: record.lastError ?? null,
    lastValidatedAt: record.lastValidatedAt ?? null,
    lastLoadedAt: record.lastLoadedAt ?? null,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    origin: "local-dev" as const,
  };
}

function validateRecord(manifest: PluginManifest, sourceUrl: string): { status: DevPluginStatus; lastError: string | null } {
  try {
    // Revalidación defensiva (el parser ya validó estructura).
    parsePluginManifest(manifest);
    parseLoopbackUrl(sourceUrl);
    return { status: "ready", lastError: null };
  } catch (e) {
    return { status: "invalid", lastError: e instanceof Error ? e.message : "Manifest o URL no válidos." };
  }
}

export const devPluginsRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    await assertDevUser(ctx);
    const store = new PluginStore(ctx.db);
    const items = await store.listDevPlugins(ctx.user!.uid);
    return items.map(toPublicRecord).sort((a, b) => a.pluginId.localeCompare(b.pluginId));
  }),

  register: protectedProcedure.input(parseRegisterInput).mutation(async ({ ctx, input }) => {
    await assertDevUser(ctx);
    const ownerId = ctx.user!.uid;
    const store = new PluginStore(ctx.db);

    // Colisión con plugin de marketplace instalado: evitar ambigüedad en plugin:<id>/<key>.
    const installed = await store.getInstall("users", ownerId, input.manifest.id);
    if (installed) {
      throw new TRPCError({
        code: "CONFLICT",
        message: `El plugin "${input.manifest.id}" ya está instalado desde el marketplace. Desinstálalo antes de registrarlo como plugin local.`,
      });
    }

    const validation = validateRecord(input.manifest, input.sourceUrl);
    const record = await store.upsertDevPlugin(ownerId, {
      pluginId: input.manifest.id,
      manifest: input.manifest,
      source: { kind: "local-url", url: input.sourceUrl },
      enabled: input.enabled,
      status: validation.status,
      lastError: validation.lastError,
      lastValidatedAt: new Date().toISOString(),
    });
    return toPublicRecord(record);
  }),

  remove: protectedProcedure.input(parsePluginIdInput).mutation(async ({ ctx, input }) => {
    await assertDevUser(ctx);
    await new PluginStore(ctx.db).removeDevPlugin(ctx.user!.uid, input.pluginId);
    return { pluginId: input.pluginId };
  }),

  setEnabled: protectedProcedure.input(parseSetEnabledInput).mutation(async ({ ctx, input }) => {
    await assertDevUser(ctx);
    const store = new PluginStore(ctx.db);
    const next = await store.patchDevPlugin(ctx.user!.uid, input.pluginId, { enabled: input.enabled });
    if (!next) throw new TRPCError({ code: "NOT_FOUND", message: "Plugin de desarrollo no encontrado." });
    return toPublicRecord(next);
  }),

  refreshStatus: protectedProcedure.input(parsePluginIdInput).mutation(async ({ ctx, input }) => {
    await assertDevUser(ctx);
    const store = new PluginStore(ctx.db);
    const current = await store.getDevPlugin(ctx.user!.uid, input.pluginId);
    if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "Plugin de desarrollo no encontrado." });
    const validation = validateRecord(current.manifest, current.source.url);
    const next = await store.patchDevPlugin(ctx.user!.uid, input.pluginId, {
      status: validation.status,
      lastError: validation.lastError,
      lastValidatedAt: new Date().toISOString(),
    });
    return toPublicRecord(next ?? current);
  }),
});
