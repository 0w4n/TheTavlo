[English](../../en_uk/db/rsl-plts.md) | [Español](../../es_es/db/rsl-plts.md)

# RSL / políticas (control de acceso)

## Alcance
TheTavlo utiliza **reglas de seguridad de Firestore** más **autorización en backend (tRPC/Firebase Admin)**. No hay Row-Level Security (RLS) de SQL. Este documento traduce la vista solicitada de RLS/políticas al control de acceso real implementado.

Evidencia principal: `backend/src/firebase/firebase.rules`, `backend/src/trpc/context.ts`, `backend/src/trpc/trpc.ts`, `backend/src/trpc/allowlist.middleware.ts`, `backend/src/trpc/appCheck.middleware.ts`, `backend/src/features/*/*.router.ts`.

## Capas de control de acceso

### 1) Identidad Firebase Auth (contexto backend)
- `createContext` lee `Authorization: Bearer <idToken>`.
- Verifica el token con `adminAuth.verifyIdToken`.
- Construye `ctx.user = { uid, email, isAnonymous, isDev }`.
- `isDev` se lee de `users/{uid}.isDev`; ausencia/error => `false` (fail-closed para privilegio dev).
- Token inválido: se lanza el error de verificación.
- Sin token: `user` es `null` (los procedimientos públicos pueden ejecutarse).

### 2) Guards de procedimientos tRPC
| Guard | Comportamiento | Uso |
|---|---|---|
| `publicProcedure` | No requiere sesión | `invitations.findByToken`, `invitations.resolveAccess`, `suggestions.emoji` |
| `protectedProcedure` | Requiere `ctx.user`; si no, `UNAUTHORIZED` | La mayoría de routers |
| `isDevAllowedMiddleware` / `protectedDevProcedure` | Allowlist beta por `allowed_beta_users/{email}.active` (se omite en producción) | Definido, **no montado** en `root.router.ts` |
| `requireAppCheckMiddleware` / `appCheckedPublicProcedure` | Verifica token de Firebase App Check | Definido, **no usado** por routers montados |
| `adminProcedure` (plugins marketplace) | Requiere UID en `PLUGIN_ADMIN_UIDS` | `plugins.marketplace.sync` |
| `assertDevUser` (plugins dev) | Requiere usuario autenticado con `isDev === true` | `plugins.dev.*` |

### 3) Reglas Firestore (acceso cliente)
Archivo: `backend/src/firebase/firebase.rules`.

Comportamiento clave de helpers/modelo:
- `isOwner(userId)`: UID autenticado coincide con propietario de ruta.
- `getShareDoc(sharedId)`: lee `shared/{sharedId}/shareDoc/data` (ruta helper legacy).
- `isSharedUser` / `isEditor` / `isViewer`: basados en `sharedUser[request.auth.uid].status == "accepted"` y rol.
- `canReadPanel` / `canWritePanel`: propietario o usuario compartido aceptado (editor para escritura).
- `canReadPanelChild` / `canWritePanelChild`: comprueban el panel padre para `sharedWith` y rol aceptado.

## Resumen de reglas Firestore (observado)

| Match | Lectura | Crear/Actualizar/Borrar | Notas |
|---|---|---|---|
| `/shared/{sharedId}` | autenticado | crear: autenticado | Acceso autenticado amplio. |
| `/shared/{sharedId}/shareDoc/{docId}` | autenticado | crear/borrar: owner de `request.resource.data.ownerId`; update: owner o usuario presente en `sharedUser` | Modelo helper de compartición. |
| `/users/{userId}` | owner | owner | Perfil/raíz de usuario. |
| `/users/{userId}/panels/{panelId}` | owner o compartido aceptado (`sharedWith != null`) | owner o editor (`canWritePanel`) | Regla principal de panel compartido. |
| `/users/{userId}/panels/{panelId}/widgets/{widgetId}` | owner o compartido aceptado en panel | owner o editor en panel | Regla hija. |
| `/users/{userId}/panels/{panelId}/tasks/{taskId}` | owner o compartido aceptado en panel | owner o editor en panel | Regla hija. |
| `/users/{userId}/panels/{panelId}/event/{eventId}` | owner o compartido aceptado en panel | owner o editor en panel | Colección `event` en singular. |
| `/users/{userId}/panels/{panelId}/dirtyNote/{dirtyNoteId}` | owner o compartido aceptado en panel | owner o editor en panel | Regla hija. |
| `/pluginCatalog/{id=**}` | denegado | denegado | Solo backend/Admin SDK. |
| `/pluginReleases/{id=**}` | denegado | denegado | Solo backend/Admin SDK. |
| `/{accountType}/{uid}/installedPlugins/{id=**}` | denegado | denegado | Solo backend/Admin SDK. |
| `/{accountType}/{uid}/riseSessions/{path=**}` | denegado | denegado | Solo backend/Admin SDK. |
| `/{accountType}/{uid}/panels/{panelId}/widgets/{widgetId}/pluginData/{path=**}` | denegado | denegado | Solo backend/Admin SDK. |
| `/{accountType}/{uid}/panels/{panelId}/widgets/{widgetId}/pluginDb/{path=**}` | denegado | denegado | Solo backend/Admin SDK. |
| `/{accountType}/{uid}/panels/{panelId}/pluginDb/{path=**}` | denegado | denegado | Solo backend/Admin SDK. |
| `/guests/{guestsId}/panels/{panelId}` | owner | owner | Panel de invitado. |
| `/guests/{guestsId}/panels/{panelId}/widgets/{widgetId}` | owner | owner | Widget de invitado. |
| `/guests/{guestsId}/panels/{panelId}/tasks/{taskId}` | owner | owner | Tarea de invitado. |
| `/guests/{guestsId}/panels/{panelId}/dirtyNote/{dirtyNoteId}` | owner | owner | Dirty note de invitado. |

## Matriz CRUD / acceso (comportamiento real)

Leyenda: **A** = permitido, **D** = denegado, **C** = condicional, **N/A** = no implementado por API/reglas.

| Recurso | Owner | Editor compartido | Viewer compartido | Usuario invitado/pendiente | No autenticado | Usuario dev | Admin UID (`PLUGIN_ADMIN_UIDS`) |
|---|---|---|---:|---:|---:|---:|---:|
| Panel propio (`panels.*`) | A (CRUD) | N/A | N/A | N/A | D | igual que su rol | igual que su rol |
| Metadatos de panel compartido vía índice (`panels.byOwner`) | A | C lectura si índice accepted/active | C lectura si índice accepted/active | D hasta aceptar | D | igual | igual |
| Widgets/tareas/eventos/dirtyNote/schedule/cookingBook en panel compartido | A | C lectura/escritura (checks backend) | C lectura, D escritura | D | D | igual | igual |
| Crear/listar/gestionar invitación | A owner | C (puede gestionar compartición) | D | D | D | igual | igual |
| Resolver invitación pública (`resolveAccess`) | A | A | A | A con token | A con token válido | A | A |
| Responder invitación (aceptar/rechazar) | C invitado autenticado | C | C | C autenticado, no anónimo | D | C | C |
| Marketplace list/get | A | A | A | A | D (protegido) | A | A |
| Marketplace install/uninstall | C usuario no anónimo | C | C | C | D | C | C |
| Marketplace sync | D | D | D | D | D | D salvo admin UID | A |
| Plugins runtime forPanel/getState/patchState/db | C con acceso al panel | C lectura/escritura por permiso | C lectura, D escritura | D | D | C + dev plugins locales solo owner dev | C |
| Gestión dev plugins (`plugins.dev.*`) | D salvo `isDev` | D salvo `isDev` | D salvo `isDev` | D | D | A (`isDev=true`) | A si además es `isDev` |
| Rise digest/answer | A ámbito propio | N/A | N/A | N/A | D | A | A |
| Colecciones backend-only (catalog/releases/installs/pluginData/pluginDb/riseSessions) | D por reglas cliente | D | D | D | D | D por reglas cliente | D por reglas cliente |

## Observaciones importantes / huecos
- **Defensa en profundidad mixta**: algunos recursos son solo backend en reglas y solo accesibles por Admin SDK; otros (panels/widgets/tasks/event/dirtyNote/shared) son accesibles por cliente según reglas y también se exponen/validan por tRPC.
- **Desajuste reglas/helper**: los helpers de reglas leen `shared/{sharedId}/shareDoc/data` y el mapa `sharedUser`, mientras el router actual guarda invitaciones en `shared/{invitationId}` e invitados en `invitedUsers/*` + `sharedPanelIndex`. Se documenta como observado; cambiarlo requiere migración coordinada de código+reglas.
- **Cobertura de reglas incompleta**: no hay reglas explícitas para `schedule`, `cookingBook`, `panelTemplates`, `sharedPanelIndex`, `allowed_beta_users` ni `users/{uid}/devPlugins`. Antes de acceso cliente directo, conviene revisar reglas.
- **Guards no cableados**: App Check y allowlist beta existen pero no están conectados a routers montados.
- **Usuarios anónimos**: pueden estar autenticados (`isAnonymous=true`) pero se bloquean en aceptación de invitaciones e instalación de plugins.