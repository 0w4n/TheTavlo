---
title: TheTavlo Developer Guide
summary: High-level overview of the TheTavlo monorepo, architecture, local development, and key systems for developers.
tags: [overview, onboarding, architecture]
order: 0
---

# TheTavlo Developer Guide

This document is the starting point for developers working on **TheTavlo**. It gives a high-level map of the monorepo, how the app runs, and where to look next.

## What TheTavlo is

TheTavlo is a web application for organising personal and shared workspaces ("panels") with widgets, tasks, calendar/events, notes, schedules, cooking books, sharing/invitations, and an extensible plugin system.

## Monorepo layout

```text
.
├── client/                 # React 18 + Vite + TypeScript SPA
├── backend/                # Express 5 + tRPC 11 + Firebase Admin (Node ESM)
├── docs/
│   ├── en_uk/              # English (British) documentation (primary)
│   └── es_es/              # Spanish (Spain) documentation mirror
├── DEVELOPERS.md           # This file (developer docs landing page)
├── docker-compose.yml      # Local container composition
├── cloudbuild.yaml         # Cloud Build / Cloud Run deployment pipeline
└── pnpm-workspace.yaml
```

## Tech stack

- **Frontend:** React 18, React Router 7, Vite 6, TypeScript, Vitest.
- **Backend:** Node.js (ESM), Express 5, tRPC 11, TypeScript, Node test runner (`tsx`).
- **Data/Auth:** Firebase Auth + Firestore (Web SDK on client, Admin SDK on backend).
- **Integrations:** Resend (invitation emails), Google GenAI (emoji suggestions).

## Local development

### Prerequisites

- Node.js (modern LTS)
- pnpm
- Firebase project (Auth + Firestore) + Admin service account credentials
- Optional: Resend API key, Google GenAI / Vertex AI config

### Install

```bash
pnpm install
```

### Configure environment

- Copy `backend/example.env` to `backend/.env` and fill required values.
- Configure client Vite env vars (`CLIENT_*`) for Firebase and API base URL.

### Run

```bash
pnpm dev
```

This runs client and backend in parallel.

Useful package commands:

```bash
pnpm --filter backend dev
pnpm --filter backend typecheck
pnpm --filter backend test
pnpm --filter client dev
pnpm --filter client test
pnpm --filter client build
```

## Architecture (high level)

- **Client** bootstraps theme and mounts the app. Public landing is served at `/`; the authenticated app lives under `/app`.
- **Backend** exposes:
  - `/api/v1` — legacy/public REST surface.
  - `/api/trpc` — main tRPC API used by the app.
- **Auth:** client gets Firebase ID token and sends `Authorization: Bearer <token>`; backend verifies it in tRPC context.
- **Data:** Firestore is the primary datastore. Backend uses Admin SDK; client also uses Firebase SDK for some flows.

## Developer documentation system

Developer markdown docs are indexed by the backend markdown service (configurable source directories, defaulting to repo docs + this file). The backend:

- scans `.md` files on startup,
- watches for add/change/delete/rename,
- converts Markdown to sanitized HTML (GFM + frontmatter),
- serves docs via public tRPC procedures (`markdown.status`, `markdown.list`, `markdown.bySlug`).

The client exposes a public developer docs page at `/developer`.

## Where to go next

- [Architecture overview](./docs/en_uk/architecture/core.md)
- [Architecture entry points](./docs/en_uk/architecture/entries.md)
- [System/core notes](./docs/en_uk/sys/core.md)
- [Plugins](./docs/en_uk/sys/plugins.md)
- [Themes](./docs/en_uk/sys/themes.md)
- [Data model](./docs/en_uk/db/data-model.md)
- [Contribution guide](./CONTRIBUTING.md)
