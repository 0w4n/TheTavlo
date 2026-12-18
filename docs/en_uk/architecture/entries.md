[English](../../en_uk/architecture/entries.md) | [Español](../../es_es/architecture/entries.md)

# Architecture (entries)

## Client entry points

### Runtime bootstrap (`client/src/main.tsx`)
- Imports global styles and theme token CSS (`light/dark`, contrast variants, `tokens-bridge.css`).
- Calls `bootstrapTheme()` before render to apply stored/system theme class early (FOUC mitigation).
- Chooses render mode:
  - `LandingPage` for non-`/app` routes (except legacy app routes).
  - `AuthenticatedApp` for `/app/*`.
- Redirects legacy paths (`/login`, `/home`, `/invitation`, `/shared`) to `/app{pathname}{search}`.
- Preloads `HomePage` or `PanelRoute` chunk on app paths.

### App composition (`client/src/App.tsx`)
- `App`: enforces `/app` route boundary and redirects legacy app paths.
- `AuthenticatedApp`: creates Firebase auth repository + TRPC migration repository + `AuthService`; mounts `AnnouncerProvider`, `AuthProvider`, `AuthenticatedThemeBoundary`, `RouterProvider`.
- `ProtectedLayout`: auth-state gate (`initializing`, `unauthenticated`, `migration-pending`, `error`, `authenticated`).
- `AuthenticatedLayout` / `ProviderApp`: creates feature services (panels/widgets/tasks/events/dirtyNote/schedule/invitations) from Firestore repositories scoped to current user/global panel context; mounts `PluginRuntimeProvider`.

### Router (`client/src/core/routing/appRouter.tsx`, `routes.tsx`)
- Router: `createBrowserRouter(routes, { basename: "/app" })`.
- Public/entry routes:
  - `/login` -> `LoginPage`
  - `/register` -> `OnboardingPage`
  - `/invitation/:invitationId` -> `InvitationGate` (public)
  - `/` -> `LandingPage` (route table entry) and fallback `*` -> `NotFoundPage`
- Protected routes (under `ProtectedLayout`):
  - `/home` (index `HomePage`)
  - `/home/calendar` -> `CommingPage` (placeholder)
  - `/home/*` wildcard -> `PanelRoute` with `panelLoader`
  - `/shared/:ownerAccountType/:ownerId/:panelId` -> `PanelRoute` with `sharedPanelLoader`
  - marketplace routes (`/marketplace`, `/marketplace/templates`, `/marketplace/plugins`) and legacy `/plugins` redirect.

### Route loaders / URL semantics
- `panelLoader` (`core/routing/loaders/panel.loader.ts`): parses panel path, requires authenticated user, resolves panel chain via `PanelsService` (cached repository), redirects to `/home` on invalid/invented paths.
- `sharedPanelLoader`: resolves shared panel directly by owner/account/panel ref; redirects to login with `returnTo` when unauthenticated.
- `risePath.ts`: treats `?rise` as UI state and skips loader revalidation when only rise toggle changes.

## Backend entry points

### HTTP server (`backend/src/index.ts`)
- Loads env (`dotenv/config`), creates Express app.
- Security/config middleware: `helmet`, CORS allowlist (`CLIENT_ORIGIN` env, comma-separated), JSON body parsing.
- Mounts:
  - `GET/POST /api/v1` legacy REST router.
  - `/api/trpc` tRPC Express middleware (`appRouter`, `createContext`).
- Static/legal routes:
  - fallback `*` sends `index.html` (current handler is `app.use((req,res)=>...)` before specific routes; see note below)
  - `/robots.txt`, `/sitemap.xml`, `/privacidad`, `/terminos` via `sendFile` from `__dirname`.
- Starts server with `app.listen(Number(PORT), HOST_NAME)`.

**Observed implementation note:** the catch-all `app.use((req,res)=>res.sendFile(index.html))` is registered before `/robots.txt`, `/sitemap.xml`, `/privacidad`, and `/terminos`, which can make those later handlers unreachable in the current middleware order. Documented as observed code behaviour.

### REST legacy endpoint (`backend/src/router/api.ts`, `router/user.ts`)
- `GET /api/v1/ping` -> `"pong"`.
- `GET /api/v1/user/:id` -> echoes `:id` (debug/legacy behaviour).
- Comment in code states REST is reserved for public/legacy/third-party surface; core app uses tRPC.

### tRPC API surface (`backend/src/trpc/root.router.ts`)
Mounted namespaces:
- `invitations`: token lookup, shared user queries, invite-by-email, public link, resolve/respond.
- `suggestions`: emoji suggestions (public), schedule query (protected).
- `panels`: panel CRUD/list/role/templates.
- `widgets`: widget CRUD by panel scope.
- `events`: exam/event CRUD/list.
- `tasks`: task CRUD/list.
- `migration`: guest migration check/apply.
- `dirtyNote`: dirty note CRUD with server-side field validation.
- `schedule`: schedule snapshot/create/update and subject/slot/attendance operations.
- `cookingBook`: books/recipes CRUD.
- `plugins`: `marketplace.*`, `runtime.*`, `dev.*`.
- `rise`: `digest`, `answer`.

## Configuration / environment entry points

### Backend (`backend/example.env` + code)
| Variable | Used by | Purpose |
|---|---|---|
| `PORT` / `EXPRESS_PORT` (example) | `index.ts` / env example | HTTP listen port (`PORT` is read by code). |
| `HOST_NAME` | `index.ts` | Listen host/interface. |
| `CLIENT_ORIGIN` | `index.ts` | Comma-separated CORS allowlist. |
| `APP_BASE_URL` | invitations router | Base URL for invitation links. |
| `FIREBASE_CRED` | `firebase/config.ts` | Base64 service-account JSON for Admin SDK. |
| `FIREBASE_DATABASE_URL` | `firebase/config.ts` | Firebase database URL passed to Admin init. |
| `RESEND_API_KEY` | resend service | Email sending. |
| `INVITATION_EMAIL_FROM` | resend service | Sender identity. |
| `GOOGLE_GENAI_USE_VERTEX`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION` | suggestions/Gemini integration | Gemini/Vertex AI config. |
| `PLUGIN_ADMIN_UIDS` | plugins marketplace admin guard | Comma-separated admin UIDs for sync. |
| `NODE_ENV` | allowlist middleware | Production bypass for beta allowlist. |

### Client (`client/src/core/appCore/infrastructure/firebase/firebaseConfig.ts`)
| Variable | Purpose |
|---|---|
| `CLIENT_FIREBASE_API_KEY` | Firebase web config. |
| `CLIENT_FIREBASE_AUTH_DOMAIN` | Firebase web config. |
| `CLIENT_FIREBASE_PROJECT_ID` | Firebase web config. |
| `CLIENT_FIREBASE_STORAGE_BUCKET` | Firebase web config. |
| `CLIENT_FIREBASE_MESSAGING_SENDER_ID` | Firebase web config. |
| `CLIENT_FIREBASE_APP_ID` | Firebase web config. |
| `CLIENT_FIREBASE_MEASUREMENT_ID` | Firebase analytics config (lazy init). |

## Commands / operational entry points
| Scope | Command | Source |
|---|---|---|
| Root dev | `pnpm dev` | root `package.json` |
| Root build | `pnpm build` | root `package.json` |
| Root test | `pnpm test` | root `package.json` |
| Backend dev | `pnpm --filter backend dev` (`tsx watch ./src/index.ts`) | backend `package.json` |
| Backend build/start | `pnpm --filter backend build` / `pnpm --filter backend start` | backend `package.json` |
| Backend tests | `pnpm --filter backend test` | backend `package.json` |
| Client dev/build/preview | `pnpm --filter client dev|build|preview` | client `package.json` |
| Client lint/test | `pnpm --filter client lint|test` | client `package.json` |