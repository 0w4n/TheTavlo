[English](../../CONTRIBUTING.md) | [Español](./CONTRIBUTING.md)

# Guía de contribución a TheTavlo

Gracias por contribuir. Esta guía refleja la estructura y los flujos de trabajo actuales del repositorio.

## Antes de empezar
- Lee la visión general en [`README.md`](./README.md).
- Revisa la documentación relevante en [`docs/es_es/`](./) (o la fuente principal en [`docs/en_uk/`](../en_uk/)).
- Mantén los cambios alineados con el comportamiento real del código; evita documentar o implementar funcionalidades supuestas.

## Configuración local
1. Instala dependencias:
   ```bash
   pnpm install
   ```
2. Configura el entorno del backend a partir de `backend/example.env` (crea `backend/.env`).
3. Configura las variables Vite de Firebase del cliente (`CLIENT_FIREBASE_*`) usadas por `client/src/core/appCore/infrastructure/firebase/firebaseConfig.ts`.
4. Arranca en desarrollo:
   ```bash
   pnpm dev
   ```

## Convenciones del repositorio

### Estructura del monorepo
- `client/`: SPA React + Vite.
- `backend/`: API Express + tRPC.
- `docs/`: documentación del proyecto (`en_uk` fuente, `es_es` espejo).

### Organización de código
- Prioriza la estructura por features ya existente.
- En cliente, las features suelen seguir `domain/`, `app/`, `infrastructure/`, `presentation/`.
- En backend, las features se agrupan en `backend/src/features/<feature>/` con routers/servicios/dominio/infra según necesidad.
- Reutiliza patrones existentes de validación/serialización (guards ligeros en routers backend, entidades/servicios tipados en cliente).

### Guías para cambios
- Haz cambios pequeños y enfocados.
- Preserva compatibilidad hacia atrás en formas de documentos Firestore salvo que haya migración/backfill coordinado.
- No expongas secretos (JSON de service account Firebase, API keys, tokens).
- Si cambias auth/acceso, actualiza checks backend y reglas Firestore/docs cuando aplique.

## Tests y comprobaciones
Ejecuta las comprobaciones relevantes antes de abrir una PR:

```bash
pnpm test
pnpm --filter backend typecheck
pnpm --filter backend test
pnpm --filter client lint
pnpm --filter client test
pnpm --filter client build
```

Si no puedes ejecutar alguna comprobación, indica qué no se ejecutó y por qué.

## Política de documentación
Cuando un cambio afecte al comportamiento, actualiza la documentación en el mismo cambio:

1. **Actualiza primero la documentación en inglés (británico)** en `docs/en_uk/`.
2. **Replica el cambio en español (España)** en `docs/es_es/`.
3. Actualiza [`README.md`](../../README.md) y/o [`CONTRIBUTING.md`](../../CONTRIBUTING.md) en la raíz cuando cambien onboarding/comandos/estructura.
4. Mantén el selector de idioma al inicio de cada documento.
5. Usa enlaces relativos válidos desde la ubicación del archivo.
6. Documenta explícitamente huecos, código legacy o módulos no cableados (no los presentes como features activas).

### Áreas de documentación a mantener sincronizadas
- **DB** (`docs/*/db/`): colecciones/campos Firestore, reglas/acceso, comportamiento de migración.
- **Sistema** (`docs/*/sys/`): módulos core, sistema de plugins, sistema de temas.
- **Arquitectura** (`docs/*/architecture/`): diseño runtime, puntos de entrada, rutas, env/config.

## Notas de seguridad y datos
- Las credenciales de Firebase Admin (`FIREBASE_CRED`) son sensibles; no subas valores reales.
- Tanto las reglas Firestore como la autorización backend son relevantes; revisa `backend/src/firebase/firebase.rules` y los guards tRPC en cambios de acceso.
- Plugins/dev-plugins tienen restricciones de seguridad (URLs dev solo loopback, validación de manifiesto, concesión de permisos). Mantén código y docs alineados.

## Checklist para pull requests
- [ ] Cambio acotado y explicado.
- [ ] El código sigue patrones existentes del proyecto.
- [ ] Se ejecutaron tests/checks relevantes (o se documentaron omisiones).
- [ ] No se han commiteado secretos ni artefactos locales.
- [ ] Documentación actualizada (`en_uk` + `es_es`) cuando cambia el comportamiento.
- [ ] Enlaces/selectores de idioma verificados en docs modificadas.