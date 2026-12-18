[English](../../en_uk/sys/core.md) | [Español](../../es_es/sys/core.md)

# System (core)

## Scope
This document describes the **internal system mechanics** of TheTavlo: core modules, composition, runtime behaviour, and configuration. For high-level topology and entry points, see `../architecture/core.md` and `../architecture/entries.md`.

## Frontend core composition

### Bootstrap and providers
- `client/src/main.tsx` bootstraps theme CSS and calls `bootstrapTheme()` before rendering.
- `client/src/App.tsx` composes the authenticated app:
  - `AuthService` (`FirebaseAuthRepository` + `TrpcMigrationRepository`)
  - `AnnouncerProvider` (a11y announcements)
  - `AuthProvider`
  - `AuthenticatedThemeBoundary` (loads/persists theme after auth)
  - `RouterProvider` (`/app` basename)
- `ProtectedLayout` gates access by auth state and renders `MigrationDialog` for `migration-pending`.
- `AuthenticatedLayout` creates `PanelsService` and panel/global contexts.
- `ProviderApp` creates feature services scoped to current user/panel context (widgets, invitations, events, tasks, dirty notes, schedule) and mounts plugin runtime.

### Module pattern (feature-oriented)
Client features generally follow a domain/app/infrastructure/presentation split (visible in `client/src/features/*` and `client/src/core/*`):
- **domain**: entities/rules/types.
- **app**: service/use-case orchestration.
- **infrastructure**: Firebase/TRPC repositories/adapters.
- **presentation**: hooks, contexts, pages/components.

Core cross-feature modules include:
- `core/auth`: auth state, repository, migration flow.
- `core/globalContext`: selected panel/user scope for feature repositories.
- `core/routing`: route table, loaders, path helpers.
- `core/a11y`: announcer provider.
- `shared/themes`: theme bootstrap, domain rules, repository, context/UI.

### Data access pattern
- Repositories are created with a scope getter (`() => user` or `() => globalContext`) so services operate on the active account/panel.
- Panel loader uses `PanelsService` + cached Firebase repository (`panelRepository.cached`) for chain resolution.
- Plugin runtime is mounted per active panel and receives owner/account scope + read-only mode for viewers.

## Backend core composition

### Server and middleware
- `backend/src/index.ts` initialises Express, `helmet`, CORS allowlist, JSON parsing.
- Mounts legacy REST (`/api/v1`) and tRPC (`/api/trpc`).
- Logs tRPC errors via `onError`.

### tRPC/auth core
- `src/trpc/context.ts`: verifies Firebase bearer token, loads `isDev`, provides `db` (Admin Firestore) and `appCheckToken`.
- `src/trpc/trpc.ts`: base procedures and logger middleware.
- `src/trpc/root.router.ts`: central router composition.

### Feature module pattern
Backend features are organised by domain under `src/features/<feature>/`:
- `*.router.ts`: tRPC procedures, input parsing, access checks, serialisation.
- `app/` and `infrastructure/` in plugin subsystem for store/sync/runtime support.
- `domain/` for plugin manifest/types/rules.
- Tests co-located for selected modules (`*.test.ts`).

### Validation and serialisation
- Most routers use lightweight validators (`asObject`, `asString`, `asOneOf`, etc.) rather than a schema library.
- Responses are normalised to JSON-safe values (Dates/Timestamps/refs converted).
- Dirty note router performs explicit content validation/limits; plugin manifest validators enforce stricter schema.

## Configuration and environment

### Backend
Key env vars (see `backend/example.env` and code):
- Server/CORS: `PORT` (code), `HOST_NAME`, `CLIENT_ORIGIN`, `APP_BASE_URL`.
- Firebase Admin: `FIREBASE_CRED` (base64 service-account JSON), `FIREBASE_DATABASE_URL`.
- Integrations: `RESEND_API_KEY`, `INVITATION_EMAIL_FROM`, `GOOGLE_GENAI_*`.
- Access/admin: `PLUGIN_ADMIN_UIDS`, `NODE_ENV`.

### Client
- Firebase web config via `CLIENT_FIREBASE_*` (`import.meta.env`).
- Theme preference stored locally in `localStorage` key `thetavlo.theme`.

## Observability and error handling
- Backend logs tRPC request path/type via middleware and logs errors in `onError`.
- Context logs `isDev` read failures and exact token verification errors.
- Frontend uses route error elements (`ErrorPage`) and loading fallbacks (`LoadingPage`/Suspense).
- Many backend failures surface as `TRPCError` codes (`UNAUTHORIZED`, `FORBIDDEN`, `BAD_REQUEST`, `NOT_FOUND`, etc.).

## Testing and quality gates
| Area | Command |
|---|---|
| Repo test (all packages) | `pnpm test` |
| Backend tests | `pnpm --filter backend test` |
| Backend typecheck | `pnpm --filter backend typecheck` |
| Client tests | `pnpm --filter client test` |
| Client lint | `pnpm --filter client lint` |
| Client build (typecheck + Vite build) | `pnpm --filter client build` |

## Known implementation gaps (observed)
- `backend/src/trpc/allowlist.middleware.ts` and `appCheck.middleware.ts` are implemented but not wired into mounted procedures.
- `backend/src/router/user.ts` exposes an echo-style `GET /:id` endpoint.
- `backend/src/index.ts` registers a catch-all `index.html` handler before specific static/legal routes.
- `backend/src/features/note/notes.router.ts` exists but is not mounted in `root.router.ts`.
- `CachedPanelsRepository` usage is present in loader, while a TODO/commented cached-repo line remains in `App.tsx` (different composition points).