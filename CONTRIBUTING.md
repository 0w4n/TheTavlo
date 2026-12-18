[English](./CONTRIBUTING.md) | [Español](./docs/es_es/CONTRIBUTING.md)

# Contributing to TheTavlo

Thank you for contributing. This guide reflects the current repository structure and workflows.

## Before you start
- Read the project overview in [`README.md`](./README.md).
- Review the relevant documentation in [`docs/en_uk/`](./docs/en_uk/) (or the Spanish mirror in [`docs/es_es/`](./docs/es_es/)).
- Keep changes grounded in actual code behaviour; avoid documenting or implementing assumed features.

## Local setup
1. Install dependencies:
   ```bash
   pnpm install
   ```
2. Configure backend environment from `backend/example.env` (create `backend/.env`).
3. Configure client Firebase Vite env vars (`CLIENT_FIREBASE_*`) used by `client/src/core/appCore/infrastructure/firebase/firebaseConfig.ts`.
4. Start development:
   ```bash
   pnpm dev
   ```

## Repository conventions

### Monorepo layout
- `client/`: React + Vite SPA.
- `backend/`: Express + tRPC API.
- `docs/`: project documentation (`en_uk` source, `es_es` mirror).

### Code organisation
- Prefer the existing feature-oriented structure.
- Client features typically follow `domain/`, `app/`, `infrastructure/`, `presentation/`.
- Backend features are grouped under `backend/src/features/<feature>/` with routers/services/domain/infrastructure as needed.
- Reuse existing validation/serialisation patterns (lightweight guards in backend routers, typed entities/services in client).

### Change guidelines
- Make small, focused changes.
- Preserve backwards compatibility for Firestore document shapes unless a coordinated migration/backfill is planned.
- Do not expose secrets (Firebase service account JSON, API keys, tokens).
- For auth/access changes, update both backend checks and Firestore rules/docs when applicable.

## Tests and checks
Run relevant checks before opening a PR:

```bash
pnpm test
pnpm --filter backend typecheck
pnpm --filter backend test
pnpm --filter client lint
pnpm --filter client test
pnpm --filter client build
```

If you cannot run a check, state what was not run and why.

## Documentation policy
When code changes affect behaviour, update documentation in the same change:

1. **Update English (British) docs first** under `docs/en_uk/`.
2. **Mirror the change in Spanish (Spain)** under `docs/es_es/`.
3. Update root [`README.md`](./README.md) and/or [`CONTRIBUTING.md`](./CONTRIBUTING.md) when onboarding/commands/structure change.
4. Keep the language switcher at the top of every doc.
5. Use relative links that work from the file's location.
6. Document observed gaps/legacy/unwired code explicitly (do not present them as active features).

### Documentation areas to keep in sync
- **DB docs** (`docs/*/db/`): Firestore collections/fields, rules/access, migration behaviour.
- **System docs** (`docs/*/sys/`): core modules, plugin system, theme system.
- **Architecture docs** (`docs/*/architecture/`): runtime design, entry points, routes, env/config.

## Security and data handling notes
- Firebase Admin credentials (`FIREBASE_CRED`) are sensitive; never commit real values.
- Firestore rules and backend authorisation are both relevant; review `backend/src/firebase/firebase.rules` and tRPC guards for access changes.
- Plugin/dev-plugin features have security constraints (loopback-only dev URLs, manifest validation, permission grants). Keep docs and code aligned.

## Pull request checklist
- [ ] Change is scoped and explained.
- [ ] Code matches existing project patterns.
- [ ] Relevant tests/checks were run (or omissions documented).
- [ ] No secrets or local artefacts committed.
- [ ] Docs updated (`en_uk` + `es_es`) when behaviour changed.
- [ ] Links/switchers verified for modified docs.