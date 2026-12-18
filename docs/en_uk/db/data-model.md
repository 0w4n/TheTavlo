[English](../../en_uk/db/data-model.md) | [Español](../../es_es/db/data-model.md)

# Data model

## Purpose and scope
This document describes the **actual conceptual and logical data model** used by TheTavlo, grounded in the source code. TheTavlo does **not** use a SQL database; persistence is implemented on **Firebase/Firestore** (client SDK + backend Firebase Admin SDK). The model below therefore documents Firestore collections, document identities, embedded structures, and relationships as implemented.

Primary evidence: `backend/src/firebase/firebase.rules`, `backend/src/trpc/root.router.ts`, feature routers under `backend/src/features/*`, `backend/src/features/plugins/infrastructure/pluginStore.firestore.ts`, `backend/src/features/panels/panelTemplates.service.ts`, `client/src/features/*/infrastructure/*.firebase.ts`, and `client/src/core/appCore/infrastructure/firebase/firebaseConfig.ts`.

## Domain glossary
- **User / Guest**: Firebase Auth identity. The code models account scope as `users` or `guests` (`AccountType`) and stores data under `{accountType}/{uid}/...`.
- **Panel**: A workspace node. Panels can form a hierarchy (`parentId` reference) and can be shared.
- **Widget**: A panel child document representing a UI block/instance. Plugin widgets use `type = plugin:<pluginId>/<widgetKey>`.
- **Shared panel access**: An invitation/share record (`shared/{invitationId}`) plus per-user state (`invitedUsers` subcollection) and a denormalised index (`sharedPanelIndex/{uid}/panels/{panelId}`) used for fast access checks.
- **Role**: Sharing role is `owner`, `editor`, or `viewer` (owner is implicit by ownership/path; editor/viewer stored in share/index records).
- **Plugin (marketplace/dev)**: Marketplace catalogue/release/install records plus local dev plugin registrations (`users/{uid}/devPlugins/{pluginId}`).
- **Rise session**: Per-user, per-day digest/decision state stored under `riseSessions/{YYYY-MM-DD}`.

## Entity map (logical)

```mermaid
erDiagram
    AUTH_USER ||--o| USER_PROFILE : "users/{uid}"
    AUTH_USER ||--o| GUEST_PROFILE : "guests/{uid}"
    USER_PROFILE ||--o{ PANEL : owns
    GUEST_PROFILE ||--o{ PANEL : owns
    PANEL ||--o{ PANEL : "parentId ref"
    PANEL ||--o{ WIDGET : contains
    PANEL ||--o{ TASK : contains
    PANEL ||--o{ EVENT : contains
    PANEL ||--o{ DIRTY_NOTE : contains
    PANEL ||--o| SCHEDULE : has
    PANEL ||--o{ COOKING_BOOK : contains
    PANEL ||--o{ PANEL_PLUGIN_DB : "pluginDb (backend-only)"
    SCHEDULE ||--o{ SCHEDULE_SUBJECT : has
    SCHEDULE ||--o{ SCHEDULE_SLOT_VERSION : has
    SCHEDULE ||--o{ SCHEDULE_EXCEPTION : has
    SCHEDULE ||--o{ SCHEDULE_ATTENDANCE : has
    COOKING_BOOK ||--o{ COOKING_RECIPE : has
    WIDGET ||--o| WIDGET_PLUGIN_DATA : "pluginData/state"
    WIDGET ||--o{ WIDGET_PLUGIN_DB : "pluginDb (backend-only)"

    PANEL ||--o{ SHARE_INVITATION : "sharedWith/targetRef"
    SHARE_INVITATION ||--o{ INVITED_USER : tracks
    AUTH_USER ||--o{ SHARED_PANEL_INDEX : "sharedPanelIndex/{uid}/panels/{panelId}"

    USER_PROFILE ||--o{ INSTALLED_PLUGIN : installs
    GUEST_PROFILE ||--o{ INSTALLED_PLUGIN : "path exists in store model"
    USER_PROFILE ||--o{ DEV_PLUGIN : "dev-only local plugins"
    PLUGIN_CATALOG_ENTRY ||--o{ PLUGIN_RELEASE : "latest/versions"

    USER_PROFILE ||--o{ RISE_SESSION : has
    GUEST_PROFILE ||--o{ RISE_SESSION : has
    RISE_SESSION ||--o{ RISE_DECISION : records

    USER_PROFILE ||--o{ PANEL_TEMPLATE : owns
    GUEST_PROFILE ||--o{ PANEL_TEMPLATE : owns
```

## Entity details

### Identity and account scope
| Entity | Storage identity | Notes |
|---|---|---|
| Auth user | Firebase Auth UID/token (`ctx.user.uid`, `email`, `isAnonymous`) | Backend derives session from `Authorization: Bearer <idToken>`. `isDev` is read from `users/{uid}.isDev` (default `false` on missing/error). |
| User profile doc | `users/{uid}` | Firestore rules allow owner read/write. Backend reads `isDev`; client also reads profile/auth state. |
| Guest profile/doc scope | `guests/{uid}` | Guest ownership is used by path (`ownerAccountType = guests`) and rules for guest panel subtrees. |

### Panel domain
| Entity | Storage identity | Key fields (observed) | Notes |
|---|---|---|---|
| Panel | `{users\|guests}/{ownerId}/panels/{panelId}` | `name`, `color`, `icon`, `parentId` (Firestore ref or null), `sharedWith` (ref or null), `isArchived` (optional), `createdAt`, `updatedAt` | `panels.router.ts` serialises refs/timestamps to path/ISO. `role` is derived (`owner` or index role). |
| Widget | `{owner}/panels/{panelId}/widgets/{widgetId}` | Arbitrary widget payload (`data` passed through), `type` used by plugin runtime, `createdAt`, `updatedAt` | Plugin instances are panel widgets whose type starts with `plugin:` (`pluginWidgetType`). |
| Task | `{owner}/panels/{panelId}/tasks/{taskId}` | Payload passed through; includes `updatedAt/createdAt`; migration also copies `userId/migratedFrom/migratedAt` in legacy migration flow | Access controlled by panel ownership/share role. |
| Event | `{owner}/panels/{panelId}/event/{eventId}` | Payload passed through; queries filter `type == "exam"` and future `makeAt` | Collection name is singular (`event`) in code/rules. |
| Dirty note | `{owner}/panels/{panelId}/dirtyNote/{dirtyNoteId}` | `title` (required, trimmed, max 100), `content` (required string, max 200000), `status` (`sucio\|en progreso\|final`), timestamps | Server validates fields/sizes; content is Markdown rendered by client. |
| Schedule | `{owner}/panels/{panelId}/schedule/{scheduleId}` | Schedule payload (`createdAt`, `updatedAt`) | One schedule per panel is enforced by router (`create` rejects if one exists). |
| Schedule subject | `.../schedule/{scheduleId}/subjects/{subjectId}` | Subject payload, `isArchived`, timestamps | Archived via update (`isArchived: true`). |
| Schedule slot version | `.../schedule/{scheduleId}/slotVersions/{slotId}` | Slot payload, `status` (`active/superseded`), `supersedes`, `validToWeek`, `editReason`, `createdAt` | Slot changes applied by transaction (`applyClassSlotChangePlan`). |
| Schedule exception | `.../schedule/{scheduleId}/exceptions/{exceptionId}` | Exception payload, `status`, `supersedes`, `createdAt` | Created by change-plan exception branch. |
| Schedule attendance | `.../schedule/{scheduleId}/attendance/{attendanceId}` | Attendance payload + `date`, `slotGroupId`, timestamps | ID is deterministic: `${slotGroupId}_${YYYY-MM-DD}`. |
| Cooking book | `{owner}/panels/{panelId}/cookingBook/{bookId}` | Book payload, timestamps | Nested recipe subcollection. |
| Cooking recipe | `.../cookingBook/{bookId}/cookingRecipe/{recipeId}` | Recipe payload, timestamps | CRUD via `cookingBook.router.ts`. |
| Panel template | `{owner}/panelTemplates/{templateId}` | `name`, `category`, `description`, `color`, `icon`, `widgets[]` (embedded), `sourcePanelId`, timestamps | Template doc ID is hash of normalised `category::name` for atomic uniqueness; embedded widget IDs are regenerated on clone/instantiation. |

### Sharing and invitation domain
| Entity | Storage identity | Key fields (observed) | Notes |
|---|---|---|---|
| Share invitation | `shared/{invitationId}` | `type=share`, `objType=panel`, `mode` (`users`/`link`), `role`, `targetRef` (panel doc ref), `token`, `createdBy`, `lastUpdatedBy`, `invitedEmail?`, timestamps, `expiresAt` | Public link is idempotent per target+mode=link. |
| Invited user record | `shared/{invitationId}/invitedUsers/{userIdOrPendingEmailId}` | `userId`, `email`, `status` (`pending/accepted/rejected`), `role`, `statusUpdatedAt`, timestamps | Pending-by-email ID is `pending:<lowercase-email>`. |
| Shared panel index | `sharedPanelIndex/{uid}/panels/{panelId}` | `panelId`, `ownerId`, `ownerAccountType`, `role`, `invitationId`, `status`, `updatedAt` | Used by backend access checks and panel listing/role resolution. |

### Plugin domain
| Entity | Storage identity | Key fields (observed) | Notes |
|---|---|---|---|
| Plugin catalogue entry | `pluginCatalog/{pluginId}` | `id`, `repo`, `tier`, `listed`, `latestVersion?`, `updatedAt` | Marketplace catalog; admin/sync managed. |
| Plugin release | `pluginReleases/{pluginId}__{version}` | `pluginId`, `version`, `status`, `manifest`, `bundleUrls`, `integrity`, timestamps | Release IDs are deterministic; store uses `create()` semantics for releases. |
| Installed plugin | `{users\|guests}/{ownerId}/installedPlugins/{pluginId}` | `pluginId`, `version`, `grantedPermissions`, `installedAt` | Resolved for panel owner at runtime. |
| Dev plugin | `users/{uid}/devPlugins/{pluginId}` | `manifest`, `source{kind,url}`, `enabled`, `status`, `lastError`, `lastValidatedAt/lastLoadedAt`, timestamps, `origin=local-dev` | Owner-only, `isDev` gated, loopback URL validation. |
| Plugin instance state | `{owner}/panels/{panelId}/widgets/{widgetId}/pluginData/state` | `data` (object), `updatedAt` | 64KB JSON size limit on patch. |
| Plugin DB docs | `.../widgets/{widgetId}/pluginDb/{...}` or `.../panels/{panelId}/pluginDb/{...}` | Backend-managed plugin data | Explicitly denied to client by Firestore rules. |

### Rise domain
| Entity | Storage identity | Key fields (observed) | Notes |
|---|---|---|---|
| Rise session | `{users\|guests}/{uid}/riseSessions/{YYYY-MM-DD}` | Session document (date-keyed) | Backend-only access (Admin SDK). |
| Rise decision | `.../riseSessions/{dateKey}/decisions/{decisionId}` | `kind` (`postpone_task`/`reschedule_workday`), `answer` (`yes`/`no`), `effect`, metadata | Decision IDs are deterministic (`postpone_<panelId>_<taskId>` or `workday[_<rootPanelId>]`). |

## Relationships and lifecycle states
- **Panel hierarchy**: `parentId` references another panel document; root/home panel resolution is handled by client panel services/loaders.
- **Sharing lifecycle**: invitation created (`pending`) -> accepted/rejected (`respond`) -> `sharedPanelIndex` upsert/delete; access checks accept `accepted|active` index statuses.
- **Widget/plugin lifecycle**: widget type identifies plugin instance; runtime resolves installed/dev plugins for the panel owner; runtime state stored per widget instance.
- **Schedule slot lifecycle**: `active` slot version may be superseded by transactional change plan (`status=superseded`, `validToWeek` set).
- **Rise decision lifecycle**: one decision per date/kind/target; `answer` is constrained to `yes|no`.

## Observed gaps / non-SQL notes
- No SQL schema, foreign-key constraints, or SQL migrations exist; relationships are application-level (document paths, refs, IDs).
- Some collections are referenced by code but not explicitly modelled in Firestore rules (e.g. `schedule`, `cookingBook`, `panelTemplates`, `sharedPanelIndex`, `allowed_beta_users`, `users/{uid}/devPlugins`); see `schema.md` and `rsl-plts.md`.
- Legacy/mixed naming exists (`event` singular collection, migration router handling old `exams/boards` guest collections). This is documented as observed behaviour, not normalised.