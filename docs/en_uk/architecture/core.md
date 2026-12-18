[English](../../en_uk/architecture/core.md) | [Español](../../es_es/architecture/core.md)

# Architecture (core)

## System overview
TheTavlo is a pnpm monorepo with two runtime applications:
- **Client** (`client/`): React 18 + Vite SPA. Handles UI, routing, local theme bootstrap, Firebase client auth, and feature/service composition.
- **Backend** (`backend/`): Express 5 + tRPC 11 API server (Node ESM). Handles authenticated business operations, Firestore Admin access, invitations/email, plugin marketplace/runtime APIs, AI emoji suggestions, and Rise digest/decisions.

Persistence and identity are provided by **Firebase** (Auth + Firestore). The backend uses Firebase Admin SDK; the client uses Firebase Web SDK.

## High-level component diagram

```mermaid
flowchart LR
    U[User browser] -->|/app/* SPA| C[Client\nReact + Vite]
    C -->|Firebase Auth SDK| FA[Firebase Auth]
    C -->|Firestore SDK\n(panel/widget/task/etc. repos)| FS[(Firestore)]
    C -->|tRPC HTTP /api/trpc| B[Backend\nExpress + tRPC]
    C -->|Legacy REST /api/v1| B

    B -->|verifyIdToken / Admin SDK| FA
    B -->|Admin SDK read/write| FS
    B -->|Resend API| R[Resend email]
    B -->|@google/genai| G[Gemini API]
    B -->|Static/legal files| U

    subgraph Repo[Monorepo]
      C
      B
      D[docs/]
    end
```

## Core request/data flows

### 1) App bootstrap and routing
```mermaid
flowchart TD
    A[Browser loads /] --> B{Path}
    B -->|/ or landing| L[LandingPage lazy]
    B -->|legacy /login,/home,/invitation,/shared| R[Redirect to /app + path]
    B -->|/app/*| APP[AuthenticatedApp lazy]
    APP --> T[bootstrapTheme + load CSS tokens]
    APP --> P[AuthProvider + ThemeProvider boundary]
    P --> RT[RouterProvider basename=/app]
    RT --> PR[ProtectedLayout]
    PR -->|authenticated| AL[AuthenticatedLayout + Providers + Outlet]
```

### 2) Backend tRPC request
```mermaid
sequenceDiagram
    participant C as Client
    participant E as Express /api/trpc
    participant X as tRPC context
    participant F as Firebase Admin
    participant R as Feature router

    C->>E: HTTP request + Bearer ID token
    E->>X: createContext(req)
    X->>F: verifyIdToken(idToken)
    X->>F: read users/{uid}.isDev (optional)
    X-->>E: ctx {user|null, db, appCheckToken}
    E->>R: procedure(input)
    R->>F: Firestore Admin read/write
    R-->>C: JSON-safe result / TRPCError
```

### 3) Panel sharing/invitation flow (simplified)
```mermaid
flowchart TD
    O[Owner/editor] --> I[invitations.inviteByEmail/createPublicLink]
    I --> S[(shared/{invitationId})]
    I --> IU[(invitedUsers/*)]
    I --> IDX[(sharedPanelIndex/{uid}/panels/{panelId})]
    I --> M[Resend invitation email]
    V[Visitor] --> RA[invitations.resolveAccess public]
    RA -->|private + no session| LOGIN[Client login + returnTo]
    RA -->|accepted/public| SP[/shared/:ownerAccountType/:ownerId/:panelId/]
    V --> RESP[invitations.respond protected]
    RESP --> IU
    RESP --> IDX
```

## Tech stack
| Area | Technology | Evidence |
|---|---|---|
| Monorepo | pnpm workspaces | `package.json`, `pnpm-workspace.yaml` |
| Frontend | React 18, React Router 7, Vite 6, TypeScript | `client/package.json`, `client/src/main.tsx`, `client/src/core/routing/*` |
| UI/styling | CSS token files, ThemeProvider/bootstrap, Tabler icons, component library in `client/src/components` | `client/src/styles/*`, `client/src/shared/themes/*` |
| Backend | Node.js ESM, Express 5, tRPC 11, TypeScript | `backend/package.json`, `backend/src/index.ts`, `backend/src/trpc/*` |
| Data/auth | Firebase Auth + Firestore (Web SDK on client, Admin SDK on backend) | `client/src/core/appCore/infrastructure/firebase/firebaseConfig.ts`, `backend/src/firebase/config.ts` |
| Email | Resend | `backend/src/services/resend.ts`, invitations router |
| AI | Google GenAI (`@google/genai`) | `backend/src/features/suggestions/emojis/getEmoji.ts` usage via suggestions router |
| Testing | Vitest (client), Node test runner + tsx (backend) | package scripts |

## Runtime/deployment topology
- **Local dev**: `pnpm dev` runs client and backend in parallel (`pnpm --parallel --filter client --filter backend dev`).
- **Backend local default**: `HOST_NAME:PORT` from env (`localhost:8080` by default in code); Docker compose maps backend container `3000:3000`.
- **Client local default**: Vite dev server (commonly 5173; CORS default allows it).
- **Docker Compose**: two services (`backend`, `client`) with `depends_on` client->backend.
- **Cloud Build / Cloud Run**: builds and deploys two images (`backend-service`, `client-service`) to `europe-west1`, `--allow-unauthenticated` at Cloud Run service level (application auth is still handled in-app/tRPC where required).

## Cross-cutting concerns
- **Authentication**: Firebase ID token in `Authorization: Bearer ...` for tRPC context; client also uses Firebase Auth state.
- **Authorisation**: Firestore rules + backend checks (owner/editor/viewer/sharedPanelIndex/isDev/admin UID). See `docs/en_uk/db/rsl-plts.md`.
- **Data consistency**: Firestore Admin writes, transactional slot updates, deterministic IDs for some records.
- **Extensibility**: plugin manifest/runtime/catalog/dev flows; theme token/bootstrap/config system.
- **Compatibility/legacy paths**: `/app` basename redirect from old paths, `/api/v1` legacy router, migration router legacy collections.

## Developer docs (Markdown -> HTML)

- **Source inputs:** configurable markdown sources (`MARKDOWN_SOURCE_DIR`), defaulting to repo developer docs (`docs/`, optional `client/docs`/`backend/docs`, and `DEVELOPERS.md`). Missing configured sources are skipped.
- **Backend service:** `backend/src/features/markdown/*` scans on startup, watches for add/change/delete/rename (debounced), renders GFM Markdown with tolerant frontmatter, sanitizes HTML server-side, and keeps an in-memory cache (optional disk mirror via `MARKDOWN_HTML_OUTPUT_DIR`).
- **API:** public tRPC procedures `markdown.status`, `markdown.list`, `markdown.bySlug`; `markdown.resync` is protected (dev/admin).
- **Client:** public `/developer` page (outside `/app` auth router) renders the list/detail view using sanitized HTML.
