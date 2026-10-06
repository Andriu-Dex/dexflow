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
