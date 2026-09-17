# Privacidad de ubicaciones

DexFlow permite asociar una única ubicación a cada tarjeta. La dirección forma parte de los datos
compartidos del tablero y se protege con las mismas reglas de acceso que la tarjeta.

## Datos almacenados

- El texto de la dirección se guarda siempre que el usuario decide conservarlo.
- El nombre del lugar, identificador del proveedor y coordenadas solo se guardan cuando el usuario
  selecciona explícitamente una sugerencia verificada.
- Si se usa texto libre, no se generan ni almacenan coordenadas.
- Al quitar la ubicación se eliminan de la tarjeta el texto, el nombre, el identificador, las
  coordenadas y la fecha de actualización.
- Al eliminar definitivamente la tarjeta o el tablero, sus datos de ubicación siguen la misma
  política de eliminación en cascada que el resto de la tarjeta.
- Copiar o mover una tarjeta conserva su ubicación en el tablero de destino autorizado. La acción
  requiere permisos de lectura en el origen y de escritura en el destino.

## Acceso y actividad

- Solo los miembros autorizados del tablero pueden leer la ubicación.
- Los roles `owner`, `admin` y `member` pueden añadir, corregir o quitar la ubicación.
- El rol `viewer` solo puede verla.
- El historial registra que la ubicación cambió o fue eliminada, pero no almacena la dirección ni
  las coordenadas dentro de los metadatos de actividad.

## Servicios externos

- El autocompletado usa Geoapify únicamente si `GEOAPIFY_API_KEY` está configurada. Cuando el
  usuario escribe al menos tres caracteres, el texto de búsqueda se envía a ese proveedor.
- Los resultados de Geoapify no se aceptan directamente desde el navegador: el servidor firma la
  selección durante diez minutos y la vincula al usuario, tablero y tarjeta.
- El mapa de OpenStreetMap no se carga automáticamente. Las coordenadas se envían a OpenStreetMap
  solo cuando el usuario pulsa **Cargar mini mapa**, **Abrir mapa** o abre la vista **Mapa**.
- Si Geoapify no está configurado o falla, la dirección puede guardarse como texto libre y el resto
  del tablero continúa funcionando.

No deben registrarse en logs el texto buscado, la dirección guardada ni las coordenadas. Las claves
de los proveedores se mantienen exclusivamente en variables de entorno del servidor.
