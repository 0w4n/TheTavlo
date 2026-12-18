[English](../../README.md) | [Español](./README.md)

# TheTavlo

TheTavlo es una aplicación web para organizar espacios de trabajo personales y compartidos ("paneles") con widgets, tareas, calendario/eventos, notas, horarios, recetarios, compartición/invitaciones y un sistema de plugins extensible. Este repositorio es un **monorepo pnpm** con un cliente React/Vite y un backend Express/tRPC respaldado por Firebase.

> **Idioma de la documentación:** el inglés (británico) es la documentación principal del repositorio. Esta carpeta `docs/es_es/` mantiene un espejo en español (España).

## Capacidades principales (implementadas)
- **Espacio de trabajo por paneles**: paneles y navegación anidada, widgets, tareas, eventos/exámenes, notas sucias (DirtyNote), horarios y recetarios.
- **Compartición e invitaciones**: invitación por correo, enlace público, resolución de acceso por token, flujo aceptar/rechazar y roles owner/editor/viewer.
- **Autenticación/migración**: sesiones basadas en Firebase Auth (incluido soporte de contexto anónimo en backend) y endpoint de migración de invitado a usuario.
- **Sistema de plugins**: catálogo/instalación/sync de marketplace, resolución runtime en sandbox y plugins locales de desarrollo (bundles loopback) para usuarios `isDev`.
- **Temas**: temas con tokens estilo MD3, modos claro/oscuro/sistema, niveles de contraste, presets/colores personalizados y preferencias persistidas.
- **Rise**: digest diario y captura de decisiones sí/no sobre trabajo pendiente.

## Estructura del repositorio
```text
.
├── client/                 # SPA React 18 + Vite + TypeScript
├── backend/                # Express 5 + tRPC 11 + Firebase Admin (Node ESM)
├── docs/
│   ├── en_uk/              # Documentación en inglés (británico)
│   └── es_es/              # Espejo de documentación en español (España)
├── docker-compose.yml      # Composición local de contenedores (backend + client)
├── cloudbuild.yaml         # Pipeline de despliegue Cloud Build / Cloud Run
└── pnpm-workspace.yaml
```

## Arquitectura (vista rápida)
- **Cliente**: `client/src/main.tsx` inicializa el tema y monta la app; el routing usa React Router con basename `/app` (`client/src/core/routing/*`).
- **Backend**: `backend/src/index.ts` expone `/api/v1` (REST legacy), `/api/trpc` (tRPC) y rutas estáticas/legales.
- **Datos/auth**: Firebase Auth + Firestore. El backend usa Admin SDK (`backend/src/firebase/config.ts`); el cliente usa Firebase Web SDK (`client/src/core/appCore/infrastructure/firebase/firebaseConfig.ts`).
- **Integraciones**: Resend (correos de invitación), Google GenAI (sugerencias de emojis).

Documentación detallada:
- [`docs/es_es/architecture/core.md`](./architecture/core.md)
- [`docs/es_es/architecture/entries.md`](./architecture/entries.md)
- [`docs/es_es/sys/core.md`](./sys/core.md)
- [`docs/es_es/db/data-model.md`](./db/data-model.md)

## Requisitos previos
- Node.js (compatible con las dependencias del proyecto)
- pnpm
- Un proyecto Firebase (Auth + Firestore) y credenciales de service account para el backend
- (Opcional) API key de Resend para correos de invitación
- (Opcional) configuración de Google GenAI / Vertex AI para sugerencias de emojis

## Configuración

### 1) Instalar dependencias
```bash
pnpm install
```

### 2) Configurar entorno del backend
Copia `backend/example.env` a `backend/.env` y completa los valores necesarios.

Variables usadas por código:
- `PORT` / `HOST_NAME` / `CLIENT_ORIGIN`
- `APP_BASE_URL`
- `FIREBASE_CRED` (JSON de service account codificado en base64)
- `FIREBASE_DATABASE_URL`
- `RESEND_API_KEY`, `INVITATION_EMAIL_FROM`
- `GOOGLE_GENAI_USE_VERTEX`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`
- `PLUGIN_ADMIN_UIDS` (UIDs separados por comas para sync admin de plugins)
- `NODE_ENV`

### 3) Configurar entorno del cliente
El cliente lee la configuración Firebase desde variables Vite en `client/src/core/appCore/infrastructure/firebase/firebaseConfig.ts`:
- `CLIENT_FIREBASE_API_KEY`
- `CLIENT_FIREBASE_AUTH_DOMAIN`
- `CLIENT_FIREBASE_PROJECT_ID`
- `CLIENT_FIREBASE_STORAGE_BUCKET`
- `CLIENT_FIREBASE_MESSAGING_SENDER_ID`
- `CLIENT_FIREBASE_APP_ID`
- `CLIENT_FIREBASE_MEASUREMENT_ID`

## Ejecutar / compilar / probar

### Desarrollo
```bash
pnpm dev
```
Ejecuta cliente y backend en paralelo (`pnpm --parallel --filter client --filter backend dev`).

### Build
```bash
pnpm build
```

### Tests
```bash
pnpm test
```

Comandos útiles por paquete:
```bash
pnpm --filter backend dev
pnpm --filter backend typecheck
pnpm --filter backend test
pnpm --filter client dev
pnpm --filter client lint
pnpm --filter client test
pnpm --filter client build
```

## Docker / despliegue
- `docker-compose.yml` construye y levanta `backend` (puerto 3000) y `client` (puerto 8080).
- `cloudbuild.yaml` construye/publica imágenes en Artifact Registry y despliega ambos servicios en Cloud Run (`europe-west1`).

## Documentación
- Español (España): [`docs/es_es/`](./)
  - DB: [modelo de datos](./db/data-model.md), [esquema](./db/schema.md), [migraciones](./db/migrations.md), [RSL/políticas](./db/rsl-plts.md)
  - Sistema: [núcleo](./sys/core.md), [plugins](./sys/plugins.md), [temas](./sys/themes.md)
  - Arquitectura: [núcleo](./architecture/core.md), [puntos de entrada](./architecture/entries.md)
- Inglés (británico): [`docs/en_uk/`](../en_uk/) (fuente principal)
- Guía de contribución: [CONTRIBUTING.md](./CONTRIBUTING.md) / [English](../../CONTRIBUTING.md)

## Notas
- Firestore es la capa de persistencia activa (no hay esquema SQL ni framework de migraciones SQL en este repo).
- Existen rutas/compatibilidades legacy (p. ej. `/api/v1` ping/user echo, nombres de colecciones legacy en migración de invitado). Están documentadas en `docs/`.