# Reporte final de compatibilidad JSON de proyectos

## Resultado

DexFlow reconoce, previsualiza e importa `kanban_import_v1` 1.1 de forma atómica, sin otorgar
permisos incluidos en el archivo y sin sobrescribir tableros existentes. Las seis fases del plan
están implementadas.

## Datos conservados

- Fases, tarjetas, estados, fechas, etiquetas, comentarios, enlaces y checklists.
- Configuración del proyecto, calendario laboral y participantes externos.
- Campos personalizados tipados y sus valores.
- Sprints, tipos de tarjeta, entregables, evidencias, revisión y aceptación.
- Dependencias `finish_to_start` con validación de duplicados y ciclos.
- Catálogo de recursos y asignaciones independientes de usuarios.
- Costos planificados/reales, estado de pago y resúmenes financieros de sprint.
- Vistas recomendadas, políticas informativas y automatizaciones como borradores desactivados.

El documento de referencia produce 58 tarjetas, 5 sprints, 63 relaciones tarjeta-sprint, 58
entregables, 63 dependencias, 8 recursos, 234 asignaciones de recursos, 53 fichas financieras, 8
vistas, 2 políticas y 4 automatizaciones en borrador.

## Seguridad y consistencia

- Autorización por tablero en todas las lecturas y escrituras.
- Roles externos y recursos humanos nunca crean cuentas ni elevan permisos.
- Importación dentro de una única transacción PostgreSQL.
- Automatizaciones y políticas importadas no ejecutan ni bloquean acciones.
- Variaciones financieras calculadas desde importes planificados y reales.
- Copias entre tableros omiten relaciones cuyos IDs no son portables; copias dentro del mismo
  tablero conservan campos, planificación, dependencias, recursos y costos.

## Compatibilidad

El formato nativo `dexflow-board` 1.0 permanece sin cambios incompatibles. Los datos avanzados del
proyecto se importan desde el formato externo, pero requerirán una futura versión nativa para una
exportación de ida y vuelta completa.

## Verificación

Se ejecutaron validación de sintaxis, pruebas unitarias y de contratos, e integración contra una
base PostgreSQL temporal con todas las migraciones. Queda pendiente únicamente la revisión visual
manual de los flujos nuevos en escritorio y móvil.
