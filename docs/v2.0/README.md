# DexFlow 2.0

El plan registra los bloques disponibles en la rama, las pruebas y los criterios pendientes. Ya se pueden probar los avisos personales, Mis tareas, los filtros guardados, la agenda mensual y el resumen del tablero.

- [Plan completo de implementación](implementation-plan.md): alcance, orden de fases, tareas, criterios de aceptación, pruebas y despliegue.
- [Revisión de archivado y eliminación](archival-review.md): accesos, permisos, migración y comprobaciones.
- [Documentación de DexFlow 1.0](../v1.0/): contratos, variables de entorno y antecedentes que siguen vigentes mientras no se sustituyan explícitamente.

Rama de desarrollo: `dexflow-v2.0`, creada desde `develop` en el commit `5ebb2a6`.
Base actualizada a `4eebbbd` para incorporar la corrección de las comprobaciones del PR.
La entrega anterior está en [PR #1](https://github.com/Andriu-Dex/dexflow/pull/1), de `develop` a `main`,
fusionado externamente mientras se preparaba este plan. El agente no ejecutó esa fusión.
La corrección posterior de CI está en [PR #2](https://github.com/Andriu-Dex/dexflow/pull/2), pendiente
de revisión; `4eebbbd` todavía no forma parte de `main` al redactar este documento.
Crear un PR no implica autorizar su fusión ni verificar un despliegue de producción.

El usuario autorizó iniciar la implementación y registrar cada bloque en un commit independiente.
No realizar push, fusiones, migraciones de producción ni despliegues adicionales sin autorización.

Los estados y reportes del plan indican qué bloques están verificados; no asumir que todas las fases están implementadas.
