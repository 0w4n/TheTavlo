[English](../../en_uk/sys/plugins.md) | [Español](../../es_es/sys/plugins.md)

# System (plugins)

## Scope
This document describes the **actual plugin system** in TheTavlo: manifest contract, marketplace/catalog flow, runtime resolution, dev-plugin workflow, storage, and security boundaries.

## Plugin model

### What a plugin is in this codebase
- A plugin is a widget extension described by a `thetavlo.plugin.json` manifest (`PluginManifest`).
- Plugins expose one or more widgets (`widgets[]`) that can be instantiated as panel widgets with type `plugin:<pluginId>/<widgetKey>`.
- Runtime currently serves sandboxed widget bundles; backend also contains a typed host surface for backend plugin modules.

### Manifest contract (backend validator, mirrored in client types)
Source: `backend/src/features/plugins/domain/manifest.validator.ts` (client mirror in `client/src/features/plugins/domain/plugin.types.ts`).

Key constraints:
- `manifestVersion: 1`, `hostApi: 1`.
- `id`: namespaced ID (`^[a-z0-9]+(?:\.[a-z0-9-]+)+$`), e.g. `acme.pomodoro`.
- `version`: semver `x.y.z`.
- `permissions`: only `instance.storage`, `notifications.toast`, `db.read`, `db.write`.
- `widgets`: 1..8 items, unique keys, layout/defaultConfig limits, category/icon/resizable/singleton metadata.
- `defaultConfig` is size-limited and checked for storable keys.

## Backend architecture

### Router composition
`plugins.router.ts` mounts:
- `plugins.marketplace.*` (`marketplace.router.ts`)
- `plugins.runtime.*` (`runtime.router.ts`)
- `plugins.dev.*` (`dev/dev.router.ts`)

### Marketplace/catalog
- Catalog entries and releases are stored in Firestore (`pluginCatalog`, `pluginReleases`) via `PluginStore`.
- `marketplace.list/get`: return approved/listed plugins and manifests.
- `marketplace.install`: requires non-anonymous user; validates plugin/release is listed+approved; requires all manifest permissions to be explicitly granted.
- `marketplace.uninstall`: removes install record.
- `marketplace.sync`: admin-only (`PLUGIN_ADMIN_UIDS`) and calls `syncCatalog`.

### Runtime resolution
`plugins.runtime.forPanel`:
- Requires panel read access (`assertReadable`).
- Loads installed plugins for **panel owner** (so shared viewers see owner-installed plugins).
- Loads approved releases and returns resolved plugins (manifest, bundle URLs, integrity, granted permissions).
- Adds dev plugins only when requester is same authenticated `isDev` owner on `users` scope:
  - skips disabled dev plugins;
  - skips ID collisions with marketplace installs;
  - returns `source: "local-dev"`, `integrity: "dev"`.

### Runtime instance state and plugin DB
- `runtime.getState` / `runtime.patchState`: operate on `.../widgets/{widgetId}/pluginData/state`.
- Access uses widget/panel access checks (`assertReadable`, write for patch).
- State patch merges JSON-cloned patch into current data and enforces 64KB max serialised size.
- `runtime.db.*` subrouter provides plugin DB operations (backend-enforced; Firestore rules deny direct client access to pluginDb paths).

### Dev plugin workflow (backend)
`plugins.dev.*` (all require `assertDevUser` / `isDev`):
- `register`: validates manifest (object or JSON string) and loopback URL; blocks conflict with installed marketplace plugin ID; upserts `users/{uid}/devPlugins/{pluginId}`.
- `list/remove/setEnabled/refreshStatus`: manage private dev registrations.
- Validation stores `status` (`ready/invalid/...`) and `lastError/lastValidatedAt`.

Loopback URL rules (`dev.router.ts`):
- allowed hosts: `localhost`, `127.0.0.1`, `::1`, `[::1]`;
- `http` allowed for loopback; `https` only for localhost;
- credentials in URL rejected.

## Client runtime architecture

### Public feature API
`client/src/features/plugins/index.ts` exports:
- `PluginRuntimeProvider`, `usePluginRuntime`
- `PanelPluginHost`
- `pluginWidgetType` / `parsePluginWidgetType`
- `MarketplaceModal`
- mounting helpers (`createPluginContext`, `mountPlugin`) and related types.

### Panel integration
- `App.tsx` mounts `PluginRuntimeProvider` in the authenticated panel context.
- Scope is resolved from active panel (`ownerId`, `ownerAccountType`, `panelId`).
- `readOnly` is enabled for viewer role.

### Runtime/security model (observed)
- Marketplace plugins are resolved with bundle URL + integrity from backend release metadata.
- Dev plugins are marked `local-dev` and intended for owner-only testing.
- Plugin UI is rendered by plugin host/runtime components (sandboxed host pattern; backend/client contract includes restricted permissions/capabilities).
- Firestore rules deny direct client access to plugin catalog/releases/installs/plugin state/plugin DB/rise session paths.

## Storage model
| Record | Path | Purpose |
|---|---|---|
| Catalog | `pluginCatalog/{pluginId}` | Marketplace listing metadata (`repo`, `tier`, `listed`, `latestVersion`). |
| Release | `pluginReleases/{pluginId}__{version}` | Immutable release payload/manifest/bundle/integrity/status. |
| Install | `{accountType}/{uid}/installedPlugins/{pluginId}` | User install + granted permissions. |
| Dev plugin | `users/{uid}/devPlugins/{pluginId}` | Private local dev registration. |
| Instance state | `.../widgets/{widgetId}/pluginData/state` | Per-widget plugin state (`data`). |
| Plugin DB | `.../pluginDb/{...}` | Backend-mediated plugin data storage. |

## Observed gaps / limitations
- `backend/src/features/plugins/backendPluginHost.ts` defines a backend mounting/lifecycle API for `PluginBackendRouterModule`, but no registration/mount wiring was found in `backend/src/index.ts` or router startup.
- Client/backend plugin contracts are duplicated (types/validators mirrored); comments note a future shared workspace package.
- No automated migration framework exists for plugin schema/data beyond code/store evolution.