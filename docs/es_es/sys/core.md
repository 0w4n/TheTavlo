[English](../../en_uk/sys/core.md) | [Español](../../es_es/sys/core.md)

# Sistema (núcleo)

## Alcance
Este documento describe la **mecánica interna del sistema** de TheTavlo: módulos core, composición, comportamiento en ejecución y configuración. Para la topología de alto nivel y puntos de entrada, ver `../architecture/core.md` y `../architecture/entries.md`.

## Composición core del frontend

### Bootstrap y providers
- `client/src/main.tsx` carga los CSS de tema y llama a `bootstrapTheme()` antes de renderizar.
- `client/src/App.tsx` compone la app autenticada:
  - `AuthService` (`FirebaseAuthRepository` + `TrpcMigrationRepository`)
  - `AnnouncerProvider` (anuncios de accesibilidad)
  - `AuthProvider`
  - `AuthenticatedThemeBoundary` (carga/persiste tema tras auth)
  - `RouterProvider` (basename `/app`)
- `ProtectedLayout` controla acceso por estado de auth y muestra `MigrationDialog` en `migration-pending`.
- `AuthenticatedLayout` crea `PanelsService` y contextos globales/panel.
- `ProviderApp` crea servicios de features con ámbito de usuario/panel activo (widgets, invitations, events, tasks, dirty notes, schedule) y monta el runtime de plugins.

### Patrón de módulos (por feature)
El cliente sigue en general una separación `domain/`, `app/`, `infrastructure/`, `presentation/` (visible en `client/src/features/*` y `client/src/core/*`):
- **domain**: entidades/reglas/tipos.
- **app**: orquestación de servicios/casos de uso.
- **infrastructure**: repositorios/adaptadores Firebase/TRPC.
- **presentation**: hooks, contextos, páginas/componentes.

Módulos core transversales:
- `core/auth`: estado de auth, repositorio, flujo de migración.
- `core/globalContext`: ámbito de panel/usuario seleccionado.
- `core/routing`: rutas, loaders y utilidades de path.
- `core/a11y`: proveedor de anuncios.
- `shared/themes`: bootstrap de tema, reglas de dominio, repositorio, contexto/UI.

### Patrón de acceso a datos
- Los repositorios se crean con una función de ámbito (`() => user` o `() => globalContext`) para operar sobre la cuenta/panel activo.
- El loader de panel usa `PanelsService` + repositorio Firebase cacheado (`panelRepository.cached`) para resolver cadenas.
- El runtime de plugins se monta por panel activo y recibe ámbito owner/account + modo solo lectura para viewers.

## Composición core del backend

### Servidor y middleware
- `backend/src/index.ts` inicializa Express, `helmet`, allowlist CORS y parseo JSON.
- Monta REST legacy (`/api/v1`) y tRPC (`/api/trpc`).
- Registra errores tRPC con `onError`.

### Núcleo tRPC/auth
- `src/trpc/context.ts`: verifica bearer token Firebase, carga `isDev`, expone `db` (Firestore Admin) y `appCheckToken`.
- `src/trpc/trpc.ts`: procedimientos base y middleware de logging.
- `src/trpc/root.router.ts`: composición central de routers.

### Patrón de módulos backend
Las features se organizan por dominio en `src/features/<feature>/`:
- `*.router.ts`: procedimientos tRPC, parseo de entrada, checks de acceso y serialización.
- `app/` e `infrastructure/` en el subsistema de plugins para store/sync/runtime.
- `domain/` para manifiesto/tipos/reglas de plugins.
- Tests co-localizados en algunos módulos (`*.test.ts`).

### Validación y serialización
- La mayoría de routers usa guards ligeros (`asObject`, `asString`, `asOneOf`, etc.) en lugar de una librería de esquemas.
- Las respuestas se normalizan a valores JSON-safe (Date/Timestamp/refs convertidos).
- Dirty note aplica validación explícita de campos/tamaños; los validadores de manifiesto de plugins son más estrictos.

## Configuración y entorno

### Backend
Variables clave (ver `backend/example.env` y código):
- Servidor/CORS: `PORT` (código), `HOST_NAME`, `CLIENT_ORIGIN`, `APP_BASE_URL`.
- Firebase Admin: `FIREBASE_CRED` (JSON de service account en base64), `FIREBASE_DATABASE_URL`.
- Integraciones: `RESEND_API_KEY`, `INVITATION_EMAIL_FROM`, `GOOGLE_GENAI_*`.
- Acceso/admin: `PLUGIN_ADMIN_UIDS`, `NODE_ENV`.

### Cliente
- Config Firebase web mediante `CLIENT_FIREBASE_*` (`import.meta.env`).
- Preferencia de tema en `localStorage` con clave `thetavlo.theme`.

## Observabilidad y manejo de errores
- El backend registra ruta/tipo de petición tRPC y errores en `onError`.
- El contexto registra fallos al leer `isDev` y errores de verificación de token.
- El frontend usa error elements (`ErrorPage`) y fallbacks de carga (`LoadingPage`/Suspense).
- Muchos fallos backend se exponen como `TRPCError` (`UNAUTHORIZED`, `FORBIDDEN`, `BAD_REQUEST`, `NOT_FOUND`, etc.).

## Tests y quality gates
| Área | Comando |
|---|---|
| Tests repo (todos los paquetes) | `pnpm test` |
| Tests backend | `pnpm --filter backend test` |
| Typecheck backend | `pnpm --filter backend typecheck` |
| Tests cliente | `pnpm --filter client test` |
| Lint cliente | `pnpm --filter client lint` |
| Build cliente (typecheck + Vite) | `pnpm --filter client build` |

## Huecos de implementación observados
- `backend/src/trpc/allowlist.middleware.ts` y `appCheck.middleware.ts` existen pero no están cableados en procedimientos montados.
- `backend/src/router/user.ts` expone un endpoint `GET /:id` de tipo eco/debug.
- `backend/src/index.ts` registra un catch-all de `index.html` antes de rutas estáticas/legales específicas.
- `backend/src/features/note/notes.router.ts` existe pero no está montado en `root.router.ts`.
- El loader usa `CachedPanelsRepository`, mientras en `App.tsx` queda una línea TODO/comentada sobre repo cacheado (puntos de composición distintos).