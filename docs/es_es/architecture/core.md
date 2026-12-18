[English](../../en_uk/architecture/core.md) | [Español](../../es_es/architecture/core.md)

# Arquitectura (núcleo)

## Visión general del sistema
TheTavlo es un monorepo pnpm con dos aplicaciones en ejecución:
- **Cliente** (`client/`): SPA en React 18 + Vite. Gestiona UI, routing, bootstrap local de tema, autenticación Firebase en cliente y composición de features/servicios.
- **Backend** (`backend/`): servidor API con Express 5 + tRPC 11 (Node ESM). Gestiona operaciones de negocio autenticadas, acceso a Firestore con Admin SDK, invitaciones/correo, APIs de marketplace/runtime de plugins, sugerencias de emojis con IA y digest/decisiones de Rise.

La persistencia y la identidad se apoyan en **Firebase** (Auth + Firestore). El backend usa Firebase Admin SDK; el cliente usa Firebase Web SDK.

## Diagrama de componentes de alto nivel

```mermaid
flowchart LR
    U[Usuario en navegador] -->|/app/* SPA| C[Cliente\nReact + Vite]
    C -->|Firebase Auth SDK| FA[Firebase Auth]
    C -->|Firestore SDK\n(repos de panel/widget/tarea/etc.)| FS[(Firestore)]
    C -->|tRPC HTTP /api/trpc| B[Backend\nExpress + tRPC]
    C -->|REST legacy /api/v1| B

    B -->|verifyIdToken / Admin SDK| FA
    B -->|Lectura/escritura Admin SDK| FS
    B -->|API Resend| R[Resend email]
    B -->|@google/genai| G[Gemini API]
    B -->|Ficheros estáticos/legales| U

    subgraph Repo[Monorepo]
      C
      B
      D[docs/]
    end
```

## Flujos principales de petición/datos

### 1) Arranque de app y routing
```mermaid
flowchart TD
    A[El navegador carga /] --> B{Ruta}
    B -->|/ o landing| L[LandingPage lazy]
    B -->|legacy /login,/home,/invitation,/shared| R[Redirección a /app + ruta]
    B -->|/app/*| APP[AuthenticatedApp lazy]
    APP --> T[bootstrapTheme + carga tokens CSS]
    APP --> P[AuthProvider + límite ThemeProvider]
    P --> RT[RouterProvider basename=/app]
    RT --> PR[ProtectedLayout]
    PR -->|autenticado| AL[AuthenticatedLayout + Providers + Outlet]
```

### 2) Petición tRPC en backend
```mermaid
sequenceDiagram
    participant C as Cliente
    participant E as Express /api/trpc
    participant X as Contexto tRPC
    participant F as Firebase Admin
    participant R as Router de feature

    C->>E: Petición HTTP + Bearer ID token
    E->>X: createContext(req)
    X->>F: verifyIdToken(idToken)
    X->>F: lee users/{uid}.isDev (opcional)
    X-->>E: ctx {user|null, db, appCheckToken}
    E->>R: procedure(input)
    R->>F: Lectura/escritura Firestore Admin
    R-->>C: Resultado JSON-safe / TRPCError
```

### 3) Flujo de compartición/invitación (simplificado)
```mermaid
flowchart TD
    O[Owner/editor] --> I[invitations.inviteByEmail/createPublicLink]
    I --> S[(shared/{invitationId})]
    I --> IU[(invitedUsers/*)]
    I --> IDX[(sharedPanelIndex/{uid}/panels/{panelId})]
    I --> M[Correo Resend]
    V[Visitante] --> RA[invitations.resolveAccess público]
    RA -->|privada + sin sesión| LOGIN[Login cliente + returnTo]
    RA -->|aceptada/pública| SP[/shared/:ownerAccountType/:ownerId/:panelId/]
    V --> RESP[invitations.respond protegido]
    RESP --> IU
    RESP --> IDX
```

## Stack tecnológico
| Área | Tecnología | Evidencia |
|---|---|---|
| Monorepo | pnpm workspaces | `package.json`, `pnpm-workspace.yaml` |
| Frontend | React 18, React Router 7, Vite 6, TypeScript | `client/package.json`, `client/src/main.tsx`, `client/src/core/routing/*` |
| UI/estilos | CSS tokens, ThemeProvider/bootstrap, Tabler icons, componentes en `client/src/components` | `client/src/styles/*`, `client/src/shared/themes/*` |
| Backend | Node.js ESM, Express 5, tRPC 11, TypeScript | `backend/package.json`, `backend/src/index.ts`, `backend/src/trpc/*` |
| Datos/auth | Firebase Auth + Firestore (Web SDK cliente, Admin SDK backend) | `client/src/core/appCore/infrastructure/firebase/firebaseConfig.ts`, `backend/src/firebase/config.ts` |
| Email | Resend | `backend/src/services/resend.ts`, router de invitaciones |
| IA | Google GenAI (`@google/genai`) | uso en router de sugerencias |
| Tests | Vitest (cliente), Node test runner + tsx (backend) | scripts de paquetes |

## Topología de ejecución/despliegue
- **Desarrollo local**: `pnpm dev` ejecuta cliente y backend en paralelo.
- **Backend local por defecto**: `HOST_NAME:PORT` por entorno (`localhost:8080` por defecto en código); Docker Compose mapea `3000:3000`.
- **Cliente local por defecto**: servidor de desarrollo Vite (habitualmente 5173; CORS lo permite por defecto).
- **Docker Compose**: dos servicios (`backend`, `client`) con `depends_on`.
- **Cloud Build / Cloud Run**: construye y despliega dos imágenes (`backend-service`, `client-service`) en `europe-west1`, con `--allow-unauthenticated` a nivel de servicio Cloud Run (la auth de aplicación se sigue aplicando en tRPC/app).

## Aspectos transversales
- **Autenticación**: ID token de Firebase en `Authorization: Bearer ...` para contexto tRPC; el cliente también usa estado de Firebase Auth.
- **Autorización**: reglas Firestore + checks backend (owner/editor/viewer/sharedPanelIndex/isDev/admin UID). Ver `../db/rsl-plts.md`.
- **Consistencia de datos**: escrituras Admin Firestore, transacciones para franjas de horario, IDs deterministas en algunos registros.
- **Extensibilidad**: manifiesto/runtime/catálogo/dev de plugins; sistema de temas por tokens/bootstrap/config.
- **Compatibilidad/legacy**: redirección a basename `/app`, router legacy `/api/v1`, colecciones legacy en migración de invitado.

## Documentación de desarrollo (Markdown -> HTML)

- **Fuentes:** fuentes markdown configurables (`MARKDOWN_SOURCE_DIR`), por defecto la documentación de desarrollo del repo (`docs/`, `client/docs`/`backend/docs` opcionales y `DEVELOPERS.md`). Las fuentes configuradas inexistentes se omiten.
- **Servicio backend:** `backend/src/features/markdown/*` escanea al iniciar, observa cambios de alta/modificación/borrado/renombrado (con debounce), convierte Markdown GFM con frontmatter tolerante, sanitiza el HTML en servidor y mantiene caché en memoria (mirror opcional a disco con `MARKDOWN_HTML_OUTPUT_DIR`).
- **API:** procedimientos tRPC públicos `markdown.status`, `markdown.list`, `markdown.bySlug`; `markdown.resync` está protegido (dev/admin).
- **Cliente:** página pública `/developer` (fuera del router autenticado `/app`) muestra listado y detalle con HTML sanitizado.
