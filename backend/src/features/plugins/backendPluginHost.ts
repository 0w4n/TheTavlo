/**
 * Backend host helpers for class/module-based plugins (PluginBackendRouterModule).
 *
 * The marketplace/runtime currently serves sandboxed widget bundles; this module
 * provides the typed mounting surface for backend plugin routers so the host can
 * register/unregister them with explicit lifecycle and cleanup.
 */

export interface TavloBackendUser {
  uid: string;
  email: string | null;
  isAnonymous: boolean;
}

export interface TavloBackendRequestContext {
  user: TavloBackendUser | null;
  db: FirebaseFirestore.Firestore;
  admin: unknown;
  appCheckToken: string | null;
}

export interface TavloLogger {
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
}

export type Disposable = void | (() => void) | { dispose(): void } | { unsubscribe(): void };

export interface TavloBackendPluginContext {
  readonly pluginId: string;
  readonly manifest: { id: string; name: string; version: string };
  readonly logger: TavloLogger;
  registerBackendResource(disposable: Disposable): () => void;
}

export interface PluginBackendRouterModule {
  pluginId: string;
  trpcRouter: unknown;
  registerHttpRoutes?: (router: unknown, ctx: TavloBackendPluginContext) => void | Promise<void>;
  onMount?(ctx: TavloBackendPluginContext): Promise<void> | void;
  onUnmount?(ctx: TavloBackendPluginContext): Promise<void> | void;
}

type Cleanup = () => void;

function toCleanup(disposable: Disposable): Cleanup | null {
  if (disposable == null) return null;
  if (typeof disposable === "function") return disposable;
  if (typeof (disposable as { dispose?: unknown }).dispose === "function") {
    return () => (disposable as { dispose(): void }).dispose();
  }
  if (typeof (disposable as { unsubscribe?: unknown }).unsubscribe === "function") {
    return () => (disposable as { unsubscribe(): void }).unsubscribe();
  }
  return null;
}

function createLogger(pluginId: string): TavloLogger {
  return {
    debug: (message, meta) => console.debug(`[plugin:${pluginId}] ${message}`, meta ?? ""),
    info: (message, meta) => console.info(`[plugin:${pluginId}] ${message}`, meta ?? ""),
    warn: (message, meta) => console.warn(`[plugin:${pluginId}] ${message}`, meta ?? ""),
    error: (message, meta) => console.error(`[plugin:${pluginId}] ${message}`, meta ?? ""),
  };
}

export interface MountedBackendPlugin {
  pluginId: string;
  unmount: () => Promise<void>;
}

/**
 * Mounts a backend plugin module with lifecycle tracking.
 * Throws on invalid modules to fail fast during registration.
 */
export async function mountBackendPlugin(module: PluginBackendRouterModule): Promise<MountedBackendPlugin> {
  if (!module || typeof module.pluginId !== "string" || !module.pluginId) {
    throw new Error("Invalid backend plugin module: pluginId is required.");
  }
  if (!module.trpcRouter) {
    throw new Error(`Invalid backend plugin module "${module.pluginId}": trpcRouter is required.`);
  }

  const cleanups: Cleanup[] = [];
  let disposed = false;
  const ctx: TavloBackendPluginContext = {
    pluginId: module.pluginId,
    manifest: { id: module.pluginId, name: module.pluginId, version: "0.0.0" },
    logger: createLogger(module.pluginId),
    registerBackendResource(disposable: Disposable) {
      const cleanup = toCleanup(disposable);
      if (!cleanup) return () => {};
      if (disposed) {
        cleanup();
        return () => {};
      }
      let active = true;
      const wrapped = () => {
        if (!active) return;
        active = false;
        cleanup();
      };
      cleanups.push(wrapped);
      return wrapped;
    },
  };

  await module.onMount?.(ctx);

  return {
    pluginId: module.pluginId,
    unmount: async () => {
      if (disposed) return;
      disposed = true;
      try {
        await module.onUnmount?.(ctx);
      } finally {
        const pending = cleanups.splice(0).reverse();
        for (const cleanup of pending) {
          try {
            await cleanup();
          } catch (error) {
            console.error(`[plugin:${module.pluginId}] backend cleanup failed`, error);
          }
        }
      }
    },
  };
}
