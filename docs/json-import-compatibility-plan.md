# Plan de implementación: formatos JSON compatibles

## Propósito

Permitir que las personas entiendan qué archivos JSON acepta DexFlow e importar, de manera segura,
exportaciones propias y formatos externos compatibles. La primera compatibilidad externa objetivo es
`kanban_import_v1` versión `1.1`; los proyectos generados por IA también pueden usar el modo flexible
cuando no sigan ese contrato estricto.

Este plan no reemplaza el formato portable propio `dexflow-board` 1.0. Ambos formatos deben convivir
con parsers separados y contratos versionados.

## Estado de implementación

- [x] Fase 1: detección y orientación de formatos.
- [x] Fase 2: validación, normalización y previsualización externa sin escritura.
- [x] Fase 3: importación base con pérdida controlada.
- [x] Fase 4: modelo de proyecto en DexFlow.
- [x] Fase 5: dependencias, recursos y costos.
- [x] Fase 6: vistas, políticas y automatizaciones.
- [x] Fase 7: importación flexible de JSON generado por IA.

Las fases 1 y 2 se completaron el 17 de septiembre de 2026. La fase 3 se completó con un mapeo
determinista: fases como listas, estados como etiquetas, participantes como referencias sin
elevación de permisos y plantillas como checklists concretos.
La fase 4.1 se completó con configuración editable por tablero, calendario laboral, fechas,
estado de corte y participantes de proyecto independientes de los permisos de acceso.
La fase 4.2 añadió definiciones y valores tipados de campos personalizados. La fase 4.3 incorporó
sprints, tipos de tarjeta y entregables con revisión y aceptación independientes de la finalización
de una tarjeta.

## Principios de diseño

- Detectar el formato antes de intentar importar entidades.
- No otorgar permisos, crear cuentas ni confiar en roles incluidos en un archivo externo.
- Nunca sobrescribir un tablero existente: toda importación crea uno nuevo.
- Mostrar un mapeo, una previsualización y advertencias antes de modificar la base de datos.
- Mantener una importación atómica: todas las entidades o ninguna.
- Preservar el formato `dexflow-board` 1.0 sin cambios incompatibles.
- Implementar solo el modelo de dominio que DexFlow necesite realmente; no simular soporte mediante
  campos de texto ambiguos.

## Resultado esperado para la interfaz

El modal de importación debe mostrar, antes de seleccionar un archivo:

> Importa una exportación JSON de DexFlow. También se indican los formatos externos compatibles.

Debe incluir:

- formatos aceptados y versiones;
- límite de tamaño y datos que se pueden importar;
- acción para descargar un ejemplo válido de DexFlow;
- enlace a la documentación de compatibilidad;
- estado al elegir un archivo: reconocido, reconocido con advertencias o no compatible.

Después de leer el encabezado, la interfaz debe comunicar uno de estos resultados:

| Detección | Mensaje visible |
|---|---|
| `dexflow-board` 1.0 | “Exportación de DexFlow detectada. Se conservarán todos los datos compatibles.” |
| `kanban_import_v1` 1.1 | “Formato de proyecto externo detectado. Revisa el mapeo y las advertencias.” |
| Versión no soportada | “El archivo usa una versión no compatible. Consulta los formatos aceptados.” |
| Formato desconocido | “El archivo no corresponde a un formato JSON compatible con DexFlow.” |

Los nombres técnicos deben ser un detalle secundario, no la única explicación para la persona usuaria.

## Formatos soportados

### A. Formato propio: `dexflow-board` 1.0

Ya implementado. Es el formato de respaldo e intercambio nativo de DexFlow.

Encabezado:

```json
{
  "format": "dexflow-board",
  "formatVersion": "1.0"
}
```

La fuente de verdad del contrato sigue siendo el esquema Zod de
`src/validators/board-portability.schemas.js`.

### B. Formato externo: `kanban_import_v1` 1.1

Es un formato canónico de gestión de proyectos, no una exportación nativa de DexFlow. Su encabezado
es:

```json
{
  "schema": {
    "name": "kanban_import_v1",
    "version": "1.1"
  }
}
```

Incluye fases, tarjetas, sprints, campos personalizados, dependencias, recursos, aceptación,
entregables, costos, políticas y automatizaciones recomendadas. Su importación se realizará por
etapas para no declarar compatibilidad completa antes de que exista el modelo interno.

## Fase 1 — Detección y orientación de formatos

### Alcance

- Crear un registro de formatos admitidos con detectores independientes.
- Leer solo el encabezado necesario para detectar el formato y su versión.
- Añadir la guía de formatos compatibles a la interfaz de importación.
- Añadir descarga de un ejemplo nativo mínimo válido.
- Diferenciar errores de JSON dañado, formato desconocido y versión no soportada.

### Criterios de aceptación

- Un JSON `dexflow-board` 1.0 se identifica sin regresiones.
- Un JSON `kanban_import_v1` 1.1 se identifica sin intentar importarlo todavía.
- Un JSON ajeno recibe una explicación en español.
- La interfaz indica claramente que el soporte externo completo aún no está disponible.

## Fase 2 — Previsualización y mapeo externo sin escritura

### Alcance

- Crear un parser y esquema Zod específicos para `kanban_import_v1` 1.1.
- Validar estructura, límites, IDs, referencias, fechas, colores y tipos antes de escribir.
- Crear un DTO normalizado de importación, separado del JSON externo y del esquema PostgreSQL.
- Mostrar el resumen: fases, tarjetas, sprints, responsables encontrados/no encontrados,
  dependencias, recursos, campos personalizados, entregables y advertencias.
- Presentar decisiones de mapeo que no pueden inferirse de forma segura.

### Decisiones necesarias antes de confirmar

| Dato externo | Decisión requerida |
|---|---|
| `columns` como fases y `status` de tarjetas | Definir si la lista representa fase y el estado pasa a ser campo, o viceversa. |
| Miembros sin correo o sin cuenta existente | Mantener como referencia externa, omitir la asignación o asociar manualmente a una cuenta existente. |
| Roles y `permissions` externos | Conservarlos solo como rol de proyecto; nunca convertirlos en roles de tablero. |
| Colores semánticos (`green`, `purple`) | Mapearlos a una paleta hexadecimal aprobada. |
| Plantillas de checklist | Crear checklists concretos por tarjeta o conservar la referencia hasta que exista el modelo de plantillas. |

### Criterios de aceptación

- La previsualización no realiza inserciones.
- Todas las referencias inexistentes se exponen como error o advertencia comprensible.
- La previsualización explica con precisión qué datos se crearían, omitirían o necesitarían decisión.

## Fase 3 — Importación base con pérdida controlada

**Estado:** completada.

Decisiones aplicadas:

- las fases se convierten en listas y los estados en etiquetas visibles;
- las cuentas existentes se vinculan como miembros con rol `member`;
- todos los participantes, incluso quienes no tienen cuenta, se conservan como referencias de
  proyecto con sus responsabilidades, sin conceder acceso;
- las plantillas asignadas se convierten en checklists concretos;
- las funciones aún no modeladas se informan como omisiones hasta sus fases respectivas; los campos
  personalizados dejaron de omitirse al completarse la fase 4.2.

### Alcance

- Importar tablero, nombre, descripción, fases/listas, tarjetas, orden, descripción y fechas.
- Importar etiquetas tras normalizar su color.
- Crear checklists concretos desde listas inline y plantillas seleccionadas.
- Convertir enlaces en adjuntos externos seguros cuando sean URL HTTP/HTTPS válidas.
- Vincular miembros únicamente si existe una cuenta con el mismo correo dentro del espacio destino.
- Importar comentarios sin suplantar autoría.
- Registrar en auditoría el formato externo, resultado y advertencias, sin almacenar el archivo.

### Datos que se omiten temporalmente

- permisos externos;
- recursos, resumen financiero por sprint y pagos;
- control de cambios, políticas y automatizaciones;
- archivos binarios privados.

### Criterios de aceptación

- La importación crea un tablero privado nuevo en una transacción.
- Las advertencias finales coinciden con los datos omitidos reales.
- Un fallo tardío no deja tableros, listas, tarjetas ni relaciones huérfanas.
- El formato `dexflow-board` mantiene sus pruebas y comportamiento actuales.

## Fase 4 — Modelo de proyecto en DexFlow

Esta fase debe dividirse en entregas pequeñas. No se debe comenzar toda a la vez.

### 4.1 Metadatos de proyecto y participantes

**Estado: completada.**

- Crear una entidad de configuración de proyecto por tablero para organización, metodología, moneda,
  zona horaria, calendario laboral, fechas y estado de corte.
- Crear roles de proyecto independientes de `owner`, `admin`, `member` y `viewer`.
- Permitir referencias externas de participantes sin crear usuarios autenticados.

La interfaz **Información del proyecto** permite consultar estos datos a cualquier integrante del
tablero y editarlos únicamente a propietarios y administradores. Los roles y asignaciones de
proyecto son informativos y nunca elevan el acceso de una cuenta.

### 4.2 Campos personalizados

**Estado: completada.**

- Crear definición de campo, opciones y valor por tarjeta.
- Soportar inicialmente `text`, `number`, `date`, `select`, `multi_select`, `currency`, `member` y
  `members` solo cuando exista una validación y representación clara para cada tipo.
- Validar valores, límites numéricos, opciones y referencias a miembros.

Las definiciones se administran desde **Acciones del tablero → Campos personalizados** y sus
valores se consultan o editan en el detalle de cada tarjeta. Los participantes usados por los tipos
`member` y `members` son referencias de proyecto y no conceden acceso al tablero. La importación
externa materializa los campos conocidos del formato 1.1 y conserva sus valores tipados.

### 4.3 Sprints, tipos y entregables

**Estado: completada.**

- [x] Modelar sprints con fechas, informe, estado y relación con tarjetas.
- [x] Añadir tipos de tarjeta: actividad, hito, referencia de gobernanza y control de sprint.
- [x] Modelar entregables, evidencia requerida, aceptación y revisión sin confundir “completada” con
  “aceptada”.

Los sprints se administran desde **Acciones del tablero → Sprints del proyecto**. En el detalle de
una tarjeta se asignan el tipo, los sprints y los datos del entregable. La interfaz muestra de forma
explícita el estado de finalización de la tarjeta y el estado de aceptación del entregable como
conceptos separados. El formato externo 1.1 materializa estas relaciones durante la importación.

### Criterios de aceptación

- Cada entidad tiene migración, autorización, validación, interfaz y pruebas.
- Los roles de proyecto no pueden elevar privilegios de acceso al tablero.
- Una tarjeta puede estar completada y su entregable seguir pendiente de aceptación.

## Fase 5 — Dependencias, recursos y costos

**Estado: completada.**

### Alcance

- [x] Crear dependencias entre tarjetas con tipo `finish_to_start` como primera relación soportada.
- [x] Validar tarjetas inexistentes, dependencia consigo misma, duplicados y ciclos.
- [x] Crear catálogo de recursos independiente de usuarios y vinculación de recursos a tarjetas.
- [x] Añadir seguimiento financiero solo tras confirmar el caso de uso: costos planificados/reales,
  variación, pagos y moneda.

Las dependencias se consultan y editan desde el detalle de la tarjeta. Cualquier integrante con
permiso de escritura puede seleccionar predecesoras del mismo tablero; el servidor serializa los
cambios por tablero y rechaza ciclos antes de escribir. La importación externa convierte las
referencias EDT/WBS en IDs internos una vez creadas todas las tarjetas.

El catálogo de recursos se administra desde **Acciones del tablero → Recursos del proyecto**. Sus
tipos internos son humano, equipo/infraestructura, software/tecnología, servicio y económico. Las
asignaciones se editan desde cada tarjeta y nunca crean usuarios ni cambian permisos. La importación
normaliza los tipos externos y conserva el modelo de costo y el indicador de criticidad.

Los costos de tarjeta conservan moneda, importe planificado, importe real y estado de pago. La
variación se calcula siempre a partir de los importes y no se almacena como un tercer valor que pueda
divergir. Cada sprint admite además pagos realizados, pagos pendientes y una nota financiera.

### Criterios de aceptación

- Las dependencias se importan con IDs internos nuevos a partir de IDs externos.
- Los recursos humanos no implican una cuenta ni acceso al tablero.
- [x] Los cálculos de costo son reproducibles y no se alteran por la importación.

## Fase 6 — Vistas, políticas y automatizaciones

**Estado: completada.**

### Alcance

- [x] Implementar vistas guardadas por fase, sprint, revisión, hitos y calendario sobre datos reales.
- [x] Convertir políticas de evidencia y aceptación en reglas configurables solo si el modelo ya soporta
  los campos requeridos.
- [x] Importar automatizaciones como borradores desactivados que requieren revisión humana.
- [x] Mantener control de cambios fuera del alcance hasta confirmar un flujo de negocio.

### Criterios de aceptación

- [x] Una regla importada no se activa automáticamente.
- [x] Una política no puede bloquear o modificar datos fuera de los permisos de su creador.
- [x] Las vistas muestran el mismo conjunto autorizado de tarjetas que Tabla y Kanban.

## Arquitectura propuesta

```text
archivo JSON
  -> detector de formato
  -> parser/versionador específico
  -> validador del formato
  -> normalizador a DTO de importación
  -> previsualización y mapeo confirmado por usuario
  -> servicio transaccional de importación
  -> repositorios PostgreSQL
```

Los parsers externos no deben insertar directamente ni conocer tablas físicas. Cada nuevo formato se
registra mediante nombre y versión, manteniendo los parsers anteriores para compatibilidad.

## Seguridad obligatoria

- Rechazar JSON con claves no esperadas, referencias inválidas o valores fuera de dominio.
- Limitar tamaño, número de entidades, profundidad y longitud de textos.
- No ejecutar expresiones de automatización recibidas desde el archivo.
- Permitir solo enlaces HTTP/HTTPS sin credenciales embebidas.
- Nunca importar `permissions` externos como permisos de DexFlow.
- No crear usuarios desde un archivo ni asignar roles administrativos automáticamente.
- Conservar el token de confirmación ligado al archivo, usuario y espacio, como en la importación
  nativa actual.

## Pruebas requeridas

- Detección de formato y versión para cada encabezado admitido.
- Validación de documentos dañados, desconocidos, demasiado grandes y maliciosos.
- Mapeo de colores, miembros, fases, estados, plantillas y fechas.
- Prueba de importación base con advertencias verificables.
- Pruebas de aislamiento multiusuario y de que permisos externos no elevan acceso.
- Pruebas de ida y vuelta para cada formato cuando el modelo soporte sus datos.
- Prueba de rollback al fallar durante una inserción tardía.
- E2E de la detección, previsualización, mapeo, confirmación y apertura del tablero importado cuando
  exista infraestructura E2E en el proyecto.

## Decisión de inicio recomendada

Comenzar por las fases 1 y 2. Permiten reconocer el archivo, explicar su alcance y mostrar el
mapeo sin introducir todavía un modelo de gestión de proyectos incompleto. La fase 3 solo debe
comenzar después de decidir el significado de lista/fase/estado y el tratamiento de participantes
sin correo.
