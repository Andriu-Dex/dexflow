# Revisión de archivado y eliminación

## Confirmación compacta

El alto ampliado del editor de Fondo ya no se aplica a todos los diálogos. Fondo mantiene sus
dimensiones; las confirmaciones se ajustan al contenido, admiten Escape/backdrop y conservan el foco.
Verificado en escritorio (1440 px) y móvil (390 px), con cancelación y tamaño limitado.

## Eliminación permanente de tableros

Acceso: menú de acciones del tablero en la cabecera → Eliminar tablero definitivamente.
Solo el propietario puede hacerlo, incluso si el tablero está archivado. Se exige el nombre exacto
en interfaz y servidor: mayúsculas, acentos y espacios cuentan; no se recorta el texto de confirmación.
La comparación se realiza bloqueando el tablero, para no borrar otro estado si cambia el nombre.

El borrado elimina contenido activo/archivado y relaciones en una transacción. Antes de eliminar
metadatos de adjuntos, registra trabajos independientes de limpieza del proveedor. El cron existente
los procesa, con leasing y reintentos ante fallos; recursos aún en carga esperan la expiración de
su autorización y un margen. Eliminar el tablero no equivale a borrar su espacio de trabajo ni el
widget personal. Si no quedan tableros, se mantiene un contexto autorizado para crear uno nuevo.

Se añadió `031_add_asset_cleanup_jobs`. Aplicada y verificada solo en PostgreSQL local y temporal;
no aplicada en Neon. Aplicarla en destino antes de desplegar. No requiere variables nuevas:
la limpieza usa Cloudinary y el invocador existente protegido por `CRON_SECRET`.

Pruebas: permisos, nombre incorrecto, aislamiento, tablero archivado, preservación de otro tablero,
rollback, borrado con adjuntos/portada, aplazamiento de subidas pendientes y caída/reintento del proveedor.
Verificación de UI: nombre incorrecto, error del servidor, reintento y eliminación en escritorio/móvil.

No se eliminó ningún tablero real de usuarios; las eliminaciones de prueba usan datos simulados
o una base temporal local, que se elimina al terminar. Sin push ni despliegue automático.

## Consulta y recuperación de archivados

En la barra de opciones, abre `…` (junto a Ordenar y las opciones de etiquetas/categorías):

- **Tableros archivados:** todos los tableros archivados a los que tienes acceso, aunque no
  aparezcan en la primera página del selector. También accesible desde el menú de la cabecera.
  Permite verlos en modo de solo lectura, restaurarlos o eliminarlos definitivamente.
- **Tarjetas archivadas:** las tarjetas archivadas del tablero seleccionado. Permite restaurar
  o eliminar definitivamente; archivar no elimina portadas, adjuntos ni otros datos.

Los listados consultan 25 elementos por página en servidor, con Anterior/Siguiente, estados vacíos,
carga y errores. La cabecera, la paginación y el cierre permanecen visibles al desplazar la lista.
Admiten teclado, Escape y cancelación sin modificar datos. Los nombres se muestran como texto,
sin interpretar HTML. Las respuestas antiguas no reemplazan una sesión nueva del diálogo.

Permisos:

- Propietario/administrador: pueden restaurar tableros; únicamente el propietario puede borrarlos
  definitivamente, escribiendo su nombre exacto.
- Propietario/administrador/miembro: pueden restaurar o borrar tarjetas archivadas de un tablero activo.
- Observador: puede consultar; no restaurar ni borrar.
- Para modificar tarjetas de un tablero archivado, primero hay que restaurar el tablero.

El borrado definitivo de una tarjeta ya no exige eliminar manualmente sus adjuntos. Limpieza,
eliminación y registro de actividad ocurren en una transacción; los archivos se limpian mediante
los trabajos independientes de la migración 031. Un fallo revierte tarjeta, portada, adjuntos y
trabajos creados. Eliminar una tarjeta no elimina el tablero ni otras tarjetas.

Comprobaciones finales: 236 pruebas unitarias/HTTP correctas; 15 pruebas PostgreSQL correctas en
una base temporal local (las mismas 15 se omiten en `npm test` y se ejecutan con `test:postgres`).
Sintaxis comprobada con `check`, `check:personalization` y los archivos nuevos de limpieza.
UI automatizada y capturas revisadas en 1440 y 390 px: permisos, restauración, paginación,
cancelación, borrado definitivo y fallos/reintentos. Los proveedores y las APIs del navegador se
simulan; no se afirma una verificación del despliegue real ni de Cloudinary en producción.
