# Revisión: etiquetas, portadas y fondos

Implementado y aprobado por el usuario en `develop`. Commit autorizado; sin pull request.

## Etiquetas

- Acceso desde el botón Etiquetas de la barra superior, independiente del catálogo configurable Materia/Categoría.
- Crear, editar nombre/color y eliminar etiquetas. La confirmación indica cuántas tarjetas las utilizan, incluidas las archivadas.
- Eliminar una etiqueta la desvincula del tablero y sus tarjetas; no elimina tarjetas.
- Se mantienen los permisos existentes: un observador puede consultar, pero no modificar etiquetas.

## Portadas

- Crear y editar tarjetas permite seleccionar Imagen como portada y subir JPG, PNG, GIF o WebP de hasta 10 MB.
- Al editar, también permite elegir una imagen adjunta disponible en esa tarjeta.
- Las imágenes utilizan el flujo existente de adjuntos autorizados. Editar otros campos conserva la portada; quitarla conserva el archivo adjunto.
- Si la tarjeta se crea y falla la subida posterior, se informa del resultado parcial y se abre la tarjeta existente para evitar crear duplicados.
- La asignación de portada convierte los identificadores `BIGSERIAL` recibidos como texto a números válidos antes de enviarlos a la API; evita el error 400 al crear con una imagen recién subida.
- Un fallo de asignación conserva la imagen y el adjunto confirmado para reintentar desde Editar sin subirlo otra vez. Los fallos de recarga se distinguen de los de portada.

## Fondos

- Acceso desde el icono de paleta en la cabecera, sin botón duplicado en la barra de herramientas; disponible también en móvil. Modal con iconos, vista previa y control de visibilidad.
- Imagen, color y gradiente conservan la configuración personal por cuenta y tablero.
- Los cambios se guardan únicamente al pulsar Aplicar. Cerrar o pulsar Escape descarta la previsualización; un error permite reintentar.
- Las imágenes admiten JPG, PNG, GIF o WebP de hasta 10 MB. El proveedor también recibe una restricción firmada de formatos.
- Los fondos usan el almacenamiento de imágenes existente: no deben utilizarse para documentos o imágenes confidenciales. Subir y cancelar no elimina el recurso del proveedor.
- En móvil, la barra distribuye las opciones en varias filas para mantener accesibles los botones.

## Verificación

- `npm test`: 233 pruebas correctas; las 14 de PostgreSQL se ejecutan por separado.
- `npm run test:postgres`: 14 pruebas correctas en una base local temporal, eliminada al terminar. Incluye eliminación de etiquetas, conservación de tarjetas y permisos.
- `npm run check`, `npm run check:personalization` y revisión de sintaxis del adaptador Cloudinary.
- Playwright con API y proveedor simulados: escritorio de 1440 px y móvil de 390 px; creación/edición/eliminación de etiquetas, portadas existentes y subidas, eliminación de portada sin borrar adjuntos, fondos con fallo/reintento de guardado, cancelación y persistencia tras recargar.
- Regresión de portada al crear: identificador del adjunto como texto, asignación exitosa, reintento sin duplicar la tarjeta ni la subida y fallo de recarga tras guardar correctamente la portada.

## Revisión manual pendiente

1. Crear una tarjeta con portada subida usando las credenciales reales de Cloudinary.
2. Editar la portada, elegir otro adjunto, cambiar a color y quitarla; comprobar que los adjuntos permanecen disponibles.
3. Crear y eliminar una etiqueta utilizada en varias tarjetas, incluyendo una archivada.
4. Subir un fondo, ajustar visibilidad y aplicar. Recargar e iniciar sesión en otro navegador con la misma cuenta; comprobar que otra cuenta conserva su propio fondo.
5. Revisar contraste con fotografías claras y oscuras en Tabla y Kanban, tanto en escritorio como en móvil.

No se requieren nuevas variables de entorno ni nuevas migraciones para este bloque. Se reutilizan Cloudinary, adjuntos y preferencias existentes. No se modificó Neon ni Vercel.
