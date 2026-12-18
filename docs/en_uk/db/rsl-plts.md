[English](../../en_uk/db/rsl-plts.md) | [Español](../../es_es/db/rsl-plts.md)

# RSL / policies (access control)

## Scope
TheTavlo uses **Firestore Security Rules** plus **backend (tRPC/Firebase Admin) authorisation**. There is no SQL Row-Level Security (RLS). This document maps the requested RLS/policies view to the actual access-control implementation.

Primary evidence: `backend/src/firebase/firebase.rules`, `backend/src/trpc/context.ts`, `backend/src/trpc/trpc.ts`, `backend/src/trpc/allowlist.middleware.ts`, `backend/src/trpc/appCheck.middleware.ts`, `backend/src/features/*/*.router.ts`, `backend/src/features/plugins/app/devUser.ts` (referenced by dev router).

## Access-control layers

### 1) Firebase Auth identity (backend context)
- `createContext` reads `Authorization: Bearer <idToken>`.
- Verifies token with `adminAuth.verifyIdToken`.
- Builds `ctx.user = { uid, email, isAnonymous, isDev }`.
- `isDev` is loaded from `users/{uid}.isDev`; missing/error => `false` (fail-closed for dev privilege).
- Invalid token: verification error is thrown (request fails).
- Missing token: `user` is `null` (public procedures may still run).

### 2) tRPC procedure guards
| Guard | Behaviour | Used by |
|---|---|---|
| `publicProcedure` | No session required | `invitations.findByToken`, `invitations.resolveAccess`, `suggestions.emoji` |
| `protectedProcedure` | Requires `ctx.user`; otherwise `UNAUTHORIZED` | Most feature routers |
| `isDevAllowedMiddleware` / `protectedDevProcedure` | Beta allowlist by `allowed_beta_users/{email}.active` (skipped in production) | Defined, **not mounted** in `root.router.ts` |
| `requireAppCheckMiddleware` / `appCheckedPublicProcedure` | Verifies Firebase App Check token | Defined, **not used** by mounted routers |
| `adminProcedure` (plugins marketplace) | Requires `ctx.user.uid` in `PLUGIN_ADMIN_UIDS` env | `plugins.marketplace.sync` |
| `assertDevUser` (plugins dev) | Requires authenticated user with `isDev === true` | `plugins.dev.*` |

### 3) Firestore rules (client-side access)
Rules file: `backend/src/firebase/firebase.rules`.

Key helper/model behaviour:
- `isOwner(userId)`: authenticated UID matches path owner.
- `getShareDoc(sharedId)`: reads `shared/{sharedId}/shareDoc/data` (legacy helper path).
- `isSharedUser` / `isEditor` / `isViewer`: based on `sharedUser[request.auth.uid].status == "accepted"` and role.
- `canReadPanel` / `canWritePanel`: owner or accepted shared user (editor for write).
- `canReadPanelChild` / `canWritePanelChild`: checks parent panel doc for `sharedWith` and accepted role.

## Firestore rule summary (observed)

| Match | Read | Create/Update/Delete | Notes |
|---|---|---|---|
| `/shared/{sharedId}` | authenticated | create: authenticated | Broad authenticated access. |
| `/shared/{sharedId}/shareDoc/{docId}` | authenticated | create/delete: owner of `request.resource.data.ownerId`; update: owner or user present in `sharedUser` | Rule helper model for sharing. |
| `/users/{userId}` | owner | owner | User profile/root doc. |
| `/users/{userId}/panels/{panelId}` | owner or accepted shared user (`sharedWith != null`) | owner or editor (`canWritePanel`) | Main panel sharing rule. |
| `/users/{userId}/panels/{panelId}/widgets/{widgetId}` | owner or accepted shared user on panel | owner or editor on panel | Child rule. |
| `/users/{userId}/panels/{panelId}/tasks/{taskId}` | owner or accepted shared user on panel | owner or editor on panel | Child rule. |
| `/users/{userId}/panels/{panelId}/event/{eventId}` | owner or accepted shared user on panel | owner or editor on panel | Event collection is singular. |
| `/users/{userId}/panels/{panelId}/dirtyNote/{dirtyNoteId}` | owner or accepted shared user on panel | owner or editor on panel | Dirty note child rule. |
| `/pluginCatalog/{id=**}` | denied | denied | Backend/Admin SDK only. |
| `/pluginReleases/{id=**}` | denied | denied | Backend/Admin SDK only. |
| `/{accountType}/{uid}/installedPlugins/{id=**}` | denied | denied | Backend/Admin SDK only. |
| `/{accountType}/{uid}/riseSessions/{path=**}` | denied | denied | Backend/Admin SDK only. |
| `/{accountType}/{uid}/panels/{panelId}/widgets/{widgetId}/pluginData/{path=**}` | denied | denied | Backend/Admin SDK only. |
| `/{accountType}/{uid}/panels/{panelId}/widgets/{widgetId}/pluginDb/{path=**}` | denied | denied | Backend/Admin SDK only. |
| `/{accountType}/{uid}/panels/{panelId}/pluginDb/{path=**}` | denied | denied | Backend/Admin SDK only. |
| `/guests/{guestsId}/panels/{panelId}` | owner | owner | Guest panel. |
| `/guests/{guestsId}/panels/{panelId}/widgets/{widgetId}` | owner | owner | Guest widget. |
| `/guests/{guestsId}/panels/{panelId}/tasks/{taskId}` | owner | owner | Guest task. |
| `/guests/{guestsId}/panels/{panelId}/dirtyNote/{dirtyNoteId}` | owner | owner | Guest dirty note. |

## CRUD / access matrix (actual behaviour)

Legend: **A** = allowed, **D** = denied, **C** = conditional, **N/A** = not implemented by API/rules.

| Resource | Owner | Shared editor | Shared viewer | Invited/pending user | Unauthenticated | Dev user | Admin UID (`PLUGIN_ADMIN_UIDS`) |
|---|---|---|---:|---:|---:|---:|---:|
| Own panel (`panels.*`) | A (CRUD) | N/A (not owner path) | N/A | N/A | D | same as normal role | same as normal role |
| Shared panel metadata via index (`panels.byOwner`) | A | C read if accepted/active index | C read if accepted/active index | D until accepted | D | same | same |
| Widgets/tasks/events/dirtyNote/schedule/cookingBook on shared panel | A | C read/write (backend checks) | C read, D write | D | D | same | same |
| Share invitation create/list/manage | A owner | C (can manage sharing) | D | D | D | same | same |
| Public invitation resolve (`resolveAccess`) | A | A | A | A with token context | A with valid token | A | A |
| Invitation respond (accept/reject) | C authenticated invitee | C | C | C authenticated, non-anonymous | D | C | C |
| Marketplace list/get | A | A | A | A | D (protected) | A | A |
| Marketplace install/uninstall | C non-anonymous user | C | C | C | D | C | C |
| Marketplace sync | D | D | D | D | D | D unless admin UID | A |
| Plugins runtime forPanel/getState/patchState/db | C with panel access | C read/write by permission | C read, D write | D | D | C + dev local plugins visible only to owner dev | C |
| Dev plugin management (`plugins.dev.*`) | D unless `isDev` | D unless `isDev` | D unless `isDev` | D | D | A (`isDev=true`) | A if also `isDev` |
| Rise digest/answer | A own scope | N/A | N/A | N/A | D | A | A |
| Backend-only Firestore collections (plugin catalog/releases/installs/pluginData/pluginDb/riseSessions) | D via client rules | D | D | D | D | D via client rules (backend Admin only) | D via client rules (backend Admin only) |

## Important observations / gaps
- **Defence in depth is mixed**: some resources are backend-only in rules and only reachable through Admin SDK; others (panels/widgets/tasks/event/dirtyNote/shared) are client-accessible by rules and also exposed/validated via tRPC.
- **Rules/helper drift**: rules helpers read `shared/{sharedId}/shareDoc/data` and `sharedUser` map, while the current invitations router stores invitation docs in `shared/{invitationId}` and invited users in `invitedUsers/*` subcollection plus `sharedPanelIndex`. Documented as observed; changing behaviour requires careful code+rules migration.
- **Rule coverage gaps**: no explicit rules for `schedule`, `cookingBook`, `panelTemplates`, `sharedPanelIndex`, `allowed_beta_users`, or `users/{uid}/devPlugins`. These paths may be intended as backend-only or require rule review before client direct access.
- **Unused guards**: App Check middleware and beta allowlist middleware exist but are not wired into mounted routers.
- **Anonymous users**: can be authenticated (`isAnonymous=true`) but are blocked from invitation acceptance and plugin installation.