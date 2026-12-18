[English](./README.md) | [Español](./docs/es_es/README.md)

# TheTavlo

TheTavlo is a web application for organising personal and shared workspaces ("panels") with widgets, tasks, calendar/events, notes, schedules, cooking books, sharing/invitations, and an extensible plugin system. This repository is a **pnpm monorepo** containing a React/Vite client and an Express/tRPC backend backed by Firebase.

> **Documentation language:** English (British) is the primary documentation in this repository. A Spanish (Spain) mirror is available under [`docs/es_es/`](this).

## Key capabilities (implemented)
- **Panel-based workspace**: panels and nested panel navigation, widgets, tasks, events/exams, dirty notes, schedules, cooking books.
- **Sharing and invitations**: invite by email, public link, token-based access resolution, accept/reject flow, owner/editor/viewer roles.
- **Authentication/migration**: Firebase Auth based sessions (including anonymous flow support in backend context) and guest-to-user migration endpoint.
- **Plugin system**: marketplace catalog/install/sync, sandboxed runtime resolution, per-owner dev plugins (local loopback bundles) for `isDev` users.
- **Theming**: MD3-style token themes with light/dark/system modes, contrast levels, presets/custom colours, and persisted preferences.
- **Rise**: daily digest and yes/no decision capture for pending work.

## Repository layout
```text
.
├── client/                 # React 18 + Vite + TypeScript SPA
├── backend/                # Express 5 + tRPC 11 + Firebase Admin (Node ESM)
├── docs/
│   ├── en_uk/              # English (British) documentation
│   └── es_es/              # Spanish (Spain) documentation mirror
├── docker-compose.yml      # Local container composition (backend + client)
├── cloudbuild.yaml         # Cloud Build / Cloud Run deployment pipeline
└── pnpm-workspace.yaml
```

## Architecture (quick view)
- **Client**: `client/src/main.tsx` bootstraps theme and mounts the app; routing uses React Router with `/app` basename (`client/src/core/routing/*`).
- **Backend**: `backend/src/index.ts` exposes `/api/v1` (legacy REST), `/api/trpc` (tRPC), and static/legal routes.
- **Data/auth**: Firebase Auth + Firestore. Backend uses Admin SDK (`backend/src/firebase/config.ts`); client uses Firebase Web SDK (`client/src/core/appCore/infrastructure/firebase/firebaseConfig.ts`).
- **Integrations**: Resend (invitation emails), Google GenAI (emoji suggestions).

See detailed docs:
- [`docs/en_uk/architecture/core.md`](./docs/en_uk/architecture/core.md)
- [`docs/en_uk/architecture/entries.md`](./docs/en_uk/architecture/entries.md)
- [`docs/en_uk/sys/core.md`](./docs/en_uk/sys/core.md)
- [`docs/en_uk/db/data-model.md`](./docs/en_uk/db/data-model.md)

## Prerequisites
- Node.js (compatible with the project dependencies; CI/container images use modern Node)
- pnpm
- A Firebase project (Auth + Firestore) and service-account credentials for the backend
- (Optional) Resend API key for invitation emails
- (Optional) Google GenAI / Vertex AI configuration for emoji suggestions

## Setup

### 1) Install dependencies
```bash
pnpm install
```

### 2) Configure backend environment
Copy `backend/example.env` to `backend/.env` and fill the required values.

Backend variables used by code:
- `PORT` / `HOST_NAME` / `CLIENT_ORIGIN`
- `APP_BASE_URL`
- `FIREBASE_CRED` (base64-encoded service account JSON)
- `FIREBASE_DATABASE_URL`
- `RESEND_API_KEY`, `INVITATION_EMAIL_FROM`
- `GOOGLE_GENAI_USE_VERTEX`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`
- `PLUGIN_ADMIN_UIDS` (comma-separated UIDs for plugin sync admin endpoint)
- `NODE_ENV`

### 3) Configure client environment
The client reads Firebase config from Vite env vars in `client/src/core/appCore/infrastructure/firebase/firebaseConfig.ts`:
- `CLIENT_FIREBASE_API_KEY`
- `CLIENT_FIREBASE_AUTH_DOMAIN`
- `CLIENT_FIREBASE_PROJECT_ID`
- `CLIENT_FIREBASE_STORAGE_BUCKET`
- `CLIENT_FIREBASE_MESSAGING_SENDER_ID`
- `CLIENT_FIREBASE_APP_ID`
- `CLIENT_FIREBASE_MEASUREMENT_ID`

## Run / build / test

### Development
```bash
pnpm dev
```
Runs client and backend in parallel (`pnpm --parallel --filter client --filter backend dev`).

### Build
```bash
pnpm build
```

### Tests
```bash
pnpm test
```

Package-level useful commands:
```bash
pnpm --filter backend dev
pnpm --filter backend typecheck
pnpm --filter backend test
pnpm --filter client dev
pnpm --filter client lint
pnpm --filter client test
pnpm --filter client build
```

## Docker / deployment
- `docker-compose.yml` builds and runs `backend` (port 3000) and `client` (port 8080).
- `cloudbuild.yaml` builds/pushes images to Artifact Registry and deploys both services to Cloud Run (`europe-west1`).

## Developer documentation (Markdown -> HTML)

- Landing/overview: [`DEVELOPERS.md`](./DEVELOPERS.md) (served as the starting document on the developer docs page).
- Public UI route: `/developer` (list + detail view; temporary route).
- Backend source inputs (configurable): repo developer markdown docs (`docs/`, and `client/docs` / `backend/docs` when present) plus `DEVELOPERS.md`. Missing configured folders/files are skipped gracefully.
- Backend behavior: scans on startup, watches for changes (add/change/delete/rename), converts Markdown to sanitized HTML (GFM + tolerant frontmatter), and keeps an in-memory cache by default.
- Optional disk mirror: set `MARKDOWN_HTML_OUTPUT_DIR` to also write generated `.html` files (atomic writes). Default is in-memory only.
- tRPC (public read): `markdown.status`, `markdown.list`, `markdown.bySlug`. `markdown.resync` is protected (dev/admin).

Backend env vars (see `backend/example.env`): `MARKDOWN_SOURCE_DIR`, `MARKDOWN_HTML_OUTPUT_DIR`, `MARKDOWN_WATCH`, `MARKDOWN_WATCH_DEBOUNCE_MS`, `MARKDOWN_MAX_FILE_BYTES`.

## Documentation
- English (British): [`docs/en_uk/`](./docs/en_uk/)
  - DB: [data model](./docs/en_uk/db/data-model.md), [schema](./docs/en_uk/db/schema.md), [migrations](./docs/en_uk/db/migrations.md), [RSL/policies](./docs/en_uk/db/rsl-plts.md)
  - System: [core](./docs/en_uk/sys/core.md), [plugins](./docs/en_uk/sys/plugins.md), [themes](./docs/en_uk/sys/themes.md)
  - Architecture: [core](./docs/en_uk/architecture/core.md), [entries](./docs/en_uk/architecture/entries.md)
- Spanish (Spain): [`docs/es_es/`](./docs/es_es/) (mirror)
- Contribution guide: [CONTRIBUTING.md](./CONTRIBUTING.md) / [Guía de contribución](./docs/es_es/CONTRIBUTING.md)

## Notes
- Firestore is the active persistence layer (no SQL schema/migration framework in this repo).
- Some legacy/compatibility paths exist (e.g. `/api/v1` ping/user echo, legacy guest migration collection names). These are documented in the `docs/` files.