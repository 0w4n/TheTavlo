[English](../../en_uk/db/data-model.md) | [Español](../../es_es/db/data-model.md)

# Modelo de datos

## Propósito y alcance
Este documento describe el **modelo de datos conceptual y lógico real** que utiliza TheTavlo, basado en el código fuente. TheTavlo **no** usa una base de datos SQL; la persistencia se implementa sobre **Firebase/Firestore** (SDK cliente + Firebase Admin SDK en backend). Por tanto, este modelo documenta colecciones, identidades de documentos, estructuras embebidas y relaciones tal y como están implementadas.

Evidencia principal: `backend/src/firebase/firebase.rules`, `backend/src/trpc/root.router.ts`, routers de `backend/src/features/*`, `backend/src/features/plugins/infrastructure/pluginStore.firestore.ts`, `backend/src/features/panels/panelTemplates.service.ts`, `client/src/features/*/infrastructure/*.firebase.ts` y `client/src/core/appCore/infrastructure/firebase/firebaseConfig.ts`.

## Glosario del dominio
- **User / Guest**: identidad de Firebase Auth. El código modela el ámbito de cuenta como `users` o `guests` (`AccountType`) y guarda los datos en `{accountType}/{uid}/...`.
- **Panel**: nodo de espacio de trabajo. Los paneles pueden formar jerarquía (`parentId` como referencia) y compartirse.
- **Widget**: documento hijo de un panel que representa un bloque/instancia de UI. Los widgets de plugins usan `type = plugin:<pluginId>/<widgetKey>`.
- **Acceso compartido a panel**: registro de invitación/compartición (`shared/{invitationId}`) + estado por usuario (`invitedUsers`) + índice desnormalizado (`sharedPanelIndex/{uid}/panels/{panelId}`) para comprobaciones rápidas.
- **Rol**: el rol de compartición es `owner`, `editor` o `viewer` (`owner` es implícito por propiedad/ruta; `editor/viewer` se guardan en registros de compartición/índice).
- **Plugin (marketplace/dev)**: entradas de catálogo/publicación/instalación y registros locales de desarrollo (`users/{uid}/devPlugins/{pluginId}`).
- **Sesión Rise**: estado por usuario y por día para digest/decisiones, guardado en `riseSessions/{YYYY-MM-DD}`.

## Mapa de entidades (lógico)

```mermaid
erDiagram
    AUTH_USER ||--o| USER_PROFILE : "users/{uid}"
    AUTH_USER ||--o| GUEST_PROFILE : "guests/{uid}"
    USER_PROFILE ||--o{ PANEL : owns
    GUEST_PROFILE ||--o{ PANEL : owns
    PANEL ||--o{ PANEL : "parentId ref"
    PANEL ||--o{ WIDGET : contains
    PANEL ||--o{ TASK : contains
    PANEL ||--o{ EVENT : contains
    PANEL ||--o{ DIRTY_NOTE : contains
    PANEL ||--o| SCHEDULE : has
    PANEL ||--o{ COOKING_BOOK : contains
    PANEL ||--o{ PANEL_PLUGIN_DB : "pluginDb (solo backend)"
    SCHEDULE ||--o{ SCHEDULE_SUBJECT : has
    SCHEDULE ||--o{ SCHEDULE_SLOT_VERSION : has
    SCHEDULE ||--o{ SCHEDULE_EXCEPTION : has
    SCHEDULE ||--o{ SCHEDULE_ATTENDANCE : has
    COOKING_BOOK ||--o{ COOKING_RECIPE : has
    WIDGET ||--o| WIDGET_PLUGIN_DATA : "pluginData/state"
    WIDGET ||--o{ WIDGET_PLUGIN_DB : "pluginDb (solo backend)"

    PANEL ||--o{ SHARE_INVITATION : "sharedWith/targetRef"
    SHARE_INVITATION ||--o{ INVITED_USER : tracks
    AUTH_USER ||--o{ SHARED_PANEL_INDEX : "sharedPanelIndex/{uid}/panels/{panelId}"

    USER_PROFILE ||--o{ INSTALLED_PLUGIN : installs
    GUEST_PROFILE ||--o{ INSTALLED_PLUGIN : "ruta existente en el modelo del store"
    USER_PROFILE ||--o{ DEV_PLUGIN : "plugins locales (dev)"
    PLUGIN_CATALOG_ENTRY ||--o{ PLUGIN_RELEASE : "latest/versions"

    USER_PROFILE ||--o{ RISE_SESSION : has
    GUEST_PROFILE ||--o{ RISE_SESSION : has
    RISE_SESSION ||--o{ RISE_DECISION : records

    USER_PROFILE ||--o{ PANEL_TEMPLATE : owns
    GUEST_PROFILE ||--o{ PANEL_TEMPLATE : owns
```

## Detalle de entidades

### Identidad y ámbito de cuenta
| Entidad | Identidad en almacenamiento | Notas |
|---|---|---|
| Usuario Auth | UID/token de Firebase Auth (`ctx.user.uid`, `email`, `isAnonymous`) | El backend obtiene la sesión desde `Authorization: Bearer <idToken>`. `isDev` se lee de `users/{uid}.isDev` (por defecto `false` si falta o hay error). |
| Documento de perfil de usuario | `users/{uid}` | Las reglas permiten lectura/escritura al propietario. El backend lee `isDev`; el cliente también usa perfil/estado de auth. |
| Ámbito de invitado | `guests/{uid}` | La propiedad se determina por ruta (`ownerAccountType = guests`) y por reglas del subárbol de paneles de invitado. |

### Dominio de paneles
| Entidad | Identidad en almacenamiento | Campos clave (observados) | Notas |
|---|---|---|---|
| Panel | `{users\|guests}/{ownerId}/panels/{panelId}` | `name`, `color`, `icon`, `parentId` (ref o null), `sharedWith` (ref o null), `isArchived` (opcional), `createdAt`, `updatedAt` | `panels.router.ts` serializa refs/timestamps a ruta/ISO. El `role` se deriva (`owner` o rol del índice). |
| Widget | `{owner}/panels/{panelId}/widgets/{widgetId}` | Payload arbitrario (`data`), `type` usado por runtime de plugins, `createdAt`, `updatedAt` | Los widgets de plugins son widgets de panel con tipo `plugin:` (`pluginWidgetType`). |
| Tarea | `{owner}/panels/{panelId}/tasks/{taskId}` | Payload; incluye `updatedAt/createdAt`; la migración puede añadir `userId/migratedFrom/migratedAt` | Acceso controlado por propiedad/rol compartido del panel. |
| Evento | `{owner}/panels/{panelId}/event/{eventId}` | Payload; la consulta filtra `type == "exam"` y `makeAt` futuro | El nombre de colección es singular (`event`) en código/reglas. |
| Nota sucia (DirtyNote) | `{owner}/panels/{panelId}/dirtyNote/{dirtyNoteId}` | `title` (obligatorio, trim, máx. 100), `content` (string obligatorio, máx. 200000), `status` (`sucio\|en progreso\|final`), timestamps | El servidor valida campos/tamaños; el contenido es Markdown renderizado en cliente. |
| Horario (Schedule) | `{owner}/panels/{panelId}/schedule/{scheduleId}` | Payload del horario (`createdAt`, `updatedAt`) | El router impone un horario por panel. |
| Asignatura | `.../schedule/{scheduleId}/subjects/{subjectId}` | Payload, `isArchived`, timestamps | Se archiva con `isArchived: true`. |
| Versión de franja | `.../schedule/{scheduleId}/slotVersions/{slotId}` | Payload, `status` (`active/superseded`), `supersedes`, `validToWeek`, `editReason`, `createdAt` | Los cambios se aplican por transacción (`applyClassSlotChangePlan`). |
| Excepción | `.../schedule/{scheduleId}/exceptions/{exceptionId}` | Payload, `status`, `supersedes`, `createdAt` | Creada por la rama de excepción del plan de cambios. |
| Asistencia | `.../schedule/{scheduleId}/attendance/{attendanceId}` | Payload + `date`, `slotGroupId`, timestamps | ID determinista: `${slotGroupId}_${YYYY-MM-DD}`. |
| Recetario | `{owner}/panels/{panelId}/cookingBook/{bookId}` | Payload, timestamps | Contiene subcolección de recetas. |
| Receta | `.../cookingBook/{bookId}/cookingRecipe/{recipeId}` | Payload, timestamps | CRUD en `cookingBook.router.ts`. |
| Plantilla de panel | `{owner}/panelTemplates/{templateId}` | `name`, `category`, `description`, `color`, `icon`, `widgets[]` (embebidos), `sourcePanelId`, timestamps | El ID del documento es hash de `category::name` normalizado (unicidad atómica); los IDs de widgets se regeneran al clonar/instanciar. |

### Dominio de compartición e invitaciones
| Entidad | Identidad en almacenamiento | Campos clave (observados) | Notas |
|---|---|---|---|
| Invitación compartida | `shared/{invitationId}` | `type=share`, `objType=panel`, `mode` (`users`/`link`), `role`, `targetRef`, `token`, `createdBy`, `lastUpdatedBy`, `invitedEmail?`, timestamps, `expiresAt` | El enlace público es idempotente por destino+modo. |
| Usuario invitado | `shared/{invitationId}/invitedUsers/{userIdOrPendingEmailId}` | `userId`, `email`, `status` (`pending/accepted/rejected`), `role`, `statusUpdatedAt`, timestamps | El ID pendiente por email es `pending:<email-en-minúsculas>`. |
| Índice de panel compartido | `sharedPanelIndex/{uid}/panels/{panelId}` | `panelId`, `ownerId`, `ownerAccountType`, `role`, `invitationId`, `status`, `updatedAt` | Usado por comprobaciones de acceso y resolución de rol. |

### Dominio de plugins
| Entidad | Identidad en almacenamiento | Campos clave (observados) | Notas |
|---|---|---|---|
| Entrada de catálogo | `pluginCatalog/{pluginId}` | `id`, `repo`, `tier`, `listed`, `latestVersion?`, `updatedAt` | Catálogo de marketplace; gestionado por sync/admin. |
| Publicación (release) | `pluginReleases/{pluginId}__{version}` | `pluginId`, `version`, `status`, `manifest`, `bundleUrls`, `integrity`, timestamps | ID determinista; el store usa semántica `create()`. |
| Plugin instalado | `{users\|guests}/{ownerId}/installedPlugins/{pluginId}` | `pluginId`, `version`, `grantedPermissions`, `installedAt` | Se resuelve para el propietario del panel en runtime. |
| Plugin de desarrollo | `users/{uid}/devPlugins/{pluginId}` | `manifest`, `source{kind,url}`, `enabled`, `status`, `lastError`, `lastValidatedAt/lastLoadedAt`, timestamps, `origin=local-dev` | Solo propietario, protegido por `isDev`, URL loopback. |
| Estado de instancia de plugin | `{owner}/panels/{panelId}/widgets/{widgetId}/pluginData/state` | `data` (objeto), `updatedAt` | Límite de 64 KB en patch. |
| DB de plugin | `.../widgets/{widgetId}/pluginDb/{...}` o `.../panels/{panelId}/pluginDb/{...}` | Datos gestionados por backend | Acceso cliente denegado por reglas. |

### Dominio Rise
| Entidad | Identidad en almacenamiento | Campos clave (observados) | Notas |
|---|---|---|---|
| Sesión Rise | `{users\|guests}/{uid}/riseSessions/{YYYY-MM-DD}` | Documento con clave de fecha | Acceso solo backend (Admin SDK). |
| Decisión Rise | `.../riseSessions/{dateKey}/decisions/{decisionId}` | `kind` (`postpone_task`/`reschedule_workday`), `answer` (`yes`/`no`), `effect`, metadatos | IDs deterministas (`postpone_<panelId>_<taskId>` o `workday[_<rootPanelId>]`). |

## Relaciones y estados de ciclo de vida
- **Jerarquía de paneles**: `parentId` referencia a otro panel; la resolución de raíz/home la hacen los servicios/loaders del cliente.
- **Ciclo de compartición**: invitación creada (`pending`) -> aceptada/rechazada (`respond`) -> alta/borrado en `sharedPanelIndex`; los checks aceptan estados `accepted|active`.
- **Ciclo de widget/plugin**: el tipo del widget identifica la instancia; el runtime resuelve plugins instalados/dev del propietario; el estado se guarda por instancia.
- **Ciclo de franjas de horario**: una versión `active` puede quedar `superseded` por plan transaccional.
- **Ciclo de decisión Rise**: una decisión por fecha/tipo/objetivo; `answer` solo admite `yes|no`.

## Huecos observados / notas no SQL
- No existe esquema SQL, claves foráneas ni migraciones SQL; las relaciones son a nivel de aplicación (rutas, refs, IDs).
- Algunas colecciones usadas por código no están modeladas explícitamente en reglas (p. ej. `schedule`, `cookingBook`, `panelTemplates`, `sharedPanelIndex`, `allowed_beta_users`, `users/{uid}/devPlugins`); ver `schema.md` y `rsl-plts.md`.
- Hay nomenclatura legacy/mixta (`event` en singular, migración con colecciones antiguas `exams/boards`). Se documenta como comportamiento observado.