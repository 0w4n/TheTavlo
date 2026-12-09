/**
 * tavlo.d.ts — Canonical host↔plugin contract for TheTavlo.
 *
 * This file is the single source of truth for the types that plugin authors
 * program against and that the host implements. Keep it stable and additive:
 * new capabilities should be introduced as new optional fields/methods or new
 * permission strings, never by breaking existing signatures.
 *
 * TheTavlo plugins are sandboxed widget bundles (iframe + MessagePort RPC) at
 * runtime. The authoring surface below describes the plugin module contract
 * (`main.ts` default export + backend `router.ts` default export) that the
 * host loads and wires into that sandbox/runtime.
 */

import type { ComponentType } from 'react';
import { Firestore } from 'firebase-admin/firestore';

// ---------------------------------------------------------------------------
// Shared primitives
// ---------------------------------------------------------------------------

/** Stable plugin identifier. Recommended: reverse-domain, e.g. "acme.tasks". */
export type PluginId = string;

/** Semver string "MAJOR.MINOR.PATCH". */
export type Semver = string;

/** Panel id (Firestore document id). */
export type PanelId = string;

/** Widget instance id (unique per mounted instance). */
export type WidgetInstanceId = string;

/** Plain JSON-safe object used for config/state payloads. */
export type JsonObject = Record<string, unknown>;

// ---------------------------------------------------------------------------
// Permissions / manifest (matches thetavlo.plugin.json)
// ---------------------------------------------------------------------------

/**
 * Capabilities a plugin may request. Adding a capability means:
 *  - add it here,
 *  - add a host-side handler (client runtime/capabilities or backend gate),
 *  - gate it on the granted-permissions set.
 */
export type PluginPermission =
  | 'instance.storage'
  | 'notifications.toast'
  | 'db.read'
  | 'db.write';

export type WidgetCategory = 'tasks' | 'events' | 'exams' | 'productivity' | 'other';

export interface WidgetLayoutItem {
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
  maxW?: number;
  maxH?: number;
}

/** Responsive layout keyed by breakpoint (lg/md/sm/xs/xxs). */
export type WidgetResponsiveLayout = Record<string, WidgetLayoutItem>;

export interface WidgetManifest {
  /** Stable key within the plugin (used in the widget type `plugin:<id>/<key>`). */
  key: string;
  name: string;
  description: string;
  /** Icon identifier (Tabler icon name, e.g. "IconChecklist"). */
  icon: string;
  category: WidgetCategory;
  defaultConfig: JsonObject;
  defaultLayout: WidgetResponsiveLayout;
  /** Whether the dashboard grid may resize this widget. */
  resizable: boolean;
  /** true => at most one instance per panel. */
  singleton: boolean;
}

/** Author metadata declared in the manifest. */
export interface PluginAuthor {
  name: string;
  url?: string;
}

/**
 * Contract of `thetavlo.plugin.json` at the plugin repository root.
 * `manifestVersion` and `hostApi` are versioned independently so the host can
 * reject bundles it cannot safely execute.
 */
export interface PluginManifest {
  manifestVersion: 1;
  hostApi: 1;
  id: PluginId;
  name: string;
  version: Semver;
  description: string;
  author: PluginAuthor;
  license: string;
  permissions: PluginPermission[];
  /** At least one widget. */
  widgets: WidgetManifest[];
}

// ---------------------------------------------------------------------------
// Sandbox runtime protocol (iframe <-> host MessagePort)
// ---------------------------------------------------------------------------

/** Current wire protocol version for the sandbox host bridge. */
export declare const PROTOCOL_VERSION: 1;

/** RPC method name exposed by the host to a sandboxed plugin instance. */
export type HostMethod =
  | 'storage.get'
  | 'storage.patch'
  | 'toast.show'
  | 'db.get'
  | 'db.list'
  | 'db.collections'
  | 'db.create'
  | 'db.set'
  | 'db.update'
  | 'db.delete'
  | 'db.deleteCollection';

/** Permission required for each host RPC method. */
export type HostMethodPermissionMap = {
  readonly [M in HostMethod]: PluginPermission;
};

export type RpcErrorCode =
  | 'bad_request'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'precondition_failed'
  | 'too_many_requests'
  | 'payload_too_large'
  | 'permission_denied'
  | 'read_only'
  | 'rate_limited'
  | 'unknown_method'
  | 'internal_error';

export interface RpcRequest {
  id: number;
  method: string;
  params?: unknown;
}

export type RpcResponse =
  | { id: number; ok: true; result: unknown }
  | { id: number; ok: false; error: RpcErrorCode | string };

/** Host -> plugin event delivered over the instance MessagePort. */
export type HostEvent = { event: 'config'; payload: JsonObject };

/**
 * First message sent by the host to the sandboxed iframe (via window.postMessage)
 * together with the transferred MessagePort used for subsequent RPC.
 */
export interface PluginInitMessage {
  type: 'tavlo:init';
  protocol: 1;
  instanceId: WidgetInstanceId;
  widgetKey: string;
  config: JsonObject;
  /** True when the current viewer must not perform writes. */
  readOnly: boolean;
  /** Effective (granted ∩ manifest) permissions for this instance. */
  permissions: PluginPermission[];
}

// ---------------------------------------------------------------------------
// Panel / navigation (client authoring surface)
// ---------------------------------------------------------------------------

/** Minimal panel identity exposed to plugins. */
export interface PanelRef {
  id: PanelId;
  name: string;
  ownerId: string;
  color?: number;
  /** Parent panel id; null/undefined for a root panel. */
  parentId?: string | null;
}

/**
 * Navigation API scoped to the host panel. Plugins MUST resolve paths through
 * this API instead of hardcoding absolute app URLs.
 */
export interface PanelNavigationApi {
  /** Current panel the plugin is mounted in. */
  readonly panel: PanelRef;
  /** Resolve a plugin-relative path (e.g. "/settings") to a host href. */
  resolveHref(path: string): string;
  /** Navigate to a plugin-relative path within the current panel. */
  navigate(path: string): void;
  /** Replace current location with a plugin-relative path. */
  replace(path: string): void;
}

// ---------------------------------------------------------------------------
// Client routes / widgets / modules (authoring surface)
// ---------------------------------------------------------------------------

export interface TavloPluginRoute {
  /** Path relative to the plugin mount point. "/" is the index route. */
  path: string;
  component: ComponentType<Record<string, never>> | ComponentType<unknown>;
  index?: boolean;
  /** Optional nested routes. */
  children?: TavloPluginRoute[];
}

/** Props received by a plugin widget component rendered by the host. */
export interface PluginWidgetProps {
  widgetId: WidgetInstanceId;
  panelId: PanelId;
  config: JsonObject;
  /** Host-controlled flag; widgets should avoid writes when true. */
  readOnly: boolean;
}

export interface PluginWidgetDefinition {
  /** Stable within the plugin; becomes the manifest/widget key. */
  id: string;
  title: string;
  description: string;
  /** Icon identifier (Tabler icon name). */
  icon?: string;
  category?: WidgetCategory;
  /** Search terms used by the addWidget picker. */
  keywords?: string[];
  defaultConfig?: JsonObject;
  defaultLayout?: WidgetResponsiveLayout;
  resizable?: boolean;
  singleton?: boolean;
  component: ComponentType<PluginWidgetProps>;
}

export interface TavloWidgetRegistry {
  registerWidget(definition: PluginWidgetDefinition): void;
  unregisterWidget(widgetId: string): void;
}

/** A disposable resource registered against the plugin lifecycle. */
export type Disposable = void | (() => void) | { dispose(): void } | { unsubscribe(): void };

/** Factory invoked by the host to create a service/repository instance. */
export type ModuleFactory<T> = (ctx: TavloPluginContext) => T | Promise<T>;

export interface TavloModulesApi {
  /**
   * Define a named service. The host creates it once and disposes it on unmount.
   * The factory should attach any listeners to `ctx` so cleanup is automatic.
   */
  defineService<T>(name: string, factory: ModuleFactory<T>): Promise<T>;
  /** Define a named repository (same lifecycle semantics as a service). */
  defineRepository<T>(name: string, factory: ModuleFactory<T>): Promise<T>;
  /** Retrieve a previously defined service/repository by name. */
  get<T = unknown>(name: string): T | undefined;
}

// ---------------------------------------------------------------------------
// Client plugin context & plugin entry
// ---------------------------------------------------------------------------

/** Logger surfaced to plugins; the host may prefix/route these. */
export interface TavloLogger {
  debug(message: string, meta?: JsonObject): void;
  info(message: string, meta?: JsonObject): void;
  warn(message: string, meta?: JsonObject): void;
  error(message: string, meta?: JsonObject): void;
}

/**
 * Per-mount context handed to a plugin. Every subscription/listener/timer a
 * plugin creates MUST be registered here so the host can tear it down cleanly.
 */
export interface TavloPluginContext {
  readonly pluginId: PluginId;
  readonly manifest: PluginManifest;
  readonly panel: PanelRef;
  readonly navigation: PanelNavigationApi;
  readonly widgets: TavloWidgetRegistry;
  readonly modules: TavloModulesApi;
  readonly logger: TavloLogger;

  /** Register a cleanup callback to run on unmount. Returns an unregister fn. */
  register(disposable: Disposable): () => void;

  /** Convenience: register an EventTarget listener and auto-remove on unmount. */
  on<K extends string>(
    target: EventTarget,
    type: K,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): () => void;

  /** Convenience: setTimeout that is auto-cleared on unmount. */
  setTimeout(handler: () => void, ms: number): number;

  /** Convenience: setInterval that is auto-cleared on unmount. */
  setInterval(handler: () => void, ms: number): number;

  /**
   * Register panel-relative routes for this plugin. Routes are resolved under
   * the host panel (never as absolute global URLs).
   */
  registerRoutes(routes: TavloPluginRoute[]): void;

  /**
   * Call a backend tRPC procedure exposed by this plugin's backend router.
   * `path` is procedure name within the plugin router (e.g. "getPanelTasks").
   */
  trpc: {
    query<TInput = unknown, TOutput = unknown>(path: string, input?: TInput): Promise<TOutput>;
    mutate<TInput = unknown, TOutput = unknown>(path: string, input?: TInput): Promise<TOutput>;
  };
}

/**
 * Client entry point contract. `main.ts` must `export default` a class that
 * implements this interface (constructable with a TavloPluginContext).
 */
export interface TavloPlugin {
  /** Called once when the plugin is mounted for a panel. */
  onMount(): Promise<void> | void;
  /** Called when the plugin is unmounted. Must leave no dangling side effects. */
  onUnmount(): Promise<void> | void;
}

export interface TavloPluginConstructor {
  new (context: TavloPluginContext): TavloPlugin;
}

// ---------------------------------------------------------------------------
// Backend (tRPC / Express) authoring surface
// ---------------------------------------------------------------------------

/** Identity of the authenticated caller as seen by the backend host. */
export interface TavloBackendUser {
  uid: string;
  email: string | null;
  isAnonymous: boolean;
}

/**
 * Request context passed to plugin backend procedure resolvers. Mirrors the
 * host tRPC context; plugins must treat it as read-only.
 */
export interface TavloBackendRequestContext {
  user: TavloBackendUser | null;
  /** Firebase Admin Firestore handle (host-owned). */
  db: Firestore;
  /** Firebase Admin app handle for privileged operations (e.g. auth). */
  admin: typeof import('firebase-admin');
  /** Raw App Check token when present. */
  appCheckToken: string | null;
}

/**
 * Context provided to backend plugin lifecycle hooks.
 */
export interface TavloBackendPluginContext {
  readonly pluginId: PluginId;
  readonly manifest: PluginManifest;
  readonly logger: TavloLogger;
  /**
   * Register a backend resource (timer, queue consumer, etc.) so the host can
   * dispose it on hot-swap/unmount.
   */
  registerBackendResource(disposable: Disposable): () => void;
}

/**
 * Minimal structural shape of a tRPC router. The host owns the concrete tRPC
 * instance; plugins build their router with the host-provided helpers and
 * export it here. Typed as `unknown`-compatible to avoid coupling this .d.ts
 * to a specific @trpc/server version.
 */
export type AnyTRPCRouter = { _def: unknown } | Record<string, unknown>;

/**
 * Backend entry point (`backend/router.ts` default export).
 * The host mounts `trpcRouter` under `plugins.runtime.<pluginId>.*` (or an
 * equivalent namespaced route) and enforces auth/authorization.
 */
export interface PluginBackendRouterModule {
  pluginId: PluginId;
  /** tRPC sub-router containing the plugin procedures. */
  trpcRouter: AnyTRPCRouter;
  /** Optional Express mount hook (register routes on a scoped router). */
  registerHttpRoutes?: (app: import('express').Router, ctx: TavloBackendPluginContext) => void | Promise<void>;
  onMount?(ctx: TavloBackendPluginContext): Promise<void> | void;
  onUnmount?(ctx: TavloBackendPluginContext): Promise<void> | void;
}

// ---------------------------------------------------------------------------
// Host-side resolution (runtime / marketplace)
// ---------------------------------------------------------------------------

export type PluginTier = 'verified' | 'community';
export type ReleaseStatus = 'pending' | 'approved' | 'rejected' | 'revoked';
export type AccountType = 'users' | 'guests';

export interface PluginCatalogEntry {
  id: PluginId;
  repo: string;
  tier: PluginTier;
  listed: boolean;
  latestVersion: Semver | null;
  updatedAt: string;
}

export interface PluginRelease {
  pluginId: PluginId;
  version: Semver;
  commitSha: string;
  status: ReleaseStatus;
  manifest: PluginManifest | null;
  reason?: string;
  bundleUrls?: string[];
  /** sha256-<base64> integrity of the bundle bytes. */
  integrity?: string;
  sizeBytes?: number;
  createdAt: string;
  updatedAt: string;
}

export interface InstalledPlugin {
  pluginId: PluginId;
  /** Pinned version. */
  version: Semver;
  grantedPermissions: PluginPermission[];
  installedAt: string;
}

/** Resolved plugin as consumed by the client runtime. */
export interface ResolvedPlugin {
  pluginId: PluginId;
  version: Semver;
  manifest: PluginManifest;
  bundleUrls: string[];
  integrity: string;
  /** Effective permissions: manifest.permissions ∩ grantedPermissions. */
  permissions: PluginPermission[];
}

export interface PanelScope {
  ownerId: string;
  ownerAccountType: AccountType;
  panelId: PanelId;
}

/** A mounted plugin widget instance (a panel widget of type `plugin:<id>/<key>`). */
export interface PluginInstanceRef {
  instanceId: WidgetInstanceId;
  pluginId: PluginId;
  widgetKey: string;
  config: JsonObject;
}

export interface MarketplaceListing {
  id: PluginId;
  name: string;
  description: string;
  author: string;
  tier: PluginTier;
  version: Semver;
  permissions: PluginPermission[];
  widgetCount: number;
  installedVersion: Semver | null;
}

// ---------------------------------------------------------------------------
// Utility: plugin widget type encoding
// ---------------------------------------------------------------------------

/** Prefix for widget types that belong to plugins. */
export declare const PLUGIN_TYPE_PREFIX: 'plugin:';

/** Encode a plugin widget type as stored in the dashboard. */
export type PluginWidgetType<Id extends string = string, Key extends string = string> = `plugin:${Id}/${Key}`;

export declare function pluginWidgetType(pluginId: PluginId, widgetKey: string): PluginWidgetType;
export declare function parsePluginWidgetType(type: string): { pluginId: PluginId; widgetKey: string } | null;
