# Plan: guía de importación JSON y errores comprensibles

## Objetivo

Hacer que cualquier persona pueda preparar e importar un JSON en DexFlow sin conocer contratos
técnicos, Zod ni rutas internas de campos. La experiencia debe diferenciar una exportación nativa de
un proyecto generado por IA, explicar límites antes de subir el archivo y convertir errores de
validación en instrucciones accionables en español.

## Alcance

Este plan no cambia las reglas de autorización, la transacción atómica ni los límites de tamaño. El
formato estructural de `dexflow-board` continúa siendo estricto; sus miembros pueden usar correo
`null` cuando solo representan responsables de referencia, sin otorgar acceso al tablero.

## Fase 1 — Orientación antes de seleccionar el archivo

- Sustituir el texto técnico principal por una explicación simple de los dos caminos:
  exportación de DexFlow y proyecto JSON generado por IA.
- Mantener los formatos externos estrictos como compatibilidad avanzada, dentro de una sección
  secundaria y no como requisito de entrada para JSON de IA.
- Añadir el botón **¿Cómo preparar mi archivo JSON?** al modal de importación.
- Abrir una guía accesible con foco gestionado y cierre por teclado.

### Criterios de aceptación

- [x] Una persona entiende qué puede importar sin conocer `schema.name` ni versiones técnicas.
- [x] El texto visible diferencia con claridad el formato nativo del modo flexible de IA.
- [x] La guía está disponible antes de seleccionar un archivo y funciona en escritorio y móvil.

## Fase 2 — Contenido de la guía

- Explicar los requisitos mínimos: proyecto con nombre, listas/fases y tarjetas/tareas.
- Explicar miembros y responsables: un miembro requiere correo válido; una persona sin cuenta se
  conserva como responsable textual y no recibe acceso.
- Enumerar los datos que se importan y los que se omiten deliberadamente.
- Incluir un ejemplo JSON corto y un prompt copiable para asistentes de IA.
- Integrar la explicación detallada directamente en la guía, sin obligar a leerla para completar una importación común.

### Criterios de aceptación

- [x] La regla de correos se entiende con un ejemplo no técnico.
- [x] El prompt no pide una versión fija para el modo flexible.
- [x] No se muestran secretos, correos reales de ejemplo ni instrucciones para elevar permisos.

## Fase 3 — Errores accionables

- Crear un traductor de errores de importación que convierta rutas y errores Zod a mensajes en
  español claro.
- Mostrar el nombre visible de la persona, lista o tarjeta cuando esté disponible.
- Añadir una acción “Ver cómo corregirlo” que abra la sección correspondiente de la guía.
- Conservar los detalles técnicos únicamente en logs de desarrollo, no en respuestas HTTP ni UI.

### Casos iniciales

- Miembro sin correo: explicar que necesita correo válido o debe quedar como responsable textual.
- Lista o fase inexistente: indicar la tarjeta y la lista que debe corregirse.
- Fecha inválida o fecha final anterior: indicar el nombre de la tarjeta.
- Dependencia inexistente, autorreferencia o ciclo: explicar la relación que debe revisarse.
- JSON mal formado, demasiado grande o sin estructura mínima: indicar el siguiente paso concreto.

### Criterios de aceptación

- [x] La interfaz nunca muestra rutas como `board.members.1.email` ni textos como `expected string`.
- [x] Cada error frecuente indica una corrección concreta.
- [x] Los errores no revelan información de otros usuarios, tableros o detalles internos.

## Fase 4 — Verificación

- [x] Añadir pruebas unitarias para la traducción de errores y sus mensajes seguros.
- [x] Añadir pruebas HTTP para verificar que la respuesta pública no contiene detalles técnicos.
- [ ] Verificar el modal y la guía en escritorio y móvil, incluido teclado y lector de pantalla básico.
- [x] Ejecutar sintaxis, pruebas generales e integración PostgreSQL relevante.

### Definición de terminado

- [x] La guía, los mensajes y los enlaces se muestran en español claro.
- [x] Los contratos existentes conservan su validación y autorización.
- [x] Los mensajes técnicos quedan fuera de la interfaz.
- [ ] Falta la revisión manual en navegador, incluido teclado y lector de pantalla básico.
