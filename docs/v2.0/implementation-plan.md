# Plan de implementación de DexFlow 2.0

Fecha: 2026-10-06. Rama: `dexflow-v2.0`. Base: `4eebbbd` de `develop`.
Actualización del 3 de diciembre de 2026. El archivado y la eliminación están terminados. La rama incluye entregas parciales de colaboración, organización personal y visualización. Los criterios de salida de cada fase siguen vigentes.

| Entrega disponible | Alcance comprobado | Pendiente del bloque |
|---|---|---|
| Avisos | Asignaciones y menciones vigentes, paginación, contador y lectura individual o conjunta. Se conserva la lectura al editar una mención existente. | Seguimiento, preferencias por canal y recordatorios programados. |
| Mis tareas | Búsqueda paginada entre tableros autorizados, estados y acceso directo a la tarjeta. | Favoritos, recientes y agrupaciones personales. |
| Filtros | Lista, etiqueta y progreso combinables. Vistas personales guardadas en el dispositivo. | Sincronización de vistas entre dispositivos y filtros compartibles. |
| Agenda del tablero | Calendario mensual con selección de día, listado móvil y filtros. Exportaciones CSV e iCalendar e impresión de resultados. | Vista semanal, edición desde el calendario e importación CSV. |
| Resumen | Indicadores de pendientes, completadas y sin asignar, detalle de cada indicador, distribución por lista y pendientes por responsable. | Análisis por periodo, resumen entre tableros y capacidad en horas. |
| Despliegue gratuito | Límite de transferencia JSON de 4 MiB, reserva global de adjuntos configurable, carga diferida de portadas y reutilización de metadatos. | Medición con carga representativa y validación previa al despliegue. |

La migración `032_add_personal_inbox` habilita los avisos. Debe aplicarse a la base del entorno antes de publicar el código de la bandeja. La consulta usa las asignaciones y menciones actuales. Al retirar la relación o el acceso al tablero, el aviso desaparece.

## Bloques iniciales solicitados antes de las funciones nuevas

- [x] V2-ARCH.1 Separar estilos de confirmación y Fondo; cancelación mediante teclado/backdrop,
  foco accesible y prueba de tamaño escritorio/móvil.
- [x] V2-ARCH.2 Eliminación de tablero exclusiva del propietario con nombre exacto validado
  también en servidor y limpieza durable de archivos.
- [x] V2-ARCH.3 Acceso visible a tableros/tarjetas archivados, restauración, eliminación y paginación.

Detalles y comprobaciones: [revisión de archivado y eliminación](archival-review.md).

Cada bloque se prueba y se registra en un commit independiente. No se borra ningún tablero real
ni se ejecutan migraciones en Neon como parte de las pruebas de implementación.

## 1. Objetivo y límites

Convertir DexFlow en una herramienta colaborativa de uso general, tomando como referencia la
facilidad de trabajo de Trello y la organización y seguimiento de monday. No adaptar el producto
a una materia, institución o proyecto concreto, ni intentar copiar todos sus módulos empresariales.

Las prioridades son colaboración fiable, trabajo personal entre tableros, organización visual,
automatización limitada y calidad de uso. Se conserva el monolito modular Node/Express, PostgreSQL,
frontend HTML/CSS/JavaScript y despliegue actual. No se plantea una reescritura ni microservicios.

Código, identificadores y comentarios técnicos en inglés; interfaz y documentación de usuario en
español. Iconos del sistema existente, sin emojis como controles de interfaz. Mantener accesibilidad,
modo claro/oscuro y diseño móvil desde cada entrega.

## 2. Base existente: reutilizar, no rehacer

- Autenticación, Google, recuperación de acceso y validación de configuración.
- Tableros compartidos, invitaciones por enlace/correo y roles de tablero.
- Tabla, Kanban y Mapa; columnas, movimiento, copia, archivo y papelera de tarjetas.
- Responsables, fechas, prioridad, descripción, comentarios, menciones y actividad.
- Etiquetas, catálogo configurable Materia/Categoría, checklists y campos personalizados.
- Adjuntos autorizados, previsualización y portadas de imagen o color.
- Preferencias personales, fondos y widget persistente.
- Importación/exportación JSON y referencias de proyectos: sprints, dependencias, recursos y costos.
- Vistas importadas y políticas informativas; automatizaciones importadas como borradores desactivados.
- Pruebas unitarias/HTTP, PostgreSQL aislado y verificación de interfaz escritorio/móvil.

No confundir almacenar un recordatorio con enviarlo, una vista importada de calendario con un
calendario visual interactivo, ni un borrador de automatización con una regla ejecutable.
La revisión de fase 0 confirmará el estado real de cada contrato y flujo; este inventario no reemplaza pruebas.

## 3. Gestión del plan

Estados: `[ ]` pendiente, `[-]` en curso, `[x]` terminado y verificado, `[!]` bloqueo documentado.
Solo una fase principal en curso. Los identificadores de tarea son estables y se usan en reportes.
Marcar tareas únicamente con evidencia. No marcar una fase terminada por haber escrito su código.

Orden acordado:

| Fase | Entrega | Dependencia |
|---|---|---|
| 0 | Base de entrega y regresiones | PR de 1.0 revisado; validar base antes de publicar 2.0 |
| 1 | Notificaciones y recordatorios | 0 |
| 2 | Sincronización y conflictos | 1 |
| 3 | Mis tareas multitablero | 2 |
| 4 | Filtros combinados y guardados | 3 |
| 5 | Calendario visual | 4 |
| 6 | Automatizaciones por eventos | 5 |
| 7 | Plantillas de tableros y tarjetas | 6 |
| 8 | Acciones masivas | 7 |
| 9 | Dashboard | 8 |
| 10 | Tareas recurrentes | 9 |
| 11 | Timeline/Gantt y carga de trabajo | 10 |
| 12 | CSV, impresión e iCalendar | 11 |
| 13 | Experiencia, rendimiento y cierre | 12 |

Una fase puede dividirse en bloques pequeños, cada uno usable y verificable. Los cambios de orden
se documentan y se consultan al usuario; no se implementan funciones de fases futuras por conveniencia.

## 4. Decisiones técnicas transversales

- Mantener `route -> validation/authentication -> controller -> service -> repository -> database`.
- Todas las consultas y eventos compartidos se autorizan por tablero y membresía vigente.
  Las vistas globales solo incluyen tableros accesibles. Un ID nunca sustituye la autorización.
- Usar transacciones para mutación y registro de eventos/notificaciones correspondientes; los
  envíos externos no se realizan dentro de transacciones abiertas de larga duración.
- Usar PostgreSQL como fuente de verdad. `localStorage` no almacena contenido compartido ni secretos.
- Adoptar un registro durable mínimo de trabajos pendientes solo para envíos/eventos que lo
  necesiten. No añadir un broker externo por anticipación. Cada trabajo tiene clave idempotente,
  estado, intentos acotados y error seguro; los procesos pueden reiniciarse sin duplicar acciones.
- No usar temporizadores en memoria como sistema de recordatorios o recurrencias en Vercel.
  Los trabajos programados requieren un invocador protegido y una cadencia verificada en el despliegue.
- Comenzar sincronización con polling incremental y backoff: es compatible con peticiones HTTP
  cortas. Evaluar un canal gestionado posteriormente si la latencia o volumen lo justifican.
  No introducir conexiones WebSocket/SSE persistentes sin validar soporte y costo del hosting.
- Introducir revisiones para las ediciones susceptibles de conflicto y respuesta 409 comprensible;
  definir cómo transicionar clientes antiguos antes de hacer obligatoria una revisión.
- Evitar N+1, usar paginación/cursor y agregaciones acotadas; medir antes de añadir caché.
- Las migraciones son nuevas, aditivas y versionadas. Nunca editar migraciones ya aplicadas ni
  reiniciar las bases local o Neon para introducir 2.0.
- Extraer módulos frontend solo en las áreas tocadas y cuando reduzca duplicación real; no
  mezclar esta entrega con un renombrado masivo de `task` ni una migración de framework.
- Preservar JSON 1.0 y variantes aceptadas. Cambiar contratos/exportación solo con pruebas de
  compatibilidad; no exportar secretos, firmas de almacenamiento o preferencias privadas de otros usuarios.

## Fase 0 — Preparación y base estable

- [ ] V2-00.1 Revisar la base del PR #1, fusionado externamente, y completar la revisión de CI del
  PR #2 posterior; fusionar este último únicamente con autorización. Si se hacen correcciones
  en 1.0, incorporarlas a la rama 2.0 sin perder historial ni modificaciones del usuario.
- [ ] V2-00.2 Confirmar que la base de destino tiene las migraciones de 1.0, incluida la 030;
  documentar backup, ambiente, conexión y responsable antes de cualquier operación de producción.
- [ ] V2-00.3 Ejecutar pruebas existentes y registrar baseline de errores, volumen de consultas,
  tiempos p50/p95, carga inicial y tamaño de payload con datos de prueba representativos.
- [ ] V2-00.4 Preparar casos: owner/admin/member/viewer, dos tableros, dos usuarios, tarjetas
  archivadas, JSON antiguo y listas pequeñas/grandes. No usar datos privados reales.
- [ ] V2-00.5 Confirmar comportamiento de sesiones, adjuntos y personalización en escritorio/móvil.
- [ ] V2-00.6 Registrar mecanismo de trabajos programados, cadencia/costo permitidos y disponibilidad
  de ambiente de pruebas. Los recordatorios automáticos no se anuncian hasta validar este mecanismo.

Salida: baseline reproducible, regresiones resueltas o explícitamente registradas y base de release
verificada. Pruebas: sintaxis, suites existentes, CI y revisión visual. No crear funciones nuevas aquí.

## Fase 1 — Notificaciones, seguimiento y recordatorios

- [ ] V2-01.1 Modelar `notifications`, destinatario, actor, tipo, recurso, fecha y lectura; añadir
  índices por destinatario/estado/fecha y clave de deduplicación. Política de retención explícita.
- [x] V2-01.2 Crear bandeja paginada, contador no leído, lectura individual y de todas.
- [ ] V2-01.3 Generar notificaciones de asignaciones, menciones, comentarios relevantes e
  invitaciones. Evitar avisos al autor por su propia acción y deduplicar destinatarios coincidentes.
- [ ] V2-01.4 Permitir seguir/dejar de seguir tarjetas; añadir seguimiento de tablero con controles
  para no convertir cada cambio en un aviso. Definir precedencia de preferencias.
- [ ] V2-01.5 Guardar preferencias por evento/canal. Canal interno primero; email opcional reutiliza
  SMTP. No hacer obligatoria una cuenta de correo para usar las notificaciones internas.
- [ ] V2-01.6 Ejecutar recordatorios desde trabajos durables, calculados con fechas actuales y zona
  horaria. Reprogramar/inactivar cuando cambia la fecha, se completa, archiva o elimina la tarjeta.
- [ ] V2-01.7 Proteger el invocador programado; limitar lote, reintentos y duración. Respetar la
  membresía y preferencias vigentes antes de enviar. Mostrar fallos sin contenido sensible.
- [ ] V2-01.8 Al perder acceso, ocultar recursos y contenido de avisos asociados; un enlace antiguo
  nunca revela el tablero. Establecer retención/purga para lectura, salida del tablero y eliminación.

Salida: asignación y mención generan un aviso único; dos canales respetan preferencias; invocaciones
duplicadas no repiten recordatorios. Pruebas: permisos, actor excluido, roles, cambio de fecha,
horario de verano, membresía revocada, scheduler caído y SMTP fallido. Migraciones previstas:
notificaciones, preferencias, seguimiento y estado durable de entregas según diseño mínimo.

## Fase 2 — Sincronización fiable y ediciones concurrentes

- [ ] V2-02.1 Definir feed incremental autorizado con cursor y límites, reutilizando actividad
  donde su contrato alcance. No exponer payloads privados ni usar timestamps como único cursor.
- [ ] V2-02.2 Añadir revisiones a las entidades editables necesarias y contrato de conflicto 409.
- [ ] V2-02.3 Refrescar tarjetas, columnas, comentarios, etiquetas, miembros y notificaciones
  sin recarga completa; evitar peticiones cuando la pestaña está oculta y hacer backoff con errores.
- [ ] V2-02.4 Recuperar desde el cursor tras reconectar. Si el historial expiró, hacer una lectura
  completa segura. No asumir que IDs de secuencia representan orden de commit: probar la carrera
  entre transacciones y elegir un cursor/protocolo que no omita eventos confirmados tarde.
- [ ] V2-02.5 Preservar borradores y formularios abiertos. Ante conflicto ofrecer revisar la versión
  actual, copiar el borrador y reintentar; no sobrescribir silenciosamente ni forzar cambios ajenos.
- [ ] V2-02.6 Mostrar estado de conexión; al revocar acceso, cancelar suscripciones, cerrar vistas
  privadas y limpiar datos en memoria. Cambiar de cuenta no reutiliza cursores de la anterior.
- [ ] V2-02.7 Definir objetivo de latencia y presupuesto de solicitudes antes de ajustar intervalos.
  Evaluar canal gestionado solo si el polling medido no alcanza el objetivo acordado.

Salida: dos sesiones reflejan cambios sin recargar, conservan borradores y detectan escrituras
concurrentes. Pruebas: desconexión, orden/repetición de eventos, transacción lenta, cursor vencido,
revocación, cambio de tablero y dos sesiones editando. Migraciones: revisiones y feed si son necesarios.

## Fase 3 — Mis tareas y navegación entre tableros

- [x] V2-03.1 Crear consulta paginada de tarjetas asignadas al usuario en tableros autorizados.
- [ ] V2-03.2 Mostrar pendientes, próximas, vencidas y completadas con reglas de fecha explícitas;
  excluir archivadas por defecto y tratar tarjetas sin fecha sin clasificarlas como vencidas.
- [ ] V2-03.3 Añadir agrupación por tablero/fecha, búsqueda y acceso al detalle sin perder contexto.
- [ ] V2-03.4 Incorporar favoritos y tableros recientes como preferencias personales, no compartidas.
- [ ] V2-03.5 Mostrar nombre de tablero y responsables sin mezclar prioridades o categorías cuyos
  catálogos son distintos. Definir qué cambios rápidos pueden hacerse desde esta vista.
- [ ] V2-03.6 Crear estados vacío, carga y error; paginar antes de descargar todos los tableros.

Salida: el usuario encuentra sus tareas de varios tableros y pierde su visibilidad al perder acceso.
Pruebas: múltiples responsables, fechas/zona horaria, archivo, tablero archivado y permisos.

## Fase 4 — Búsqueda, filtros combinados y vistas guardadas

- [ ] V2-04.1 Definir filtros tipados por lista, responsable, etiqueta, prioridad, fechas,
  completado y sin asignar. AND entre criterios; comportamiento OR dentro de selecciones documentado.
- [ ] V2-04.2 Implementar búsqueda en nombre/descripción y, como opción explícita, comentarios;
  limitar consultas, resultados y longitud. No incluir recursos fuera del tablero autorizado.
- [ ] V2-04.3 Mostrar filtros activos, conteo filtrado y Limpiar; mismo resultado en Tabla y Kanban.
- [ ] V2-04.4 Guardar vistas personales con nombre, filtros y orden; crear/editar/eliminar desde UI.
  No confundirlas con vistas de proyecto importadas; preservar estas últimas.
- [ ] V2-04.5 Permitir URL con filtros no sensibles y validar todo al abrirla. Compartir filtros
  no comparte permisos. Una vista personal no es pública por poseer su identificador.
- [ ] V2-04.6 Implementar carga progresiva por API sin falsos conteos ni omitir tarjetas al mover.
- [ ] V2-04.7 Gestionar filtros que referencian una etiqueta/categoría eliminada con aviso y limpieza.

Salida: filtros reproducibles, guardados y consistentes entre vistas. Pruebas: combinaciones, URL
manipulada, caracteres especiales, catálogos eliminados y paginación. Migración: vistas personales.

## Fase 5 — Calendario visual

- [ ] V2-05.1 Crear vistas mensual/semanal con inicio, vencimiento y tarjetas sin fecha.
- [ ] V2-05.2 Reutilizar consultas autorizadas y filtros, no un segundo conjunto de tarjetas.
- [ ] V2-05.3 Abrir/crear tarjetas desde un día y mostrar etiquetas, responsables y estado.
- [ ] V2-05.4 Cambiar fechas mediante arrastre, con alternativa de teclado/formulario y confirmación
  cuando modifica inicio/vencimiento; revertir visualmente ante error o conflicto.
- [ ] V2-05.5 Tratar zona horaria, rangos multidiarios y días sin actividad; no convertir fechas
  sin hora a UTC medianoche de forma que cambie el día visible.
- [ ] V2-05.6 Definir experiencia móvil de agenda sin exigir un calendario de escritorio comprimido.

Salida: Tabla, Kanban y Calendario muestran la misma tarjeta y las fechas se guardan correctamente.
Pruebas: cambio de mes/año, rango, DST, arrastre fallido, observador y navegación móvil.

## Fase 6 — Automatizaciones ejecutables por eventos

- [ ] V2-06.1 Diseñar reglas tipadas con disparador, condiciones y acciones permitidas; no aceptar
  JavaScript, SQL ni instrucciones libres ejecutables. Los borradores importados siguen inactivos.
- [ ] V2-06.2 Crear editor para crear, validar, activar, pausar, editar y eliminar reglas por
  administradores autorizados. Mostrar explicación y prueba de la regla antes de activarla.
- [ ] V2-06.3 Primera entrega: tarjeta creada/movida/completada; condiciones por lista/etiqueta/
  prioridad/responsable; acciones de completar, etiquetar y asignar.
- [ ] V2-06.4 Segunda entrega de la fase: mover, cambiar fecha y notificar después de verificar
  prevención de bucles. Reutilizar servicios de dominio para permisos, actividad y notificaciones.
- [ ] V2-06.5 Definir identidad ejecutora, tablero y permisos efectivos; revalidarlos en cada
  ejecución. Pausar reglas cuando su responsable pierde los permisos necesarios.
- [ ] V2-06.6 Añadir ejecuciones durables con versión de regla, causa, resultado, intentos y clave
  idempotente. Evitar duplicados, limitar profundidad/acciones y detectar ciclos entre reglas.
- [ ] V2-06.7 Mostrar historial y fallos seguros, con reintento manual autorizado cuando sea seguro.
  Aplicar límites de ejecución por tablero y lote, sin bloquear solicitudes de usuario largas.

Salida: reglas deterministas, auditables y reversibles mediante pausa; ningún borrador se activa
al importar. Pruebas: regla circular, evento duplicado, cambio de permisos, acción inválida, caída
del ejecutor y reintento. Migraciones: reglas y ejecuciones; no activar borradores históricos.

## Fase 7 — Plantillas reutilizables

- [ ] V2-07.1 Crear plantillas privadas de tablero y tarjeta con permisos y propiedad explícitos.
- [ ] V2-07.2 Elegir qué copiar: listas, etiquetas, campos, checklist y descripción; no copiar
  comentarios, actividad, firmas de archivos, membresías ni secretos.
- [ ] V2-07.3 Permitir fechas relativas o vacías; mapear catálogos al destino y revisar responsables.
- [ ] V2-07.4 Crear/editar/eliminar plantillas y previsualizar antes de instanciar.
- [ ] V2-07.5 Definir política de imágenes/adjuntos: inicialmente excluir binarios de la copia o
  usar duplicación autorizada explícita, nunca enlazar una imagen privada de otro tablero por accidente.
- [ ] V2-07.6 Incluir ejemplos genéricos opcionales sin imponer términos académicos o de industria.

Salida: una plantilla genera entidades con IDs propios y no concede acceso a personas implícitamente.
Pruebas: aislamiento, mapeo, referencias, fechas y fallo transaccional. Migración: plantillas.

## Fase 8 — Acciones masivas

- [ ] V2-08.1 Añadir selección múltiple con contador, selección de página y alcance explícito.
- [ ] V2-08.2 Permitir mover, asignar/quitar responsables, añadir/quitar etiquetas y archivar.
- [ ] V2-08.3 Confirmar acciones con efectos amplios; no añadir borrado permanente masivo inicialmente.
- [ ] V2-08.4 Crear API con cantidad máxima y revisión de permisos/revisiones de todas las tarjetas.
  Usar operación atómica por lote acotado; rechazar lotes cruzados o inválidos sin cambios parciales.
- [ ] V2-08.5 Registrar causa masiva y actividad; deduplicar avisos y limitar ejecución de reglas
  sin silenciarlas. La UI muestra resultado y ofrece reintento seguro.
- [ ] V2-08.6 Resolver selección tras cambios de filtro, paginación, archivo o eventos remotos.

Salida: ninguna tarjeta fuera de la selección cambia; error en lote no deja una parte modificada.
Pruebas: lote mixto, acceso revocado, conflicto, límites y acciones simultáneas.

## Fase 9 — Dashboard y métricas

- [ ] V2-09.1 Definir métricas antes de diseñar gráficos: estado, completadas, vencidas, sin
  responsable y carga por miembro. Explicar periodo, zona horaria y tratamiento de archivadas.
- [ ] V2-09.2 Crear dashboard por tablero, filtros temporales y acceso a las tarjetas de cada métrica.
- [ ] V2-09.3 Añadir resumen multitablero autorizado con selección explícita de tableros.
- [ ] V2-09.4 Reutilizar costos/recursos existentes cuando se quiera mostrar información financiera;
  no sumar monedas distintas ni representar estimaciones como costos reales.
- [ ] V2-09.5 Usar agregaciones paginadas/acotadas sin una consulta por tarjeta; mostrar actualización
  y estado vacío. No añadir almacenamiento analítico separado sin necesidad medida.
- [ ] V2-09.6 Mantener gráficos accesibles con alternativa tabular y colores no exclusivos.

Salida: las métricas coinciden con sus tarjetas subyacentes y nunca incluyen tableros inaccesibles.
Pruebas: conjuntos conocidos, múltiples responsables, periodos, monedas y consultas/rendimiento.

## Fase 10 — Tareas recurrentes

- [ ] V2-10.1 Modelar recurrencia diaria/semanal/mensual, zona horaria, inicio, final y límite.
  Definir qué ocurre con el día 29/30/31 y los cambios de horario antes de implementarlo.
- [ ] V2-10.2 Crear/editar/pausar/eliminar la programación desde una tarjeta/plantilla autorizada.
- [ ] V2-10.3 Cada ocurrencia genera una tarjeta nueva con clave única y referencia a la serie;
  no resetear una tarjeta completada ni borrar su historial.
- [ ] V2-10.4 Reutilizar ejecutor durable y permisos de automatizaciones, con límites de recuperación
  tras inactividad. No generar cientos de tarjetas al volver de una caída prolongada.
- [ ] V2-10.5 Definir modificación de una ocurrencia frente a ocurrencias futuras y comportamiento
  ante tablero archivado, plantilla eliminada o responsable sin permisos.
- [ ] V2-10.6 Mostrar próxima ejecución y errores; permitir reintento sin duplicar ocurrencias.

Salida: dos invocaciones simultáneas crean una sola ocurrencia y se respeta la zona horaria.
Pruebas: scheduler duplicado/caído, febrero, DST, pausa/reanudación y cambios de permisos.

## Fase 11 — Timeline/Gantt y carga de trabajo

- [ ] V2-11.1 Crear línea temporal con rangos de inicio/vencimiento y agrupación por lista/responsable.
- [ ] V2-11.2 Mostrar dependencias `finish_to_start` ya existentes y advertencias de bloqueo;
  conservar validación de ciclos y ámbito de tablero.
- [ ] V2-11.3 Cambiar fechas con control de conflicto y formularios accesibles. No desplazar
  dependencias automáticamente sin previsualización y confirmación del usuario.
- [ ] V2-11.4 Crear vista de capacidad con tareas/estimaciones asignadas por periodo; diferenciar
  conteo de tareas de horas. No inferir horas ni capacidad desde prioridad o número de tarjetas.
- [ ] V2-11.5 Definir capacidad semanal y estimaciones opcionales, reparto de tareas con varios
  responsables, días laborables y ausencias; reutilizar recursos/calendario del proyecto cuando aplique.
- [ ] V2-11.6 Ofrecer agenda/listado móvil y filtros para tableros grandes; no implementar ruta
  crítica o nivelación automática de recursos en la primera versión.

Salida: las fechas coinciden con Calendario y los indicadores de carga explican su cálculo.
Pruebas: ciclos, rangos, responsables múltiples, estimaciones ausentes, permisos y rendimiento.

## Fase 12 — CSV, impresión e iCalendar

- [ ] V2-12.1 Exportar CSV autorizado con codificación UTF-8, fechas y columnas elegibles;
  neutralizar fórmulas peligrosas para hojas de cálculo, sin cambiar el contenido almacenado.
- [ ] V2-12.2 Importar CSV con previsualización, mapeo explícito de columnas, límites y errores por
  fila. Crear tablero nuevo por defecto; no resolver personas por nombre ni conceder permisos.
- [ ] V2-12.3 Definir separador, campos multilinea, caracteres especiales, catálogos y vacíos;
  confirmar una operación atómica acotada, preservando el flujo de importación JSON.
- [ ] V2-12.4 Añadir impresión de tabla/tablero con filtros actuales, estilos legibles y exclusión
  de controles. No incluir información que el usuario no pueda consultar normalmente.
- [ ] V2-12.5 Exportar iCalendar de fechas autorizadas con UIDs estables y zonas horarias correctas.
- [ ] V2-12.6 Para suscripción de calendario, diseñar token acotado, revocable, almacenado como hash,
  con acceso revalidado y sin JWT/secretos en la URL. Advertir que compartir el enlace comparte datos.
- [ ] V2-12.7 Mantener sincronización de calendario unidireccional inicialmente; Google/Outlook
  bidireccional, webhooks/API pública y proveedores nuevos quedan fuera de este primer alcance.

Salida: CSV previsualiza/importa sin pérdidas inesperadas y un calendario revocado deja de exponer
fechas. Pruebas: caracteres/formulas, límites, archivo corrupto, token revocado, archivo JSON 1.0.

## Fase 13 — Experiencia, rendimiento y preparación de release

- [ ] V2-13.1 Mejorar arrastre táctil con alternativa explícita Mover; acciones críticas accesibles
  sin hover. Mantener tamaños táctiles y no crear scroll horizontal en modales.
- [ ] V2-13.2 Añadir atajos documentados que no se disparen al escribir y no interfieran con el
  navegador. Foco visible, trampa de foco en diálogos, retorno al control y lector de pantalla.
- [ ] V2-13.3 Recuperar borradores de formulario con privacidad definida: preferir memoria/servidor
  autorizado; advertir y pedir consentimiento si se persiste contenido local en dispositivos compartidos.
- [ ] V2-13.4 Auditar contraste, iconos, textos, carga/vacío/error y estados de conexión en todas las vistas.
- [ ] V2-13.5 Validar carga progresiva y tamaño de payload; virtualizar solo donde mediciones lo exijan.
  Documentar presupuestos de rendimiento y probar volumen representativo de tarjetas/comentarios.
- [ ] V2-13.6 Ampliar limpieza idempotente de adjuntos fallidos e imágenes de personalización
  huérfanas: registrar propiedad/referencias, periodo de gracia y comprobación antes de borrar.
  No eliminar imágenes que compartan widget/fondo o recursos de otro usuario.
- [ ] V2-13.7 Añadir observabilidad sin contenido sensible: correlación, errores, tiempos y trabajos
  fallidos. Corregir logs que pierdan mensaje/código de error sin revelar SQL o credenciales.
- [ ] V2-13.8 Revisar retención, exportación y eliminación de cuenta; preservar recursos compartidos
  de otros usuarios y definir transferencia de propiedad antes de cualquier eliminación.
- [ ] V2-13.9 Ejecutar auditoría multiusuario y suites completas; revisar UX con el usuario y cerrar
  regresiones antes del PR de 2.0. Documentar limitaciones reales y procedimiento de recuperación.

Salida: aceptación del usuario, verificación de seguridad/rendimiento, documentación completa y
release revisable. No se fusiona ni despliega automáticamente al completar esta fase.

## 5. Estrategia de datos, configuración y despliegue

- Reservar el siguiente número de migración libre al comenzar cada bloque; no precrear SQL vacío.
  Registrar tablas, índices, backfill, volumen y compatibilidad antes de aplicar cada migración.
- Aplicar primero en base local y temporal, después en ambiente de pruebas; producción solo con
  backup, conexión verificada, autorización y plan de rollback. No imprimir `DATABASE_URL`.
- Las funcionalidades programadas deben documentar cadencia garantizada y latencia real. Si la
  infraestructura no puede cumplirlas, mostrar su estado limitado y pedir decisión de despliegue.
- Actualizar un documento de variables en `docs/v2.0` a medida que se implementen, con nombres,
  propósito, obligatoriedad, valores de ejemplo seguros y validación de arranque.
- Reutilizar `DATABASE_URL`, `JWT_SECRET`, `APP_BASE_URL`, SMTP, Cloudinary, Upstash y `CRON_SECRET`.
  Este plan no incorpora nuevas variables obligatorias ni cambia valores del `.env`.
- Si se elige proveedor de tiempo real/scheduler, registrar costo, permisos, retención y secretos
  necesarios antes de integrarlo. No decidir proveedor ni crear cuentas desde este plan.
- El rollback de aplicación debe contemplar migraciones aditivas ya aplicadas, trabajos pendientes,
  reglas activas y compatibilidad con clientes antiguos; no bajar migraciones borrando datos.
- Usar activación controlada de funciones con efectos externos o automáticos. Importar datos nunca
  activa reglas ni calendarios compartidos sin consentimiento explícito.

## 6. Pruebas obligatorias por bloque

1. Sintaxis/lint configurado y unitarias de reglas puras y servicios.
2. Integración HTTP y PostgreSQL en base temporal: validación, roles, scope y transacciones.
3. E2E del flujo feliz y un fallo significativo, con API real cuando el ambiente lo permita;
   distinguir explícitamente las pruebas con proveedores simulados de las pruebas de integración real.
4. Revisión visual en escritorio/móvil y temas claro/oscuro; teclado y estados accesibles.
5. Regresión de importación/exportación, archivos, portadas, widget y catálogos existentes.
6. Procesos durables: duplicados, carreras, reinicios, idempotencia, reintentos y acceso revocado.
7. Sin secretos, contenido personal ni firmas de archivos en logs, capturas o documentos.

## 7. Registro de ejecución y definición de terminado

Para cada fase, completar al empezar y cerrar:

```text
Fase / bloque / tarea:
Estado:
Inicio / finalización:
Rama y base:
Criterios de aceptación:
Archivos y contratos afectados:
Migraciones y configuración:
Decisiones y riesgos:
Pruebas ejecutadas y resultados:
Revisión manual del usuario:
Pendientes / limitaciones:
Commit / PR: solo cuando el usuario los autorice.
```

Una fase termina cuando cumple su salida, pasa las pruebas relevantes, no deja controles ficticios,
incluye documentación y migraciones verificadas, conserva datos/permisos y registra la revisión
manual pendiente o completada. La preparación de este plan no marca ninguna fase como implementada.

## 8. Fuera del primer alcance

Aplicaciones móviles nativas, modo offline con escrituras, marketplace de plugins, ERP/CRM,
IA que modifica datos automáticamente, colaboración en texto carácter por carácter, integraciones
bidireccionales complejas y motor de automatización con código arbitrario. Solo se reconsideran con
caso de uso, presupuesto y autorización nuevos. No se requieren para completar este plan.

## 9. Referencias de producto

Son inspiración funcional, no compromisos de copiar precios, límites ni arquitectura:

- [Vistas de Trello](https://trello.com/views).
- [Calendario de Trello](https://support.atlassian.com/trello/docs/calendar-view).
- [Vistas multitablero de Trello](https://trello.com/en/views/workspace).
- [Dashboards de monday](https://support.monday.com/hc/en-us/articles/360002187819-The-Dashboards).
- [Documentación de work management de monday](https://support.monday.com/hc/en-us/p/work-management).
