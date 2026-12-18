import type { Firestore } from "firebase-admin/firestore";
import type {
  AccountType, DevPluginRecord, DevPluginStatus, InstalledPlugin, PluginCatalogEntry, PluginRelease,
} from "../domain/plugin.types.js";

const releaseKey = (id: string, version: string) => `${id}__${version}`;
const now = () => new Date().toISOString();

/** Omite claves con valor `undefined` para evitar errores de Firestore (los docs no aceptan undefined). */
function omitUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => omitUndefinedDeep(v)) as T;
  if (value && typeof value === "object") {
    const proto = Object.getPrototypeOf(value);
    if (proto === Object.prototype || proto === null) {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (v !== undefined) out[k] = omitUndefinedDeep(v);
      }
      return out as T;
    }
  }
  return value;
}

export class PluginStore {
  constructor(private readonly db: Firestore) {}

  private catalog() { return this.db.collection("pluginCatalog"); }
  private releases() { return this.db.collection("pluginReleases"); }
  private installs(type: AccountType, ownerId: string) {
    return this.db.collection(`${type}/${ownerId}/installedPlugins`);
  }
  private devPlugins(ownerId: string) {
    return this.db.collection(`users/${ownerId}/devPlugins`);
  }

  // ── catálogo ────────────────────────────────────────────────────────────
  async upsertCatalog(e: Pick<PluginCatalogEntry, "id" | "repo" | "tier">) {
    await this.catalog().doc(e.id).set({ ...e, listed: true, updatedAt: now() }, { merge: true });
  }
  async unlistExcept(ids: Set<string>) {
    const all = await this.catalog().get();
    await Promise.all(all.docs.filter((d) => !ids.has(d.id)).map((d) => d.ref.update({ listed: false })));
  }
  async getCatalog(id: string) {
    const s = await this.catalog().doc(id).get();
    return s.exists ? (s.data() as PluginCatalogEntry) : null;
  }

  async listListed() {
    const s = await this.catalog().where("listed", "==", true).get();
    return s.docs.map((d) => d.data() as PluginCatalogEntry).filter((c) => c.latestVersion);
  }

  async listAll() {
    const s = await this.catalog().get();
    return s.docs.map((d) => d.data() as PluginCatalogEntry);
  }

  async listWithLatest() {
    const s = await this.catalog().where("latestVersion", "!=", null).get();
    return s.docs.map((d) => d.data() as PluginCatalogEntry).filter((c) => c.latestVersion);
  }

  async setLatest(id: string, version: string) {
    await this.catalog().doc(id).update({ latestVersion: version, updatedAt: now() });
  }

  // ── releases ────────────────────────────────────────────────────────────
  async getRelease(id: string, version: string) {
    const s = await this.releases().doc(releaseKey(id, version)).get();
    return s.exists ? (s.data() as PluginRelease) : null;
  }
  /** `create()` falla si ya existe → una versión publicada no se puede reescribir. */
  async createRelease(r: Omit<PluginRelease, "createdAt" | "updatedAt">) {
    const t = now();
    await this.releases().doc(releaseKey(r.pluginId, r.version)).create({ ...r, createdAt: t, updatedAt: t });
  }
  async patchRelease(id: string, version: string, patch: Partial<PluginRelease>) {
    await this.releases().doc(releaseKey(id, version)).update({ ...patch, updatedAt: now() });
  }
  async listReleases(id: string) {
    const s = await this.releases().where("pluginId", "==", id).get();
    return s.docs.map((d) => d.data() as PluginRelease);
  }
  /** Alineado con la entrada; `null` si no existe. */
  async getReleases(pairs: Array<{ id: string; version: string }>): Promise<Array<PluginRelease | null>> {
    if (pairs.length === 0) return [];
    const refs = pairs.map((p) => this.releases().doc(releaseKey(p.id, p.version)));
    const snaps = await this.db.getAll(...refs);
    return snaps.map((s) => (s.exists ? (s.data() as PluginRelease) : null));
  }

  // ── instalaciones ───────────────────────────────────────────────────────
  async setInstall(type: AccountType, ownerId: string, i: Omit<InstalledPlugin, "installedAt">) {
    await this.installs(type, ownerId).doc(i.pluginId).set({ ...i, installedAt: now() });
  }
  async removeInstall(type: AccountType, ownerId: string, pluginId: string) {
    await this.installs(type, ownerId).doc(pluginId).delete();
  }
  async getInstall(type: AccountType, ownerId: string, pluginId: string) {
    const s = await this.installs(type, ownerId).doc(pluginId).get();
    return s.exists ? (s.data() as InstalledPlugin) : null;
  }
  async listInstalled(type: AccountType, ownerId: string) {
    const s = await this.installs(type, ownerId).get();
    return s.docs.map((d) => d.data() as InstalledPlugin);
  }

  // ── dev plugins (privados, solo owner isDev) ────────────────────────────
  async listDevPlugins(ownerId: string) {
    const s = await this.devPlugins(ownerId).get();
    return s.docs.map((d) => d.data() as DevPluginRecord);
  }
  async getDevPlugin(ownerId: string, pluginId: string) {
    const s = await this.devPlugins(ownerId).doc(pluginId).get();
    return s.exists ? (s.data() as DevPluginRecord) : null;
  }
  async upsertDevPlugin(ownerId: string, record: Omit<DevPluginRecord, "createdAt" | "updatedAt" | "origin"> & { createdAt?: string }) {
    const ref = this.devPlugins(ownerId).doc(record.pluginId);
    const existing = await ref.get();
    const t = now();
    const next: DevPluginRecord = omitUndefinedDeep({
      ...record,
      lastError: record.lastError ?? null,
      createdAt: existing.exists ? ((existing.data() as DevPluginRecord).createdAt ?? record.createdAt ?? t) : (record.createdAt ?? t),
      updatedAt: t,
      origin: "local-dev",
    }) as DevPluginRecord;
    await ref.set(next);
    return next;
  }
  async patchDevPlugin(ownerId: string, pluginId: string, patch: Partial<Pick<DevPluginRecord, "enabled" | "status" | "lastError" | "lastValidatedAt" | "lastLoadedAt" | "manifest" | "source">>) {
    const ref = this.devPlugins(ownerId).doc(pluginId);
    const snap = await ref.get();
    if (!snap.exists) return null;
    const normalizedPatch: Record<string, unknown> = { ...(patch as Record<string, unknown>) };
    if ("lastError" in normalizedPatch && normalizedPatch.lastError === undefined) normalizedPatch.lastError = null;
    const next = omitUndefinedDeep({ ...(snap.data() as DevPluginRecord), ...normalizedPatch, updatedAt: now(), origin: "local-dev" as const }) as DevPluginRecord;
    if (next.lastError === undefined) next.lastError = null;
    await ref.set(next);
    return next;
  }
  async removeDevPlugin(ownerId: string, pluginId: string) {
    await this.devPlugins(ownerId).doc(pluginId).delete();
  }
}
