[English](../../en_uk/db/schema.md) | [Español](../../es_es/db/schema.md)

# Esquema

## Alcance
Este documento describe el **esquema real de documentos Firestore** utilizado por TheTavlo. En este repositorio **no hay tablas/columnas SQL**. Las formas de los campos se han obtenido de reglas de Firestore, validación/serialización de routers backend y uso en repositorios cliente.

## Modelo de almacenamiento (no SQL)
- **Base de datos**: Firebase Firestore.
- **Claves primarias**: IDs de documento de Firestore (IDs automáticos o deterministas como hash de plantilla, clave de asistencia, clave de release de plugin).
- **Referencias**: valores `DocumentReference` (guardados como refs; a menudo serializados a `.path` por backend) e IDs simples.
- **Timestamps**: en código aparecen `Timestamp` de Firestore / `Date` de Admin / strings ISO; los serializadores del backend normalizan muchas respuestas a ISO o milisegundos.
- **Validación**: mezcla de reglas Firestore, guards de entrada en backend (`asString/asObject/...`), validación específica (p. ej. dirty note) y lógica de dominio/tipos en cliente.

## Inventario de colecciones

| Ruta | Propósito | Escritores/lectores principales | Modelo de acceso (observado) |
|---|---|---|---|
| `users/{uid}` | Perfil/documento raíz de usuario (incluye `isDev`) | Cliente + lecturas backend | Lectura/escritura del propietario en reglas; backend Admin lee `isDev`. |
| `guests/{uid}` | Ámbito raíz de invitado | Cliente/backend por ruta | Sin regla raíz explícita mostrada, salvo reglas descendientes. |
| `users/{uid}/panels/{panelId}` | Panel de usuario | Cliente/backend | Lectura propietario o compartido; escritura propietario/editor (reglas + backend). |
| `guests/{uid}/panels/{panelId}` | Panel de invitado | Cliente/backend | Solo propietario en reglas. |
| `.../panels/{panelId}/widgets/{widgetId}` | Instancia de widget | Cliente/backend | Reglas de panel + checks backend. |
| `.../panels/{panelId}/tasks/{taskId}` | Tarea | Cliente/backend | Reglas de hijo de panel + checks backend. |
| `.../panels/{panelId}/event/{eventId}` | Evento/examen | Cliente/backend | Reglas de hijo de panel + checks backend. |
| `.../panels/{panelId}/dirtyNote/{dirtyNoteId}` | Nota sucia | Cliente/backend | Reglas de hijo de panel + checks backend. |
| `.../panels/{panelId}/schedule/{scheduleId}` | Raíz de horario | Router backend/repos cliente | Sin match explícito en `firebase.rules`; backend aplica acceso. |
| `.../schedule/{scheduleId}/subjects/{subjectId}` | Asignatura | Router backend | Sin match explícito. |
| `.../schedule/{scheduleId}/slotVersions/{slotVersionId}` | Versión de franja | Router backend | Sin match explícito. |
| `.../schedule/{scheduleId}/exceptions/{exceptionId}` | Excepción | Router backend | Sin match explícito. |
| `.../schedule/{scheduleId}/attendance/{attendanceId}` | Asistencia | Router backend | Sin match explícito. |
| `.../panels/{panelId}/cookingBook/{bookId}` | Recetario | Router backend | Sin match explícito. |
| `.../cookingBook/{bookId}/cookingRecipe/{recipeId}` | Receta | Router backend | Sin match explícito. |
| `.../panels/{panelId}/widgets/{widgetId}/pluginData/{docId}` | Estado de plugin (`state`) | Router runtime backend | Cliente denegado por reglas. |
| `.../panels/{panelId}/widgets/{widgetId}/pluginDb/{path=**}` | DB de plugin de widget | Router plugin DB backend | Cliente denegado por reglas. |
| `.../panels/{panelId}/pluginDb/{path=**}` | DB de plugin de panel | Router plugin DB backend | Cliente denegado por reglas. |
| `{users\|guests}/{uid}/panelTemplates/{templateId}` | Plantilla de panel | Servicio backend de plantillas | Sin match explícito. |
| `shared/{invitationId}` | Invitación compartida | Router backend; reglas permiten read/create cliente | Reglas: autenticado read/create. |
| `shared/{invitationId}/shareDoc/data` | Ruta legacy/shareDoc referenciada por reglas | Helpers de reglas | Existe referencia en reglas; el router actual usa `shared/{invitationId}` + `invitedUsers`. |
| `shared/{invitationId}/invitedUsers/{invitedUserId}` | Estado/rol de invitado | Router backend de invitaciones | Sin match explícito para esta subcolección; acceso mediado por backend. |
| `sharedPanelIndex/{uid}/panels/{panelId}` | Índice desnormalizado de compartición | Checks backend | Sin match explícito; Admin SDK lee/escribe. |
| `pluginCatalog/{pluginId}` | Catálogo de plugins | Store/sync backend | Cliente denegado por reglas. |
| `pluginReleases/{releaseId}` | Release de plugin | Store/sync backend | Cliente denegado por reglas. |
| `{users\|guests}/{uid}/installedPlugins/{pluginId}` | Plugin instalado | Store backend | Cliente denegado por reglas. |
| `users/{uid}/devPlugins/{pluginId}` | Plugin local de desarrollo | Store/router dev backend | Sin regla allow explícita; acceso Admin backend. |
| `{users\|guests}/{uid}/riseSessions/{dateKey}` | Raíz de sesión Rise | Router Rise backend | Cliente denegado por reglas. |
| `.../riseSessions/{dateKey}/decisions/{decisionId}` | Decisión Rise | Router Rise backend | Cliente denegado por reglas. |
| `allowed_beta_users/{email}` | Allowlist beta (helper middleware) | Middleware backend | Sin regla mostrada; lectura Admin SDK. No cableado en root router. |
| `schedule/{docId}` (colección raíz) | Datos globales de horario para sugerencias | `suggestions.schedule` | Sin regla mostrada; lectura Admin SDK. |

## Formas de documentos (observadas)

### `users/{uid}`
| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `isDev` | boolean | No | Usado por contexto backend y UI dev. Ausente/inválido => `false`. |
| otros campos de perfil | varios | No | Pueden existir, pero no están exhaustivamente forzados por esquema backend. |

### Panel (`{owner}/panels/{panelId}`)
| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `id` | string | solo respuesta | Añadido por serializador desde ID del doc. |
| `name` | string | No (validado si existe) | Creación/actualización por router. |
| `color` | number | No | Tono/color usado por UI/plantillas. |
| `icon` | string | No | Identificador de icono. |
| `parentId` | DocumentReference/ruta/null | No | Entrada acepta ID/ruta/null; se guarda como ref/null. |
| `sharedWith` | DocumentReference/ruta/null | No | Entrada acepta ID/ruta/null; se guarda como ref/null. |
| `isArchived` | boolean | No | Opcional. |
| `createdAt` | Timestamp/Date (ISO en respuestas) | en creación | Backend asigna `new Date()`. |
| `updatedAt` | Timestamp/Date (ISO en respuestas) | en creación/actualización | Backend asigna `new Date()`. |

### Widget (`.../widgets/{widgetId}`)
| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `type` | string | definido por app | Plugins usan `plugin:<pluginId>/<widgetKey>`. |
| `layout` / config | objeto/varios | definido por app | El router acepta `data` arbitrario y lo persiste. |
| `createdAt`, `updatedAt` | Date/Timestamp (ISO en respuestas) | backend | Añadidos en create/update. |

### Tarea (`.../tasks/{taskId}`)
| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| payload (`data`) | objeto | definido por app | Se pasa sin validación profunda en router. |
| `createdAt`, `updatedAt` | Date/Timestamp | backend | Añadidos en create/update. |
| `userId`, `migratedFrom`, `migratedAt` | string/Date | solo migración | Añadidos por migración legacy al copiar datos de invitado. |

### Evento (`.../event/{eventId}`)
| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| payload (`data`) | objeto | definido por app | Se pasa tal cual. |
| `type` | string | esperado para listado | `events.all` filtra `type == "exam"`. |
| `makeAt` | Timestamp/Date/ISO | para listado de exámenes | `events.all` devuelve solo futuros. |
| `createdAt`, `updatedAt` | Date/Timestamp | backend | Añadidos en create/update. |

### Dirty note (`.../dirtyNote/{dirtyNoteId}`)
| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `title` | string | obligatorio al crear | Trim; no vacío; máx. 100 caracteres. |
| `content` | string | obligatorio al crear | Markdown; máx. 200000 caracteres. |
| `status` | enum string | obligatorio al crear | `sucio`, `en progreso`, `final`. |
| `createdAt`, `updatedAt` | Date/Timestamp | backend | Añadidos en create/update. |

### Horario y subcolecciones
| Entidad | Campo | Tipo | Notas |
|---|---|---|---|
| Schedule | payload (`data`) | objeto | Se guarda tal cual + timestamps. |
| Schedule | `createdAt`, `updatedAt` | Date/Timestamp | En create/update. |
| Subject | payload + `isArchived` | objeto/boolean | El archivado pone `isArchived: true`. |
| Slot version | `status` | string | `active` o `superseded` (plan transaccional). |
| Slot version | `supersedes` | string/null | Enlace a versión previa. |
| Slot version | `validToWeek` | definido por app | Se fija al sustituir. |
| Slot version | `editReason` | string | Por defecto `initial`. |
| Exception | `status`, `supersedes` | string/null | Creada por rama de excepción. |
| Attendance | `date` | ISO/fecha | Normalizada a ID determinista. |
| Attendance | `slotGroupId` | string | Usado para calcular ID. |

### Recetario / receta
| Entidad | Campo | Tipo | Notas |
|---|---|---|---|
| Cooking book | payload (`data`), `createdAt`, `updatedAt` | objeto/fecha | CRUD en `cookingBook.router.ts`. |
| Recipe | payload (`data`), `createdAt`, `updatedAt` | objeto/fecha | Anidada bajo libro. |

### Compartición / invitaciones
| Entidad | Campo | Tipo | Notas |
|---|---|---|---|
| `shared/{invitationId}` | `type` | `"share"` | Constante. |
|  | `objType` | `"panel"` | Constante. |
|  | `mode` | `"users" \| "link"` | Invitación privada o enlace público. |
|  | `role` | `"editor" \| "viewer"` | Guardado/por defecto (`link` usa viewer). |
|  | `targetRef` | DocumentReference | Panel compartido. |
|  | `token` | string | Token aleatorio base64url; necesario para resolve/respond. |
|  | `createdBy`, `lastUpdatedBy` | uid string | Actores. |
|  | `invitedEmail` | string | Presente en invitaciones por email. |
|  | `createdAt/updatedAt/expiresAt` | Timestamp/null | `expiresAt` actualmente `null`. |
| `invitedUsers/{id}` | `userId` | string/null | Null para placeholder pendiente por email. |
|  | `email` | string | Email en minúsculas. |
|  | `status` | `"pending" \| "accepted" \| "rejected"` | Actualizado por `respond`. |
|  | `role` | `"editor" \| "viewer"` | Rol por invitado. |
| `sharedPanelIndex/{uid}/panels/{panelId}` | `panelId`, `ownerId`, `ownerAccountType`, `invitationId`, `role`, `status`, `updatedAt` | mixto | Índice desnormalizado para checks. |

### Plugins (catálogo / releases / instalaciones / dev)
| Entidad | Campo | Tipo | Notas |
|---|---|---|---|
| Catálogo | `id`, `repo`, `tier`, `listed`, `latestVersion?`, `updatedAt` | mixto | `tier`: `verified`/`community`. |
| Release | `pluginId`, `version`, `status`, `manifest`, `bundleUrls`, `integrity`, timestamps | mixto | `status` se comprueba como `approved` en runtime. |
| Instalación | `pluginId`, `version`, `grantedPermissions`, `installedAt` | mixto | Permisos declarados por manifiesto. |
| Dev plugin | `pluginId`, `manifest`, `source.kind`, `source.url`, `enabled`, `status`, `lastError`, timestamps, `origin` | mixto | `status`: `draft/ready/invalid/error`; origen `local-dev`. |
| Estado plugin | `data`, `updatedAt` | objeto/string | `data` con patch JSON; máximo 64 KB serializado. |

### Rise
| Entidad | Campo | Tipo | Notas |
|---|---|---|---|
| Sesión | ID `YYYY-MM-DD` | string | Validado por router. |
| Decisión | `kind` | `"postpone_task" \| "reschedule_workday"` | Validado. |
|  | `answer` | `"yes" \| "no"` | Solo dos valores. |
|  | `effect` | objeto/null | Resultado de aplazamiento o plan de trabajo. |

### Plantilla de panel
| Campo | Tipo | Notas |
|---|---|---|
| `name` | string | Máx. 50, trim/no vacío al crear. |
| `category` | string | Máx. 40, por defecto `General`. |
| `description` | string | Máx. 200. |
| `color` | number | Se usa tono fallback si falta/no es válido. |
| `icon` | string | Icono del panel. |
| `widgets[]` | array embebido | Cada widget tiene `id`, `type`, `layout`, `config`, `locked`; los IDs se regeneran al clonar/instanciar. |
| `sourcePanelId` | string | Panel origen. |
| `createdAt`, `updatedAt` | Date/Timestamp | Los asigna el servicio. |

## Índices y restricciones
- No se encontró `firestore.indexes.json` en el repositorio.
- Las restricciones son de aplicación/reglas: validación de dirty note, un horario por panel, IDs deterministas, transacciones para cambios de franjas.
- No hay claves foráneas de BD; la integridad referencial se gestiona en código y por convención de rutas.

## Desajustes esquema/reglas observados
- Las reglas modelan explícitamente panel/widget/task/event/dirtyNote y helpers de shareDoc, pero no cubren explícitamente todas las colecciones usadas por backend (`schedule`, `cookingBook`, `panelTemplates`, `sharedPanelIndex`, `invitedUsers`, `devPlugins`, `allowed_beta_users`, `schedule` raíz). El acceso cliente a datos de plugins/rise está denegado explícitamente.
- `migration.router.ts` lee colecciones legacy de invitado `tasks, events, exams, boards` en `guests/{id}/{collection}` (no bajo paneles), mientras la app principal usa rutas por panel. Es comportamiento observado de compatibilidad.