[English](../../en_uk/architecture/entries.md) | [Español](../../es_es/architecture/entries.md)

# Arquitectura (puntos de entrada)

## Puntos de entrada del cliente

### Bootstrap en runtime (`client/src/main.tsx`)
- Importa estilos globales y tokens de tema (`light/dark`, variantes de contraste, `tokens-bridge.css`).
- Llama a `bootstrapTheme()` antes de renderizar para aplicar el tema guardado/sistema pronto (mitiga FOUC).
- Selecciona modo de renderizado:
  - `LandingPage` para rutas fuera de `/app` (salvo rutas legacy de app).
  - Página pública `/developer` para documentación de desarrollo.
  - `AuthenticatedApp` para `/app/*`.
- Redirige rutas legacy (`/login`, `/home`, `/invitation`, `/shared`) a `/app{pathname}{search}`.
- Precarga `HomePage` o `PanelRoute` según la ruta.

### Composición de la app (`client/src/App.tsx`)
- `App`: aplica el límite `/app` y redirige rutas legacy.
- `AuthenticatedApp`: crea repositorio Firebase de auth + repositorio TRPC de migración + `AuthService`; monta `AnnouncerProvider`, `AuthProvider`, `AuthenticatedThemeBoundary`, `RouterProvider`.
- `ProtectedLayout`: gate por estado de auth (`initializing`, `unauthenticated`, `migration-pending`, `error`, `authenticated`).
- `AuthenticatedLayout` / `ProviderApp`: crea servicios de features (panels/widgets/tasks/events/dirtyNote/schedule/invitations) con repositorios Firestore y monta `PluginRuntimeProvider`.

### Router (`client/src/core/routing/appRouter.tsx`, `routes.tsx`)
- Router: `createBrowserRouter(routes, { basename: "/app" })`.
- Rutas públicas/de entrada:
  - `/login` -> `LoginPage`
  - `/register` -> `OnboardingPage`
  - `/invitation/:invitationId` -> `InvitationGate` (pública)
  - `/` -> `LandingPage` y fallback `*` -> `NotFoundPage`
- Rutas protegidas (bajo `ProtectedLayout`):
  - `/home` (índice `HomePage`)
  - `/home/calendar` -> `CommingPage` (placeholder)
  - `/home/*` wildcard -> `PanelRoute` con `panelLoader`
  - `/shared/:ownerAccountType/:ownerId/:panelId` -> `PanelRoute` con `sharedPanelLoader`
  - rutas de marketplace (`/marketplace`, `/marketplace/templates`, `/marketplace/plugins`) y redirección legacy `/plugins`.

### Loaders / semántica de URL
- `panelLoader`: parsea la ruta de panel, exige usuario autenticado, resuelve la cadena de paneles con `PanelsService` (repo cacheado) y redirige a `/home` en rutas inválidas/inventadas.
- `sharedPanelLoader`: resuelve panel compartido por referencia owner/account/panel; redirige a login con `returnTo` si no hay sesión.
- `risePath.ts`: trata `?rise` como estado de UI y evita revalidación del loader cuando solo cambia ese toggle.

## Puntos de entrada del backend

### Servidor HTTP (`backend/src/index.ts`)
- Carga entorno (`dotenv/config`) y crea la app Express.
- Middleware de seguridad/config: `helmet`, allowlist CORS (`CLIENT_ORIGIN`), parseo JSON.
- Inicializa el servicio de documentación markdown (escaneo inicial + watcher opcional) y lo cierra en SIGINT/SIGTERM.
- Monta:
  - REST legacy `GET/POST /api/v1`.
  - tRPC en `/api/trpc` (`appRouter`, `createContext`).
- Rutas estáticas/legales:
  - fallback `*` sirve `index.html` (el handler actual es `app.use(...)` antes de rutas específicas; ver nota)
  - `/robots.txt`, `/sitemap.xml`, `/privacidad`, `/terminos` con `sendFile` desde `__dirname`.
- Arranca con `app.listen(Number(PORT), HOST_NAME)`.

**Nota de implementación observada:** el catch-all de `index.html` se registra antes de `/robots.txt`, `/sitemap.xml`, `/privacidad` y `/terminos`, por lo que esos handlers posteriores pueden quedar inaccesibles con el orden actual.

### Endpoint REST legacy (`backend/src/router/api.ts`, `router/user.ts`)
- `GET /api/v1/ping` -> `"pong"`.
- `GET /api/v1/user/:id` -> devuelve el `:id` (comportamiento debug/legacy).
- El comentario en código indica que REST queda para superficie pública/legacy/terceros; el core usa tRPC.

### Superficie API tRPC (`backend/src/trpc/root.router.ts`)
Namespaces montados:
- `invitations`: búsqueda por token, consultas de invitados, invitación por email, enlace público, resolve/respond.
- `suggestions`: emojis (público), consulta schedule (protegido).
- `panels`: CRUD/listado/rol/plantillas.
- `widgets`: CRUD por ámbito de panel.
- `events`: CRUD/listado de eventos/exámenes.
- `tasks`: CRUD/listado de tareas.
- `migration`: comprobar/aplicar migración de invitado.
- `dirtyNote`: CRUD con validación de campos en servidor.
- `schedule`: snapshot/create/update y operaciones de asignaturas/franjas/asistencia.
- `cookingBook`: CRUD de libros/recetas.
- `plugins`: `marketplace.*`, `runtime.*`, `dev.*`.
- `rise`: `digest`, `answer`.

## Configuración / entorno

### Backend (`backend/example.env` + código)
| Variable | Usada por | Propósito |
|---|---|---|
| `PORT` / `EXPRESS_PORT` (ejemplo) | `index.ts` / ejemplo | Puerto HTTP (`PORT` es el que lee el código). |
| `HOST_NAME` | `index.ts` | Host/interfaz de escucha. |
| `CLIENT_ORIGIN` | `index.ts` | Allowlist CORS separada por comas. |
| `APP_BASE_URL` | router de invitaciones | Base URL para enlaces de invitación. |
| `FIREBASE_CRED` | `firebase/config.ts` | JSON de service account en base64 para Admin SDK. |
| `FIREBASE_DATABASE_URL` | `firebase/config.ts` | URL de DB para inicialización Admin. |
| `RESEND_API_KEY` | servicio resend | Envío de correo. |
| `INVITATION_EMAIL_FROM` | servicio resend | Remitente. |
| `GOOGLE_GENAI_USE_VERTEX`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION` | integración sugerencias/Gemini | Config Gemini/Vertex AI. |
| `PLUGIN_ADMIN_UIDS` | guard admin marketplace | UIDs admin para sync. |
| `MARKDOWN_SOURCE_DIR` | markdown docs | Fuentes markdown (coma-separadas, rutas/archivos). |
| `MARKDOWN_HTML_OUTPUT_DIR` | markdown docs | Mirror opcional de HTML generado. |
| `MARKDOWN_WATCH` | markdown docs | Activa/desactiva watcher. |
| `MARKDOWN_WATCH_DEBOUNCE_MS` | markdown docs | Debounce de eventos (ms). |
| `MARKDOWN_MAX_FILE_BYTES` | markdown docs | Tamaño máximo por archivo markdown. |
| `NODE_ENV` | middleware allowlist | Bypass en producción para allowlist beta. |

### Cliente (`client/src/core/appCore/infrastructure/firebase/firebaseConfig.ts`)
| Variable | Propósito |
|---|---|
| `CLIENT_FIREBASE_API_KEY` | Config Firebase web. |
| `CLIENT_FIREBASE_AUTH_DOMAIN` | Config Firebase web. |
| `CLIENT_FIREBASE_PROJECT_ID` | Config Firebase web. |
| `CLIENT_FIREBASE_STORAGE_BUCKET` | Config Firebase web. |
| `CLIENT_FIREBASE_MESSAGING_SENDER_ID` | Config Firebase web. |
| `CLIENT_FIREBASE_APP_ID` | Config Firebase web. |
| `CLIENT_FIREBASE_MEASUREMENT_ID` | Config de analytics (init perezosa). |

## Comandos / puntos operativos
| Ámbito | Comando | Fuente |
|---|---|---|
| Dev raíz | `pnpm dev` | `package.json` raíz |
| Build raíz | `pnpm build` | `package.json` raíz |
| Test raíz | `pnpm test` | `package.json` raíz |
| Dev backend | `pnpm --filter backend dev` | `backend/package.json` |
| Build/start backend | `pnpm --filter backend build` / `pnpm --filter backend start` | `backend/package.json` |
| Tests backend | `pnpm --filter backend test` | `backend/package.json` |
| Dev/build/preview cliente | `pnpm --filter client dev|build|preview` | `client/package.json` |
| Lint/test cliente | `pnpm --filter client lint|test` | `client/package.json` |