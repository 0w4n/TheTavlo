[English](../../en_uk/db/migrations.md) | [Español](../../es_es/db/migrations.md)

# Migraciones

## Alcance
Este proyecto **no** utiliza migraciones SQL (no se han encontrado archivos de migración de Prisma/TypeORM/Knex/Supabase). En TheTavlo, “migración” significa actualmente:
1. **Migración de datos de producto** desde datos de invitado a una cuenta autenticada (implementada en código).
2. **Evolución de esquema/datos** en Firestore, gestionada manualmente mediante código, reglas y cambios operativos.

## Mecanismo de migración real (implementado)

### Migración de invitado a usuario (`backend/src/features/invitations/migration.router.ts`)
Expuesto como `trpc.migration.*` (`root.router.ts`).

#### Procedimientos
| Procedimiento | Tipo | Entrada | Comportamiento |
|---|---|---|---|
| `migration.checkExistingData` | query protegida | `{ userId }` | Rechaza si `userId !== ctx.user.uid`. Comprueba `users/{userId}/{collection}` para `tasks, events, exams, boards` (límite 1). Devuelve `true` si existe alguno. |
| `migration.migrate` | mutación protegida | `{ sourceGuestId, targetUserId, strategy }` | Rechaza si el destino no es el usuario autenticado. Lee colecciones del invitado y migra con un batch de Firestore. |

#### Estrategias
- `move`: copia cada documento a `users/{targetUserId}/{collection}/{sameId}` con `merge: true` y luego borra el documento de invitado.
- `merge`: copia cada documento a un **nuevo** ID en destino, con `merge: true`, y luego borra el documento de invitado.
- `keep-separate`: elimina los documentos de invitado sin copiar (la ruta de código elimina en todas las estrategias; en `keep-separate` omite la copia y borra el origen).

#### Datos escritos durante la copia
Los documentos copiados se enriquecen con:
- `userId = targetUserId`
- `migratedFrom = sourceGuestId`
- `migratedAt = new Date()`

#### Respuesta
Devuelve `{ success: true, newUserId, itemsMigrated }`, donde `itemsMigrated` es el total de documentos de invitado vistos en las colecciones escaneadas.

### Limitaciones observadas importantes
- El router escanea colecciones legacy en la raíz `guests/{guestId}/tasks|events|exams|boards` (no las rutas por panel `panels/*/tasks`, etc.). Debe tratarse como comportamiento actual.
- No hay rollback automático implementado para esta migración.
- Los batches están sujetos a límites de Firestore (no hay fragmentación explícita en código).
- La operación está autenticada, pero no usa clave de idempotencia adicional.

## Evolución de esquema en Firestore (práctica actual)

Como Firestore no impone esquema a nivel de BD, los cambios los guía el código. En el código se observan estos patrones:
- **Lectores/serializadores tolerantes**: el backend convierte `Timestamp`/`Date`/refs a valores JSON-safe; Rise lee fechas desde Timestamp/Date/ISO.
- **Valores por defecto/campos opcionales**: p. ej. `isDev` por defecto `false`; campos de plantilla con fallback.
- **Evolución de reglas**: las reglas están versionadas en `backend/src/firebase/firebase.rules`.
- **IDs deterministas** para idempotencia/unicidad en algunos dominios: hash de plantilla, clave de asistencia, clave de release de plugin.

### Flujo recomendado de evolución (según la arquitectura observada)
1. **Clasificar el cambio** (campo aditivo, renombrado/eliminación, cambio de reglas, backfill, cambio de migración).
2. **Actualizar primero el código para compatibilidad**:
   - los lectores aceptan forma antigua y nueva;
   - los escritores emiten la nueva forma;
   - los serializadores siguen siendo JSON-safe.
3. **Actualizar reglas Firestore** en `backend/src/firebase/firebase.rules` cuando cambien rutas de acceso.
4. **Aplicar backfill de datos** (script manual/tarea admin) solo si hace falta; no hay runner de backfill en el repo.
5. **Desplegar backend/cliente en orden seguro**.
6. **Verificar** con rutas reales de colecciones y escenarios de rol (owner/editor/viewer/guest/dev).

## Rollback / recuperación
No existe un framework automático de rollback. Opciones prácticas:
- **Rollback de código**: redesplegar versión anterior de backend/cliente (seguro si el cambio fue aditivo).
- **Rollback de reglas**: restaurar `firebase.rules` anterior.
- **Recuperación de datos**: restauración/exportación manual de Firestore o script correctivo. Para la migración de invitado no hay operación inversa automática.

## Checklist operativo
- Confirmar proyecto Firebase y credenciales (`FIREBASE_CRED`, `FIREBASE_DATABASE_URL`).
- Revisar impacto de reglas antes del despliegue.
- Para cambios en migración de invitado, probar `move`, `merge` y `keep-separate` con datos representativos.
- Para cambios de esquema, verificar que documentos antiguos siguen cargando (variantes Timestamp/ISO/ref cuando aplique).
- Documentar pasos manuales de admin en PR/notas de release (no hay runner automático).