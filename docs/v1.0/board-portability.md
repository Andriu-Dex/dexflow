# Portabilidad de tableros JSON

DexFlow puede descargar un tablero como un documento JSON portable e importarlo como un tablero
nuevo. El formato no es un volcado de PostgreSQL: utiliza identificadores externos y un contrato
versionado para que no exponga IDs internos ni dependa del esquema físico.

## Flujo de usuario

En **Acciones del tablero** se encuentran **Exportar JSON** e **Importar JSON**.

La importación exige este flujo:

1. Seleccionar o arrastrar un archivo `.json` de hasta 10 MB.
2. Validar el formato y ver una previsualización con cantidades y advertencias.
3. Confirmar la importación dentro de los siguientes 15 minutos.
4. Crear un tablero privado nuevo mediante una única transacción.

El tablero activo nunca se sobrescribe. Si ya existe el nombre, DexFlow añade `(importado)` o un
sufijo numérico. Solo propietarios y administradores del espacio pueden importar; cualquier miembro
del tablero, incluido un observador, puede exportar los datos que ya puede leer.

## Contrato `dexflow-board` 1.0

El documento declara `format: "dexflow-board"` y `formatVersion: "1.0"`. Los objetos usan IDs como
`board_1`, `list_1` y `card_1`. Las colecciones se generan en orden determinista.

Se incluyen:

- nombre, descripción, visibilidad original y preferencias portables del tablero;
- miembros como nombre y correo normalizado;
- listas, tarjetas activas y archivadas, materias, prioridades y etiquetas;
- responsables, fechas, finalización, recordatorios, color y ubicación de tarjetas;
- checklists y sus elementos;
- comentarios, menciones y atribución de autor original;
- enlaces externos y metadatos no sensibles de archivos privados, incluido si actuaban como portada.

No se incluyen secretos, IDs de base de datos, claves del proveedor, tokens, firmas, URL privada del
archivo ni imágenes privadas de fondo. Aunque DexFlow ya admite campos personalizados, sprints,
tipos de tarjeta y entregables, estos no se añaden retrospectivamente al contrato nativo 1.0. Las
dependencias y recursos tampoco forman parte de esa versión.

Cuando el dominio incorpore recursos, deberán modelarse como definiciones independientes del
tablero (`human`, `hardware`, `software`, `service` o `economic`) y referenciarse desde las tarjetas
mediante IDs portables. Un recurso humano no será automáticamente un miembro autenticado. De igual
forma, los campos personalizados tendrán definiciones y valores tipados separados, y las
dependencias usarán referencias entre tarjetas portables con validación de duplicados y ciclos.
Estos cambios exigirán una versión posterior o una migración explícita del formato; no se agregarán
claves opcionales ambiguas a 1.0.

El ejemplo nativo que también puede descargarse desde la interfaz está en
[`public/examples/dexflow-board-v1.example.json`](../../public/examples/dexflow-board-v1.example.json).

## Compatibilidad con `kanban_import_v1` 1.1

DexFlow reconoce, valida e importa el formato externo `kanban_import_v1` 1.1. Su contrato se
mantiene como una compatibilidad estricta y se verifica con una fixture de regresión. La
previsualización muestra fases, tarjetas, participantes, etiquetas, checklists, dependencias,
campos personalizados, recursos, sprints y entregables, además de las decisiones de mapeo.

El mapeo crea listas desde las fases, conserva los estados mediante etiquetas y materializa las
plantillas como checklists. Las cuentas que ya pertenecen al espacio pueden vincularse como miembros
del tablero con rol `member`. Todos los participantes se guardan además como referencias de proyecto
con sus roles y responsabilidades; esas referencias no conceden acceso. Los permisos declarados en
el documento nunca se convierten en permisos de DexFlow.

La configuración del proyecto también conserva nombre, organización, curso, grupo, metodología,
fechas, moneda, zona horaria, calendario laboral, estado de corte, dirección del proyecto y persona
revisora. Estos datos se consultan desde **Acciones del tablero → Información del proyecto**. Los
propietarios y administradores pueden editarlos; el resto de integrantes tiene acceso de solo
lectura. El listado diferencia participantes externos de cuentas vinculadas y muestra sus cantidades
de asignaciones sin convertir un rol de proyecto en un permiso del tablero.

Las 16 definiciones del documento de referencia y sus valores por tarjeta se importan con tipo,
obligatoriedad, límites y opciones. Los campos de participantes se enlazan a las referencias del
proyecto; los costos por tarjeta conservan importe y moneda.

También se crean los sprints, sus fechas e informes, la relación entre sprints y tarjetas, los tipos
de tarjeta y los entregables. Evidencia, clasificación, revisión y aceptación se conservan como
datos estructurados. La aceptación del entregable es independiente de la finalización de la tarjeta:
una tarjeta completada puede continuar pendiente de revisión. Las dependencias `finish_to_start`
también se importan después de convertir las referencias EDT/WBS en IDs internos, con validación de
autorreferencias, duplicados y ciclos. Los recursos se convierten a un catálogo independiente de
usuarios y se vinculan con sus tarjetas. Los costos por tarjeta y el resumen financiero disponible
por sprint se conservan con su moneda; las variaciones se calculan desde los importes planificados y
reales. Las vistas recomendadas se crean sobre tarjetas autorizadas. Las políticas se conservan con
la aplicación automática desactivada y las automatizaciones se importan exclusivamente como
borradores que DexFlow no ejecuta.
La importación usa el mismo token temporal y la misma transacción atómica que el formato nativo.

## Proyecto JSON flexible generado por IA

DexFlow también puede importar un proyecto JSON que no use una versión fija. El objeto `schema` es
opcional y sus valores son informativos. Para reconocerlo, el documento debe incluir un
proyecto/tablero con nombre, al menos una colección de `columns`, `lists` o `phases`, y una colección
de `cards` o `tasks`. Se aceptan esos aliases para facilitar la generación mediante IA.

Solo se conservan campos conocidos: listas, tarjetas, descripciones, fechas, etiquetas, participantes
como referencias, checklists simples, sprints y dependencias `finish_to_start`. Permisos,
automatizaciones, adjuntos locales y campos desconocidos no se ejecutan ni otorgan acceso; la
previsualización los advierte antes de crear un tablero privado nuevo.

## Miembros, comentarios y adjuntos

Durante la importación, un miembro solo se vincula cuando su correo ya corresponde a un usuario del
espacio de destino. Los ausentes se muestran como advertencia, no se crean cuentas y nunca se
conceden roles de propietario o administrador. Los usuarios vinculados ingresan como `member`; la
persona que importa es la propietaria del tablero nuevo.

Los comentarios se guardan bajo la identidad de quien ejecuta la importación para no suplantar
usuarios. La interfaz muestra por separado el nombre y la fecha del autor original cuando existe.

Los enlaces HTTP/HTTPS se recrean. Para un archivo privado solo se exportan nombre, MIME y tamaño;
el binario no se incluye y no se recrea. Si era la portada, esa relación queda documentada en el
JSON pero no puede reactivarse sin el binario. Esta omisión aparece en la previsualización y el resultado.

## Validación y seguridad

La API valida extensión, MIME, tamaño, JSON, versión, propiedades permitidas, tipos, fechas, zonas
horarias, límites, duplicados y todas las referencias. Un token HMAC temporal liga la confirmación al
contenido exacto, usuario y espacio previsualizados. Cambiar un byte obliga a analizar de nuevo.

La creación usa una transacción y un bloqueo por espacio para resolver nombres concurrentes. Ante
cualquier error se revierte el tablero completo. Exportaciones e importaciones correctas o fallidas
se registran en `board_portability_events` sin guardar el contenido del archivo.

## API

- `GET /api/boards/:boardId/export`
- `POST /api/boards/import/preview?workspace_id=:workspaceId`
- `POST /api/boards/import?workspace_id=:workspaceId`
- `GET /api/boards/:boardId/project`
- `PATCH /api/boards/:boardId/project`
- `GET /api/boards/:boardId/project/participants`
- `GET|POST /api/boards/:boardId/custom-fields`
- `PUT|DELETE /api/boards/:boardId/custom-fields/:fieldId`
- `GET|PUT /api/boards/:boardId/tasks/:taskId/custom-fields`
- `GET|POST /api/boards/:boardId/sprints`
- `PUT|DELETE /api/boards/:boardId/sprints/:sprintId`
- `GET|PUT /api/boards/:boardId/tasks/:taskId/project-planning`
- `GET|PUT /api/boards/:boardId/tasks/:taskId/dependencies`
- `GET|POST /api/boards/:boardId/resources`
- `PUT|DELETE /api/boards/:boardId/resources/:resourceId`
- `GET|PUT /api/boards/:boardId/tasks/:taskId/resources`
- `GET|PUT /api/boards/:boardId/tasks/:taskId/financial`
- `GET|PUT /api/boards/:boardId/sprints/:sprintId/financial`
- `GET /api/boards/:boardId/project-tools`
- `GET /api/boards/:boardId/project-tools/views/:viewId/cards`

Los dos `POST` reciben el JSON sin modificar en el cuerpo y los encabezados
`X-Import-Filename` y `X-Import-Mime`. La confirmación añade `X-Import-Token`.

Para una futura versión del formato, se debe añadir un parser nuevo al registro de versiones y
mantener el parser 1.0. Nunca se cambia retrospectivamente el significado de un documento 1.0.
Los esquemas Zod de `src/validators/board-portability.schemas.js` y
`src/validators/external-board-import.schemas.js` son las fuentes formales de verdad para
validación; no se mantiene un JSON Schema manual que pueda divergir.
