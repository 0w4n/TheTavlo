import type {
  Disposable,
  JsonObject,
  PanelNavigationApi,
  PanelRef,
  PluginManifest,
  PluginWidgetDefinition,
  TavloLogger,
  TavloModulesApi,
  TavloPluginContext,
  TavloPluginRoute,
  TavloWidgetRegistry,
} from "../../../types/tavlo";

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

function joinPath(base: string, path: string): string {
  const b = base.replace(/\/+$/, "");
  const p = path.startsWith("/") ? path : `/${path}`;
  if (p === "/") return b || "/";
  return `${b}${p}`;
}

class PluginLifecycle {
  private readonly cleanups: Cleanup[] = [];
  private disposed = false;

  register(disposable: Disposable): () => void {
    const cleanup = toCleanup(disposable);
    if (!cleanup) return () => {};
    if (this.disposed) {
      cleanup();
      return () => {};
    }
    let active = true;
    const wrapped = () => {
      if (!active) return;
      active = false;
      cleanup();
    };
    this.cleanups.push(wrapped);
    return wrapped;
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    const pending = this.cleanups.splice(0).reverse();
    for (const cleanup of pending) {
      try {
        await cleanup();
      } catch (error) {
        console.error("[plugins] cleanup failed", error);
      }
    }
  }
}

class ModulesApi implements TavloModulesApi {
  private readonly services = new Map<string, unknown>();
  private readonly pending = new Map<string, Promise<unknown>>();

  constructor(
    private readonly ctx: TavloPluginContext,
    private readonly lifecycle: PluginLifecycle,
  ) {}

  async defineService<T>(name: string, factory: (ctx: TavloPluginContext) => T | Promise<T>): Promise<T> {
    return this.define(name, factory);
  }

  async defineRepository<T>(name: string, factory: (ctx: TavloPluginContext) => T | Promise<T>): Promise<T> {
    return this.define(name, factory);
  }

  get<T = unknown>(name: string): T | undefined {
    return this.services.get(name) as T | undefined;
  }

  private async define<T>(name: string, factory: (ctx: TavloPluginContext) => T | Promise<T>): Promise<T> {
    if (this.services.has(name)) return this.services.get(name) as T;
    const inflight = this.pending.get(name);
    if (inflight) return inflight as Promise<T>;

    const promise = Promise.resolve(factory(this.ctx)).then((instance) => {
      this.services.set(name, instance);
      this.pending.delete(name);
      // If the instance exposes an unmount/dispose hook, wire it automatically.
      const maybe = instance as { onUnmount?: () => void; dispose?: () => void } | null;
      if (maybe && typeof maybe.onUnmount === "function") {
        this.lifecycle.register(() => maybe.onUnmount?.());
      } else if (maybe && typeof maybe.dispose === "function") {
        this.lifecycle.register(() => maybe.dispose?.());
      }
      return instance;
    });

    this.pending.set(name, promise);
    return promise;
  }

  clear(): void {
    this.services.clear();
    this.pending.clear();
  }
}

class WidgetRegistryAdapter implements TavloWidgetRegistry {
  private readonly ids = new Set<string>();

  constructor(
    private readonly onRegister: (def: PluginWidgetDefinition) => void,
    private readonly onUnregister: (id: string) => void,
  ) {}

  registerWidget(definition: PluginWidgetDefinition): void {
    if (!definition.id || !definition.title || typeof definition.component !== "function") {
      throw new Error("Invalid widget definition: id, title and component are required.");
    }
    this.ids.add(definition.id);
    this.onRegister(definition);
  }

  unregisterWidget(widgetId: string): void {
    this.ids.delete(widgetId);
    this.onUnregister(widgetId);
  }

  dispose(): void {
    for (const id of [...this.ids]) this.onUnregister(id);
    this.ids.clear();
  }

  listIds(): string[] {
    return [...this.ids];
  }
}

export interface CreatePluginContextOptions {
  pluginId: string;
  manifest: PluginManifest;
  panel: PanelRef;
  /** Base href for this plugin inside the current panel (e.g. "/home/abc/plugins/acme.tasks"). */
  baseHref: string;
  navigate: (href: string, opts?: { replace?: boolean }) => void;
  onRegisterRoutes: (routes: TavloPluginRoute[]) => void;
  onRegisterWidget: (def: PluginWidgetDefinition) => void;
  onUnregisterWidget: (id: string) => void;
  trpcCall: <TInput, TOutput>(kind: "query" | "mutate", path: string, input?: TInput) => Promise<TOutput>;
  logger?: TavloLogger;
}

export interface PluginContextHandle {
  context: TavloPluginContext;
  dispose: () => Promise<void>;
  getRegisteredRoutes: () => TavloPluginRoute[];
}

const defaultLogger = (pluginId: string): TavloLogger => ({
  debug: (message, meta) => console.debug(`[plugin:${pluginId}] ${message}`, meta ?? ""),
  info: (message, meta) => console.info(`[plugin:${pluginId}] ${message}`, meta ?? ""),
  warn: (message, meta) => console.warn(`[plugin:${pluginId}] ${message}`, meta ?? ""),
  error: (message, meta) => console.error(`[plugin:${pluginId}] ${message}`, meta ?? ""),
});

/**
 * Creates a TavloPluginContext bound to a single panel mount.
 * The host owns the returned handle and MUST call `dispose()` on unmount.
 */
export function createPluginContext(options: CreatePluginContextOptions): PluginContextHandle {
  const lifecycle = new PluginLifecycle();
  let routes: TavloPluginRoute[] = [];

  const navigation: PanelNavigationApi = {
    panel: options.panel,
    resolveHref(path: string): string {
      return joinPath(options.baseHref, path || "/");
    },
    navigate(path: string): void {
      options.navigate(joinPath(options.baseHref, path || "/"));
    },
    replace(path: string): void {
      options.navigate(joinPath(options.baseHref, path || "/"), { replace: true });
    },
  };

  const widgets = new WidgetRegistryAdapter(options.onRegisterWidget, options.onUnregisterWidget);
  const logger = options.logger ?? defaultLogger(options.pluginId);

  // Build context in two steps so modules can capture it.
  const context = {} as TavloPluginContext;
  const modules = new ModulesApi(context, lifecycle);

  Object.assign(context, {
    pluginId: options.pluginId,
    manifest: options.manifest,
    panel: options.panel,
    navigation,
    widgets,
    modules,
    logger,
    register(disposable: Disposable) {
      return lifecycle.register(disposable);
    },
    on(
      target: EventTarget,
      type: string,
      listener: EventListenerOrEventListenerObject,
      opts?: boolean | AddEventListenerOptions,
    ) {
      target.addEventListener(type, listener, opts);
      return lifecycle.register(() => target.removeEventListener(type, listener, opts));
    },
    setTimeout(handler: () => void, ms: number) {
      const id = window.setTimeout(handler, ms);
      lifecycle.register(() => window.clearTimeout(id));
      return id;
    },
    setInterval(handler: () => void, ms: number) {
      const id = window.setInterval(handler, ms);
      lifecycle.register(() => window.clearInterval(id));
      return id;
    },
    registerRoutes(nextRoutes: TavloPluginRoute[]) {
      routes = [...nextRoutes];
      options.onRegisterRoutes(routes);
    },
    trpc: {
      query<TInput = unknown, TOutput = unknown>(path: string, input?: TInput) {
        return options.trpcCall<TInput, TOutput>("query", path, input);
      },
      mutate<TInput = unknown, TOutput = unknown>(path: string, input?: TInput) {
        return options.trpcCall<TInput, TOutput>("mutate", path, input);
      },
    },
  } satisfies TavloPluginContext);

  return {
    context,
    getRegisteredRoutes: () => [...routes],
    dispose: async () => {
      widgets.dispose();
      await lifecycle.dispose();
      modules.clear();
      routes = [];
    },
  };
}
