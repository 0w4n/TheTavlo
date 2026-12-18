[English](../../en_uk/db/schema.md) | [Español](../../es_es/db/schema.md)

# Schema

## Scope
This document describes the **actual Firestore document schema** used by TheTavlo. There are **no SQL tables/columns** in this repository. Field shapes are derived from Firestore rules, backend router validation/serialisation, and client repository usage.

## Storage model (no SQL)
- **Database**: Firebase Firestore.
- **Primary keys**: Firestore document IDs (auto IDs or deterministic IDs such as template hash, attendance key, plugin release key).
- **References**: Firestore `DocumentReference` values (stored as refs; often serialised to `.path` by backend) and plain IDs.
- **Timestamps**: Firestore `Timestamp` / Admin `Date` / ISO strings appear in code; backend serialisers normalise many responses to ISO strings or millis.
- **Validation**: mixture of Firestore rules, backend input guards (`asString/asObject/...`), router-specific validation (e.g. dirty note), and client-side TypeScript/domain logic.

## Collection inventory

| Path | Purpose | Main writers/readers | Access model (observed) |
|---|---|---|---|
| `users/{uid}` | User profile/root document (includes `isDev` flag) | Client + backend reads | Owner read/write in rules; backend Admin reads `isDev`. |
| `guests/{uid}` | Guest root scope | Client/backend by path | No explicit root rule shown except descendant rules. |
| `users/{uid}/panels/{panelId}` | User panel | Client/backend | Owner or shared read; write by owner/editor share (rules + backend checks). |
| `guests/{uid}/panels/{panelId}` | Guest panel | Client/backend | Owner-only in rules. |
| `.../panels/{panelId}/widgets/{widgetId}` | Widget instance | Client/backend | Panel access rules + backend widget checks. |
| `.../panels/{panelId}/tasks/{taskId}` | Task | Client/backend | Panel child rules + backend checks. |
| `.../panels/{panelId}/event/{eventId}` | Event/exam item | Client/backend | Panel child rules + backend checks. |
| `.../panels/{panelId}/dirtyNote/{dirtyNoteId}` | Dirty note | Client/backend | Panel child rules + backend checks. |
| `.../panels/{panelId}/schedule/{scheduleId}` | Schedule root | Backend router/client repos | No explicit rule match in `firebase.rules`; backend enforces access. |
| `.../schedule/{scheduleId}/subjects/{subjectId}` | Schedule subject | Backend router | No explicit rule match. |
| `.../schedule/{scheduleId}/slotVersions/{slotVersionId}` | Slot version | Backend router | No explicit rule match. |
| `.../schedule/{scheduleId}/exceptions/{exceptionId}` | Schedule exception | Backend router | No explicit rule match. |
| `.../schedule/{scheduleId}/attendance/{attendanceId}` | Attendance record | Backend router | No explicit rule match. |
| `.../panels/{panelId}/cookingBook/{bookId}` | Cooking book | Backend router | No explicit rule match. |
| `.../cookingBook/{bookId}/cookingRecipe/{recipeId}` | Cooking recipe | Backend router | No explicit rule match. |
| `.../panels/{panelId}/widgets/{widgetId}/pluginData/{docId}` | Plugin instance state (`state`) | Backend runtime router | Client denied by rules (`allow read, write: if false`). |
| `.../panels/{panelId}/widgets/{widgetId}/pluginDb/{path=**}` | Plugin widget DB | Backend plugin DB router | Client denied by rules. |
| `.../panels/{panelId}/pluginDb/{path=**}` | Plugin panel DB | Backend plugin DB router | Client denied by rules. |
| `{users\|guests}/{uid}/panelTemplates/{templateId}` | Panel template | Backend panelTemplates service | No explicit rule match. |
| `shared/{invitationId}` | Share invitation | Backend invitations router; rules allow client read/create | Rules: authenticated read/create. |
| `shared/{invitationId}/shareDoc/data` | Legacy/shareDoc path referenced by rules | Rules helpers read it | Rules reference exists; current invitation router uses `shared/{invitationId}` + `invitedUsers` subcollection. |
| `shared/{invitationId}/invitedUsers/{invitedUserId}` | Invited user status/role | Backend invitations router | No explicit rule match for this subcollection; access is backend-mediated. |
| `sharedPanelIndex/{uid}/panels/{panelId}` | Denormalised share index | Backend invitations/panel access checks | No explicit rule match; backend Admin reads/writes. |
| `pluginCatalog/{pluginId}` | Marketplace plugin catalog | Backend plugin store/sync | Client denied by rules. |
| `pluginReleases/{releaseId}` | Marketplace plugin release | Backend plugin store/sync | Client denied by rules. |
| `{users\|guests}/{uid}/installedPlugins/{pluginId}` | Installed plugin record | Backend plugin store | Client denied by rules. |
| `users/{uid}/devPlugins/{pluginId}` | Local dev plugin record | Backend plugin store/dev router | No explicit allow rule; backend Admin access. |
| `{users\|guests}/{uid}/riseSessions/{dateKey}` | Rise session root | Backend rise router | Client denied by rules for `riseSessions/{path=**}`. |
| `.../riseSessions/{dateKey}/decisions/{decisionId}` | Rise decision | Backend rise router | Client denied by rules. |
| `allowed_beta_users/{email}` | Beta allowlist (middleware helper) | Backend allowlist middleware | No rule shown; middleware reads by Admin SDK. Not wired in root router. |
| `schedule/{docId}` (root collection) | Global schedule suggestions data | `suggestions.schedule` query | No rule shown; backend Admin reads. |

## Document shapes (observed)

### `users/{uid}` (profile / auth-related fields)
| Field | Type | Required | Notes |
|---|---|---|---|
| `isDev` | boolean | No | Used by backend context and client dev UI. Missing/invalid treated as `false`. |
| other profile fields | various | No | May exist (client auth/profile flows), but not exhaustively enforced by backend schema. |

### Panel (`{owner}/panels/{panelId}`)
| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | response-only | Added by serializer from doc ID. |
| `name` | string | No (validated when present) | Updated/created by panel router. |
| `color` | number | No | Hue/colour index used by UI/templates. |
| `icon` | string | No | Icon identifier. |
| `parentId` | DocumentReference/path/null | No | Input accepts ID/path/null; stored as ref/null. |
| `sharedWith` | DocumentReference/path/null | No | Input accepts ID/path/null; stored as ref/null. |
| `isArchived` | boolean | No | Optional. |
| `createdAt` | Timestamp/Date (ISO in responses) | set on create | Backend sets `new Date()`. |
| `updatedAt` | Timestamp/Date (ISO in responses) | set on create/update | Backend sets `new Date()`. |

### Widget (`.../widgets/{widgetId}`)
| Field | Type | Required | Notes |
|---|---|---|---|
| `type` | string | app-defined | Plugin widgets use `plugin:<pluginId>/<widgetKey>`. |
| `layout` / config fields | object/various | app-defined | Router accepts arbitrary `data` object and stores it through. |
| `createdAt`, `updatedAt` | Date/Timestamp (ISO in responses) | set by backend | Added on create/update. |

### Task (`.../tasks/{taskId}`)
| Field | Type | Required | Notes |
|---|---|---|---|
| task payload (`data`) | object | app-defined | Passed through; not deeply validated in router. |
| `createdAt`, `updatedAt` | Date/Timestamp | set by backend | Added on create/update. |
| `userId`, `migratedFrom`, `migratedAt` | string/Date | migration-only | Added by legacy migration router when copying guest data. |

### Event (`.../event/{eventId}`)
| Field | Type | Required | Notes |
|---|---|---|---|
| event payload (`data`) | object | app-defined | Passed through. |
| `type` | string | query expects `exam` for list endpoint | `events.all` filters `type == "exam"`. |
| `makeAt` | Timestamp/Date/ISO | for exam listing | `events.all` returns future exams only. |
| `createdAt`, `updatedAt` | Date/Timestamp | set by backend | Added on create/update. |

### Dirty note (`.../dirtyNote/{dirtyNoteId}`)
| Field | Type | Required | Notes |
|---|---|---|---|
| `title` | string | required on create | Trimmed; non-empty; max 100 chars. |
| `content` | string | required on create | Markdown text; max 200000 chars. |
| `status` | enum string | required on create | `sucio`, `en progreso`, `final`. |
| `createdAt`, `updatedAt` | Date/Timestamp | set by backend | Added on create/update. |

### Schedule (`.../schedule/{scheduleId}`) and subcollections
| Entity | Field | Type | Notes |
|---|---|---|---|
| Schedule | payload (`data`) | object | Stored as-is plus timestamps. |
| Schedule | `createdAt`, `updatedAt` | Date/Timestamp | Set on create/update. |
| Subject | payload + `isArchived` | object/boolean | Archive operation sets `isArchived: true`. |
| Slot version | `status` | string | `active` or `superseded` (transactional change plan). |
| Slot version | `supersedes` | string/null | Previous version link. |
| Slot version | `validToWeek` | app-defined | Set when superseding. |
| Slot version | `editReason` | string | Defaults to `initial` on creation. |
| Exception | `status`, `supersedes` | string/null | Created by exception change-plan branch. |
| Attendance | `date` | ISO/date value | Normalised to deterministic ID key by date. |
| Attendance | `slotGroupId` | string | Used to compute attendance doc ID. |

### Cooking book / recipe
| Entity | Field | Type | Notes |
|---|---|---|---|
| Cooking book | payload (`data`), `createdAt`, `updatedAt` | object/date | CRUD in `cookingBook.router.ts`. |
| Recipe | payload (`data`), `createdAt`, `updatedAt` | object/date | Nested under book. |

### Sharing / invitations
| Entity | Field | Type | Notes |
|---|---|---|---|
| `shared/{invitationId}` | `type` | `"share"` | Constant. |
|  | `objType` | `"panel"` | Constant. |
|  | `mode` | `"users" \| "link"` | Private invite vs public link. |
|  | `role` | `"editor" \| "viewer"` | Stored/defaulted by invite flow (`link` defaults viewer). |
|  | `targetRef` | DocumentReference | Panel being shared. |
|  | `token` | string | Random base64url token; required for resolve/respond. |
|  | `createdBy`, `lastUpdatedBy` | uid string | Actor IDs. |
|  | `invitedEmail` | string | Present for email invites. |
|  | `createdAt/updatedAt/expiresAt` | Timestamp/null | `expiresAt` currently set null. |
| `invitedUsers/{id}` | `userId` | string/null | Null for pending-by-email placeholder. |
|  | `email` | string | Lowercased email for invite. |
|  | `status` | `"pending" \| "accepted" \| "rejected"` | Updated by `respond`. |
|  | `role` | `"editor" \| "viewer"` | Per-invitee role. |
| `sharedPanelIndex/{uid}/panels/{panelId}` | `panelId`, `ownerId`, `ownerAccountType`, `invitationId`, `role`, `status`, `updatedAt` | mixed | Denormalised access index used by backend checks. |

### Plugin catalogue / releases / installs / dev plugins
| Entity | Field | Type | Notes |
|---|---|---|---|
| Catalogue (`pluginCatalog/{id}`) | `id`, `repo`, `tier`, `listed`, `latestVersion?`, `updatedAt` | mixed | `tier` is `verified`/`community`. |
| Release (`pluginReleases/{id__version}`) | `pluginId`, `version`, `status`, `manifest`, `bundleUrls`, `integrity`, timestamps | mixed | `status` checked as `approved` at runtime. |
| Install (`.../installedPlugins/{pluginId}`) | `pluginId`, `version`, `grantedPermissions`, `installedAt` | mixed | Permissions are manifest permission strings. |
| Dev plugin (`users/{uid}/devPlugins/{pluginId}`) | `pluginId`, `manifest`, `source.kind`, `source.url`, `enabled`, `status`, `lastError`, timestamps, `origin` | mixed | `status`: `draft/ready/invalid/error`; origin `local-dev`. |
| Plugin state (`.../pluginData/state`) | `data`, `updatedAt` | object/string | `data` JSON-patched; max 64KB serialised. |

### Rise session / decision
| Entity | Field | Type | Notes |
|---|---|---|---|
| Session (`.../riseSessions/{YYYY-MM-DD}`) | date-keyed doc ID | string | ID validated as `YYYY-MM-DD`. |
| Decision (`.../decisions/{id}`) | `kind` | `"postpone_task" \| "reschedule_workday"` | Validated by router. |
|  | `answer` | `"yes" \| "no"` | Only two values allowed. |
|  | `effect` | object/null | e.g. postpone result or work-plan blocks. |

### Panel template (`{owner}/panelTemplates/{templateId}`)
| Field | Type | Notes |
|---|---|---|
| `name` | string | Max 50, trimmed/non-empty on create. |
| `category` | string | Max 40, default `General`. |
| `description` | string | Max 200. |
| `color` | number | Fallback hue used when missing/invalid. |
| `icon` | string | Panel icon. |
| `widgets[]` | array of embedded widget templates | Each contains `id`, `type`, `layout`, `config`, `locked`; IDs regenerated on clone/instantiation. |
| `sourcePanelId` | string | Original panel. |
| `createdAt`, `updatedAt` | Date/Timestamp | Set by service. |

## Indexes and constraints
- **No Firestore indexes file** (`firestore.indexes.json`) was found in the repository.
- **Constraints are application/rule based**: e.g. dirty note size/status checks, schedule one-per-panel guard, deterministic IDs (template hash, attendance key, release key), transaction for slot-version change plans.
- **No DB-level foreign keys**: referential integrity is handled by code and document-path conventions.

## Known schema/rule drift (observed)
- Firestore rules explicitly model panel/widget/task/event/dirtyNote and shared shareDoc helpers, but do not explicitly cover every collection used by backend features (`schedule`, `cookingBook`, `panelTemplates`, `sharedPanelIndex`, `invitedUsers`, `devPlugins`, `allowed_beta_users`, root `schedule`). Client access to backend-only plugin/rise data is explicitly denied.
- `migration.router.ts` reads legacy guest collections `tasks, events, exams, boards` at `guests/{id}/{collection}` (not panel-scoped), while the main app uses panel-scoped paths. This is an observed compatibility/migration behaviour.