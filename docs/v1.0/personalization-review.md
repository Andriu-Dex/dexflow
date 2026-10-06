# Revisión de columnas, widget y categorías

Implementación en `develop`. Pendiente de aprobación del usuario antes del pull request a `main`.

## Cambios

- La eliminación de columnas ya no envía sus tarjetas a la papelera. Permite elegir otra columna y conserva tarjetas activas y archivadas en una transacción. Una columna con tarjetas activas exige destino. Si solo contiene tarjetas de la papelera, se reasignan a otra columna; si no existe otra, se solicita crearla. No se borra ninguna tarjeta.
- Se valida que el destino pertenezca al mismo tablero. Se normalizan posiciones y se registra la eliminación en actividad.
- Imágenes, efecto, duración e intensidad del widget se guardan por usuario en PostgreSQL. No se comparten con otros participantes del tablero. Se muestra el estado de guardado y un botón para reintentar; se advierte al salir con cambios sin guardar.
- El widget permite recuperar explícitamente la configuración antigua del navegador. No se incorpora automáticamente a una cuenta distinta. Las imágenes que ya hayan desaparecido del almacenamiento del navegador o del proveedor no se pueden reconstruir.
- Los ajustes del widget también están disponibles desde el menú de la barra de herramientas en móvil.
- El campo `Materia` se puede renombrar por tablero desde el botón `Gestionar [nombre del campo]` de la barra superior, junto a Ordenar. En móvil se muestra con un icono de etiquetas. Permite añadir, editar, eliminar o reemplazar opciones, conservando las tarjetas y sus reglas de color.
- El nombre del campo se conserva al exportar/importar JSON y al duplicar tableros. Los archivos antiguos usan `Materia` por defecto.
- La comprobación de migraciones acepta diferencias de saltos de línea LF/CRLF, pero continúa rechazando cambios de contenido de migraciones aplicadas. No se modificaron migraciones históricas ni registros de checksum.

## Base de datos y despliegue

Se añadió `030_add_personal_widget_and_catalog_label`. Fue aplicada a la base local. No se ejecutaron cambios en Neon ni Vercel.

Antes de desplegar esta rama, aplicar `npm run migrate` con la conexión de la base de destino. No requiere nuevas variables de entorno. Mantiene el proveedor Cloudinary ya configurado para las imágenes.

## Revisión manual sugerida

1. Iniciar la aplicación con `npm start`.
2. Crear dos columnas y tarjetas. Eliminar una columna eligiendo la otra: comprobar que se conservan las tarjetas.
3. Enviar una tarjeta a la papelera, eliminar su columna y comprobar que se restaura en una columna existente.
4. Subir imágenes al widget, modificar velocidad/intensidad/efecto y esperar `Guardado en tu cuenta`. Recargar y comprobar persistencia; iniciar sesión con la misma cuenta en otro navegador.
5. Si existe configuración antigua, usar `Recuperar widget de este navegador` y comprobar que solo se incorpora tras confirmar.
6. Renombrar `Materia` a `Categoría`, crear/editar opciones y eliminar una usada seleccionando reemplazo o `Dejar sin asignar`.
7. Comprobar Tabla, Kanban, detalle de tarjeta y reglas de color. Exportar e importar el tablero y confirmar que se conserva el nombre del campo.
8. Revisar los diálogos en móvil y comprobar que un observador no puede modificar columnas o categorías, pero sí su widget personal.

## Verificación técnica

- Validación de sintaxis y pruebas del proyecto.
- Integración con PostgreSQL temporal: migración, permisos, tarjetas activas/archivadas, destinos de otro tablero, reemplazo de categorías, reglas de color y portabilidad del nombre del campo.
- Prueba HTTP del widget: autenticación, aislamiento por usuario y validación de datos.
- Prueba de migraciones: compatibilidad de saltos de línea sin admitir modificaciones del SQL.
- Verificación automatizada de interfaz en Chromium a 1440 y 390 píxeles, usando respuestas API controladas. Prueba categorías, eliminación con traslado y reintento/persistencia del widget. Se ejecuta con `node tools/verify-personalization-ui.js` si Playwright está disponible; `PLAYWRIGHT_MODULE` permite indicar un paquete ya instalado sin añadirlo a las dependencias del producto.

La carga real a Cloudinary y la sincronización entre dispositivos quedan como comprobaciones manuales de aceptación.
