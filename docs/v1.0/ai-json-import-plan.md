# Plan: importación flexible de JSON generado por IA

## Propósito

Permitir importar planes de proyecto producidos por asistentes de IA sin exigir una versión exacta
en `schema.version`. La importación seguirá siendo segura: DexFlow solo normaliza campos
reconocidos y nunca interpreta permisos, instrucciones ni automatizaciones recibidas en el JSON.

## Alcance

Esta fase complementa los formatos estrictos existentes (`dexflow-board` 1.0 y
`kanban_import_v1` 1.1). No altera su validación ni su exportación.

### 1. Reconocimiento y contrato mínimo

- Aceptar un objeto `schema` opcional como metadato, sin restringir `name`, `version` ni `format`.
- Reconocer un proyecto si contiene un nombre de proyecto/tablero, al menos una lista o fase y al
  menos una tarjeta o tarea.
- Admitir aliases controlados: `project`/`board`, `columns`/`lists`/`phases` y `cards`/`tasks`.
- Rechazar JSON que no cumpla el contrato mínimo o supere los límites de tamaño y complejidad.

### 2. Normalización segura

- Extraer solo nombres, descripciones, listas, tarjetas, fechas, etiquetas, miembros como
  referencias, checklists simples y dependencias conocidas.
- Validar identificadores, referencias, fechas y ciclos después de la normalización.
- Ignorar permisos, automatizaciones, HTML, adjuntos locales y campos desconocidos.
- Convertir el resultado al documento portable interno antes de escribir en PostgreSQL.

### 3. Previsualización y mensajes

- Identificar el archivo como “Proyecto JSON flexible”.
- Mostrar las entidades que se crearán y advertencias por campos omitidos o no vinculados.
- Conservar el token firmado de previsualización ligado al archivo, usuario y espacio.

### 4. Pruebas y documentación

- Cubrir el archivo 2.0 recibido, una versión arbitraria y documentos con aliases.
- Cubrir referencias inexistentes, ciclos, fechas inválidas y ausencia de datos mínimos.
- Actualizar la guía de compatibilidad y el modal de importación.

## Criterios de aceptación

- [x] Un archivo con `schema.version` desconocida se puede previsualizar si su contenido es válido.
- [x] Los datos no reconocidos no se ejecutan, no otorgan acceso y se informan como omitidos.
- [x] La importación sigue siendo atómica y crea un tablero nuevo.
- [x] Los formatos estrictos previos continúan rechazando cambios incompatibles según su contrato.
