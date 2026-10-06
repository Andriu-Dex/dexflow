# Despliegues de base de datos

Este procedimiento se aplica antes de ejecutar `npm run migrate` en una base con datos importantes.
El migrador solo avanza: una migración aplicada es inmutable y no se modifica para revertir un
cambio.

## Antes del despliegue

1. Confirmar explícitamente el entorno y el host incluidos en `DATABASE_URL` sin copiar la
   contraseña a tickets, commits o logs.
2. Revisar el SQL pendiente y su impacto en bloqueos, espacio y compatibilidad con la versión de la
   aplicación desplegada.
3. Crear un respaldo en formato personalizado de PostgreSQL:

   ```bash
   pg_dump --format=custom --no-owner --no-acl --file=dexflow-before-deploy.dump "$DATABASE_URL"
   ```

4. Probar el respaldo en una base temporal aislada. Un archivo que no ha sido restaurado no se
   considera un respaldo verificado:

   ```bash
   createdb dexflow_restore_test
   pg_restore --no-owner --no-acl --dbname=dexflow_restore_test dexflow-before-deploy.dump
   ```

5. Ejecutar las pruebas de humo sobre la copia restaurada y conservar el respaldo según la política
   del proveedor.

## Despliegue

1. Desplegar primero una versión de la aplicación compatible con el esquema anterior y el nuevo.
2. Ejecutar `npm run migrate` una sola vez con `DATABASE_URL` apuntando al entorno confirmado.
3. Comprobar `/api/health`, autenticación, Tabla, Kanban y persistencia del orden después de recargar.
4. Revisar los logs estructurados de producción sin registrar cuerpos, tokens ni credenciales.

## Reversión

- Si falla la aplicación pero el esquema sigue siendo compatible, revertir el despliegue de la
  aplicación.
- Si una migración necesita corrección, crear una migración posterior que restaure el contrato. No
  editar ni borrar una migración registrada en `schema_migrations`.
- Restaurar el respaldo completo solo ante pérdida o corrupción que no pueda corregirse hacia
  adelante. Esta decisión reemplaza los cambios posteriores al respaldo y requiere confirmar el
  alcance con el responsable de los datos.
- Las migraciones destructivas requieren, antes de aprobarse, una estrategia específica de
  conservación de datos y una restauración ensayada.

## Verificación posterior

- Confirmar que cada migración aparece una sola vez en `schema_migrations` con su checksum.
- Ejecutar las pruebas relevantes y verificar que no existen errores nuevos de autorización o base
  de datos.
- Registrar el resultado del despliegue y la ubicación protegida del respaldo, nunca sus
  credenciales.
