[English](../../en_uk/db/migrations.md) | [Español](../../es_es/db/migrations.md)

# Migrations

## Scope
This project does **not** use SQL migrations (no Prisma/TypeORM/Knex/Supabase migration files were found). “Migration” in TheTavlo currently means:
1. **Product data migration** from guest data to an authenticated user account (implemented in code).
2. **Schema/data evolution** in Firestore, managed manually through code, rules, and operational changes.

## Actual migration mechanism (implemented)

### Guest -> user data migration (`backend/src/features/invitations/migration.router.ts`)
Mounted as `trpc.migration.*` (`root.router.ts`).

#### Procedures
| Procedure | Type | Input | Behaviour |
|---|---|---|---|
| `migration.checkExistingData` | protected query | `{ userId }` | Rejects if `userId !== ctx.user.uid`. Checks `users/{userId}/{collection}` for any of `tasks, events, exams, boards` (limit 1 each). Returns `true` if any exists. |
| `migration.migrate` | protected mutation | `{ sourceGuestId, targetUserId, strategy }` | Rejects if target is not authenticated user. Reads guest collections and migrates with a Firestore batch. |

#### Strategies
- `move`: copy each doc to `users/{targetUserId}/{collection}/{sameId}` with `merge: true`, then delete guest doc.
- `merge`: copy each doc to a **new** target doc ID, with `merge: true`, then delete guest doc.
- `keep-separate`: delete guest docs without copying (the code path deletes in all strategies; for `keep-separate` it skips copy and deletes source).

#### Data written during copy
Copied documents are enriched with:
- `userId = targetUserId`
- `migratedFrom = sourceGuestId`
- `migratedAt = new Date()`

#### Response
Returns `{ success: true, newUserId, itemsMigrated }` where `itemsMigrated` is the total number of guest docs seen across the scanned collections.

### Important observed limitations
- The router scans legacy root collections under `guests/{guestId}/tasks|events|exams|boards` (not panel-scoped `panels/*/tasks` etc.). This must be treated as current implementation behaviour.
- No rollback procedure is implemented for this migration.
- Batch writes are subject to Firestore batch limits (not explicitly chunked in code).
- The operation is authenticated but has no additional idempotency key.

## Firestore schema evolution (current practice)

Because Firestore is schemaless at DB level, schema changes are code-led. Evidence in code shows these patterns:
- **Tolerant readers/serialisers**: backend converts `Timestamp`/`Date`/refs to JSON-safe values; Rise reads dates from Timestamp/Date/ISO.
- **Defaulting/optional fields**: e.g. `isDev` defaults to `false`; template fields defaulted when missing.
- **Rule evolution**: Firestore rules are versioned in `backend/src/firebase/firebase.rules` (client access rules + backend-only denies).
- **Deterministic IDs for idempotency/uniqueness** in some domains: template doc ID hash, attendance key, plugin release key.

### Recommended evolution workflow (based on observed architecture)
1. **Classify the change** (additive field, rename/removal, access-rule change, data backfill, migration-script change).
2. **Update code first for compatibility**:
   - readers accept old + new shapes;
   - writers emit the new shape;
   - serializers remain JSON-safe.
3. **Update Firestore rules** in `backend/src/firebase/firebase.rules` when access paths change.
4. **Apply data backfill** (manual script/admin task) only if required; there is no in-repo backfill runner.
5. **Deploy backend/client in safe order** (backend tolerant before client reliance, or coordinated deploy).
6. **Verify** with real collection paths and role scenarios (owner/editor/viewer/guest/dev).

## Rollback / recovery
There is no automated rollback framework. Practical rollback options are:
- **Code rollback**: redeploy previous backend/client version (safe when changes were additive).
- **Rule rollback**: restore previous `firebase.rules`.
- **Data recovery**: manual Firestore restore/export or corrective script. For guest migration, no automatic inverse operation exists; recovery would require manual reconstruction from backups/logs.

## Operational checklist
- Confirm target Firebase project and credentials (`FIREBASE_CRED`, `FIREBASE_DATABASE_URL`).
- Review Firestore rule impact before deploy.
- For guest migration changes, test `move`, `merge`, and `keep-separate` with representative guest data.
- For schema changes, verify old documents still load (Timestamp/ISO/ref variants where relevant).
- Document any manual admin steps in the PR/release notes (this repo has no automated migration runner).