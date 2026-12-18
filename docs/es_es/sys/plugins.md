[English](../../en_uk/sys/plugins.md) | [Español](../../es_es/sys/plugins.md)

# Sistema (plugins)

## Alcance
Este documento describe el **sistema real de plugins** de TheTavlo: contrato de manifiesto, flujo de marketplace/catálogo, resolución en runtime, flujo de plugins de desarrollo, almacenamiento y límites de seguridad.

## Modelo de plugin

### Qué es un plugin en este código
- Un plugin es una extensión de widget descrita por un manifiesto `thetavlo.plugin.json` (`PluginManifest`).
- Expone uno o más widgets (`widgets[]`) que se instancian como widgets de panel con tipo `plugin:<pluginId>/<widgetKey>`.
- El runtime actual sirve bundles de widget en sandbox; el backend también incluye una superficie tipada para montar módulos de plugin backend.

### Contrato de manifiesto (validador backend, espejo en cliente)
Fuente: `backend/src/features/plugins/domain/manifest.validator.ts` (espejo en `client/src/features/plugins/domain/plugin.types.ts`).

Restricciones clave:
- `manifestVersion: 1`, `hostApi: 1`.
- `id`: ID con namespace (`^[a-z0-9]+(?:\.[a-z0-9-]+)+$`), p. ej. `acme.pomodoro`.
- `version`: semver `x.y.z`.
- `permissions`: solo `instance.storage`, `notifications.toast`, `db.read`, `db.write`.
- `widgets`: 1..8 elementos, keys únicas, límites de layout/defaultConfig, metadatos de categoría/icono/resizable/singleton.
- `defaultConfig` tiene límite de tamaño y validación de claves almacenables.

## Arquitectura backend

### Composición de routers
`plugins.router.ts` monta:
- `plugins.marketplace.*` (`marketplace.router.ts`)
- `plugins.runtime.*` (`runtime.router.ts`)
- `plugins.dev.*` (`dev/dev.router.ts`)

### Marketplace/catálogo
- Catálogo y releases se guardan en Firestore (`pluginCatalog`, `pluginReleases`) mediante `PluginStore`.
- `marketplace.list/get`: devuelven plugins listados/aprobados y manifiestos.
- `marketplace.install`: requiere usuario no anónimo; valida que plugin/release esté listado+aprobado; exige conceder todos los permisos del manifiesto.
- `marketplace.uninstall`: elimina el registro de instalación.
- `marketplace.sync`: solo admin (`PLUGIN_ADMIN_UIDS`) y ejecuta `syncCatalog`.

### Resolución en runtime
`plugins.runtime.forPanel`:
- Exige acceso de lectura al panel (`assertReadable`).
- Carga plugins instalados del **propietario del panel** (así los viewers compartidos ven los mismos plugins).
- Carga releases aprobadas y devuelve plugins resueltos (manifest, bundle URLs, integrity, permisos concedidos).
- Añade plugins dev solo cuando el solicitante es el mismo propietario `isDev` autenticado en ámbito `users`:
  - omite plugins dev deshabilitados;
  - omite colisiones de ID con plugins de marketplace;
  - devuelve `source: "local-dev"`, `integrity: "dev"`.

### Estado de instancia y DB de plugin
- `runtime.getState` / `runtime.patchState`: operan sobre `.../widgets/{widgetId}/pluginData/state`.
- El acceso usa checks de panel/widget (`assertReadable`, escritura para patch).
- El patch fusiona datos JSON y aplica límite de 64 KB serializados.
- `runtime.db.*` expone operaciones de DB de plugin (mediadas por backend; reglas Firestore deniegan acceso cliente directo a rutas pluginDb).

### Flujo de plugins de desarrollo (backend)
`plugins.dev.*` (todos requieren `assertDevUser` / `isDev`):
- `register`: valida manifiesto (objeto o JSON string) y URL loopback; bloquea conflicto con ID de plugin de marketplace instalado; hace upsert en `users/{uid}/devPlugins/{pluginId}`.
- `list/remove/setEnabled/refreshStatus`: gestionan registros privados de dev.
- La validación guarda `status` (`ready/invalid/...`) y `lastError/lastValidatedAt`.

Reglas de URL loopback (`dev.router.ts`):
- hosts permitidos: `localhost`, `127.0.0.1`, `::1`, `[::1]`;
- `http` permitido para loopback; `https` solo para localhost;
- se rechazan credenciales en URL.

## Arquitectura runtime en cliente

### API pública de la feature
`client/src/features/plugins/index.ts` exporta:
- `PluginRuntimeProvider`, `usePluginRuntime`
- `PanelPluginHost`
- `pluginWidgetType` / `parsePluginWidgetType`
- `MarketplaceModal`
- helpers de montaje (`createPluginContext`, `mountPlugin`) y tipos relacionados.

### Integración en panel
- `App.tsx` monta `PluginRuntimeProvider` en el contexto del panel autenticado.
- El ámbito se resuelve desde el panel activo (`ownerId`, `ownerAccountType`, `panelId`).
- `readOnly` se activa para rol viewer.

### Modelo de runtime/seguridad (observado)
- Los plugins de marketplace se resuelven con URL de bundle + integridad desde metadatos de release.
- Los plugins dev se marcan como `local-dev` y están pensados para pruebas solo del propietario.
- La UI de plugin se renderiza mediante componentes host/runtime (patrón sandbox; el contrato incluye permisos/capacidades restringidas).
- Las reglas Firestore deniegan acceso cliente directo a catálogo/releases/instalaciones/estado plugin/DB plugin/riseSessions.

## Modelo de almacenamiento
| Registro | Ruta | Propósito |
|---|---|---|
| Catálogo | `pluginCatalog/{pluginId}` | Metadatos de listado (`repo`, `tier`, `listed`, `latestVersion`). |
| Release | `pluginReleases/{pluginId}__{version}` | Payload/manifiesto/bundle/integridad/estado de release. |
| Instalación | `{accountType}/{uid}/installedPlugins/{pluginId}` | Instalación del usuario + permisos concedidos. |
| Plugin dev | `users/{uid}/devPlugins/{pluginId}` | Registro privado local de desarrollo. |
| Estado de instancia | `.../widgets/{widgetId}/pluginData/state` | Estado por widget (`data`). |
| DB plugin | `.../pluginDb/{...}` | Almacenamiento de datos de plugin mediado por backend. |

## Huecos / limitaciones observadas
- `backend/src/features/plugins/backendPluginHost.ts` define una API de montaje/ciclo de vida para `PluginBackendRouterModule`, pero no se encontró cableado/registro en `backend/src/index.ts` ni en el arranque del router.
- Los contratos de plugin cliente/backend están duplicados (tipos/validadores espejo); hay comentarios sobre extraer un paquete compartido de workspace.
- No existe framework automático de migración para datos/esquema de plugins más allá de evolución por código/store.