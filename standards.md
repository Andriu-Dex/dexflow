# 🧱 Estándares de Arquitectura, Patrones y Calidad de Código

El proyecto deberá construirse siguiendo buenas prácticas de ingeniería de software, priorizando:

* Claridad.
* Seguridad.
* Mantenibilidad.
* Testabilidad.
* Consistencia.
* Bajo acoplamiento.
* Responsabilidades bien definidas.
* Facilidad para evolucionar el sistema.

Sin embargo, estos principios deberán aplicarse con criterio.

> **El objetivo no es utilizar la mayor cantidad posible de patrones, capas o tecnologías, sino utilizar únicamente aquellas que resuelvan problemas reales del proyecto.**

Se evitará deliberadamente la sobreingeniería.

---

# 1. Principio General: Simple, Claro y Extensible

Toda decisión técnica deberá intentar cumplir con esta prioridad:

```text
Correcto
   ↓
Seguro
   ↓
Claro
   ↓
Mantenible
   ↓
Escalable
   ↓
Optimizado
```

No se optimizará anticipadamente código que todavía no presenta problemas de rendimiento.

Tampoco se crearán abstracciones únicamente porque "podrían ser útiles en el futuro".

Antes de introducir una nueva capa, patrón, dependencia o servicio externo deberá existir una razón concreta.

Una abstracción será considerada útil cuando:

* reduzca duplicación real;
* facilite pruebas;
* desacople una integración externa;
* encapsule una regla de negocio;
* simplifique código complejo;
* permita cambiar una dependencia con impacto limitado.

No se crearán abstracciones únicamente para esconder operaciones simples.

---

# 2. Idioma del Proyecto

Todo el código fuente deberá estar escrito en **inglés**.

Esto incluye:

```text
Variables
Functions
Classes
Files
Folders
Database tables
Database columns
API endpoints
Constants
Enums
Error codes
Comments técnicos
Commit messages
Tests
Documentation técnica interna
```

Ejemplo correcto:

```js
const userRepository = new UserRepository();

async function createTask() {}

const resetTokenExpiresAt = new Date();
```

Evitar:

```js
const repositorioUsuario = ...;

async function crearTarea() {}

const fechaExpiracionToken = ...;
```

---

## Interfaz de usuario

La interfaz visible inicialmente estará en:

```text
Español
```

pero deberá diseñarse desde el inicio para soportar:

```text
Español
English
```

El código nunca deberá utilizar directamente textos visibles como parte de la lógica.

Evitar:

```js
button.textContent = 'Guardar tarea';
```

Preferir:

```js
button.textContent = t('tasks.save');
```

Ejemplo de recursos:

```json
{
  "tasks": {
    "save": "Guardar tarea",
    "delete": "Eliminar tarea",
    "edit": "Editar tarea"
  }
}
```

y:

```json
{
  "tasks": {
    "save": "Save task",
    "delete": "Delete task",
    "edit": "Edit task"
  }
}
```

La aplicación deberá permitir agregar nuevos idiomas sin modificar la lógica de negocio.

---

# 3. Internacionalización (i18n)

La internacionalización deberá implementarse de manera sencilla.

Inicialmente:

```text
es
en
```

No será necesario introducir una plataforma externa de traducciones.

Podrá utilizarse una estructura como:

```text
locales/
├── es.json
└── en.json
```

o módulos JavaScript equivalentes.

Los textos visibles deberán identificarse mediante claves estables:

```text
auth.login.title
auth.login.invalidCredentials

tasks.create
tasks.delete.confirmation

settings.language
settings.appearance
```

No utilizar el texto traducido como identificador interno.

Incorrecto:

```js
if (status === 'Finalizado') {}
```

Correcto:

```js
if (status === 'done') {}
```

Y posteriormente:

```text
done → Finalizado
done → Done
```

La lógica trabaja con valores internos estables y la interfaz traduce esos valores.

---

# 4. Fechas, Horas y Zona Horaria

Las fechas internas deberán tratarse de forma independiente al idioma de la interfaz.

Siempre que corresponda, los timestamps deberán almacenarse en UTC.

Para timestamps nuevos se preferirá PostgreSQL:

```sql
TIMESTAMPTZ
```

en lugar de depender de horarios locales del servidor.

La interfaz será responsable de mostrar la fecha en el formato correspondiente al usuario.

Ejemplo:

```text
Español:
21/08/2026

English:
08/21/2026
```

La lógica no deberá depender del texto formateado de una fecha.

---

# 5. Arquitectura General

El backend seguirá una arquitectura por capas sencilla:

```text
HTTP Request
     │
     ▼
Route
     │
     ▼
Middleware
     │
     ▼
Controller
     │
     ▼
Service
     │
     ├──── Repository ──── PostgreSQL
     │
     └──── Adapter ─────── External Service
```

Cada capa deberá tener una responsabilidad clara.

---

# 6. Routes

Las rutas solamente deberán definir:

* endpoint;
* método HTTP;
* middlewares;
* controller responsable.

Ejemplo:

```js
router.post(
  '/tasks',
  authenticate,
  validate(createTaskSchema),
  taskController.create
);
```

Las rutas no deberán contener:

* SQL;
* reglas de negocio;
* operaciones de Cloudinary;
* generación de JWT;
* lógica compleja.

---

# 7. Controllers

Los controllers representan la frontera HTTP de la aplicación.

Sus responsabilidades serán:

* recibir parámetros HTTP;
* obtener información de `req`;
* llamar al service correspondiente;
* establecer status HTTP;
* devolver la respuesta;
* delegar errores al manejador central.

Ejemplo:

```js
async function create(req, res, next) {
  try {
    const task = await taskService.create({
      userId: req.user.id,
      input: req.body
    });

    return res.status(201).json({
      data: task
    });
  } catch (error) {
    next(error);
  }
}
```

Un controller no deberá contener:

```text
SQL
Reglas complejas
Validación manual extensa
Integraciones externas
```

Los controllers deberán permanecer pequeños.

---

# 8. Service Layer

Los services contendrán las reglas de negocio.

Por ejemplo:

```text
¿Puede este usuario modificar esta tarea?
¿Puede eliminarse esta columna?
¿Existe ya esta materia?
¿Puede esta imagen asociarse con esta tarea?
¿Debe revocarse este token?
```

Ejemplo conceptual:

```js
async function createTask({ userId, input }) {
  const column = await columnRepository.findById(input.columnId);

  if (!column || column.userId !== userId) {
    throw new ForbiddenError();
  }

  return taskRepository.create({
    userId,
    ...input
  });
}
```

El service podrá coordinar varios repositories o adapters cuando una operación lo necesite.

---

# 9. Repository Pattern

El acceso a PostgreSQL se encapsulará en repositories.

Ejemplo:

```text
UserRepository
TaskRepository
ColumnRepository
ImageRepository
SubjectRepository
PriorityRepository
```

Un repository deberá encargarse principalmente de:

```text
SELECT
INSERT
UPDATE
DELETE
```

y transformación básica de datos provenientes de PostgreSQL.

Ejemplo:

```js
async function findById(id) {
  const result = await pool.query(
    `
      SELECT *
      FROM tasks
      WHERE id = $1
    `,
    [id]
  );

  return result.rows[0] ?? null;
}
```

Los repositories no deberán contener reglas de negocio complejas.

---

# 10. Adapter Pattern para Servicios Externos

Las integraciones externas deberán encapsularse detrás de adapters sencillos.

Ejemplos:

```text
CloudinaryAdapter
GoogleAuthAdapter
RateLimitStore
```

Esto evita que los services dependan directamente de los SDK de proveedores externos.

Ejemplo:

```js
await cloudinaryAdapter.deleteAsset(publicId);
```

en lugar de distribuir llamadas como:

```js
cloudinary.uploader.destroy(...)
```

por diferentes partes de la aplicación.

La ventaja es que si cambia un proveedor externo, el impacto estará concentrado en una parte pequeña del código.

No será necesario crear interfaces abstractas o factories complejas mientras exista una sola implementación.

---

# 11. Dependency Injection Ligera

Se utilizará Dependency Injection cuando ayude a desacoplar componentes o facilitar tests.

No se incorporará inicialmente ningún contenedor complejo de inyección de dependencias.

Ejemplo:

```js
const taskService = createTaskService({
  taskRepository,
  columnRepository
});
```

Esto permite sustituir dependencias durante pruebas sin introducir un framework adicional.

---

# 12. Middleware Pattern

Los comportamientos HTTP transversales deberán implementarse mediante middleware.

Ejemplos:

```text
Authentication
Authorization
Validation
Rate limiting
Request logging
Error handling
CORS
Security headers
```

Esto evita repetir la misma lógica en múltiples controllers.

---

# 13. Validación de Entrada

Nunca se confiará directamente en:

```text
req.body
req.params
req.query
headers
cookies
```

Toda entrada externa deberá considerarse potencialmente inválida.

Se implementará una capa centralizada de validación mediante schemas.

Ejemplo conceptual:

```js
createTaskSchema
updateTaskSchema
loginSchema
registerSchema
```

Podrá utilizarse una librería pequeña y madura como:

```text
Zod
```

o una alternativa equivalente.

Ejemplo:

```js
const createTaskSchema = z.object({
  name: z.string().trim().min(1).max(255),
  columnId: z.number().int().positive()
});
```

La validación HTTP comprobará forma y tipos.

Las reglas de negocio continuarán dentro de los services.

---

# 14. DTOs y Datos Expuestos

La API no deberá devolver automáticamente filas completas de PostgreSQL.

Especialmente en usuarios.

Evitar:

```js
res.json(user);
```

si `user` contiene:

```text
password_hash
reset_token_hash
google_id
```

Se utilizarán transformaciones explícitas o DTOs sencillos.

Ejemplo:

```js
function toPublicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl
  };
}
```

Esto ayuda a controlar exactamente qué información sale de la aplicación.

---

# 15. Manejo Centralizado de Errores

No se devolverán errores arbitrarios desde cada endpoint.

La aplicación utilizará errores de dominio sencillos.

Ejemplos:

```text
ValidationError
UnauthorizedError
ForbiddenError
NotFoundError
ConflictError
RateLimitError
```

Todos terminarán en un middleware central.

Conceptualmente:

```js
app.use(errorHandler);
```

El cliente recibirá una estructura consistente.

Ejemplo:

```json
{
  "error": {
    "code": "TASK_NOT_FOUND",
    "message": "No se encontró la tarea solicitada."
  }
}
```

Internamente el código seguirá siendo:

```text
TASK_NOT_FOUND
```

La traducción del mensaje visible podrá adaptarse al idioma del usuario.

---

# 16. No Exponer Detalles Internos

En producción no deberán enviarse al navegador:

```text
SQL errors
Stack traces
File system paths
Database credentials
Cloudinary secrets
Redis credentials
Internal exception details
```

Los errores inesperados se registrarán internamente pero el usuario recibirá un mensaje seguro y genérico.

---

# 17. SQL Parametrizado

Todas las consultas SQL deberán utilizar parámetros.

Correcto:

```js
await pool.query(
  `
    SELECT *
    FROM users
    WHERE email = $1
  `,
  [email]
);
```

Nunca:

```js
await pool.query(
  `SELECT * FROM users WHERE email = '${email}'`
);
```

Esto será una regla obligatoria.

---

# 18. Transacciones

Se utilizarán transacciones PostgreSQL cuando una operación lógica necesite modificar varios registros y deba completarse de manera atómica.

Ejemplo:

```text
Crear usuario
+
Crear configuración inicial
+
Crear columnas iniciales
```

Podrá implementarse mediante:

```sql
BEGIN;
...
COMMIT;
```

y:

```sql
ROLLBACK;
```

si ocurre un error.

No se envolverá cada operación simple dentro de una transacción innecesariamente.

---

# 19. Ownership y Autorización

No será suficiente comprobar que un recurso existe.

También deberá comprobarse que pertenece al usuario autenticado.

Ejemplo incorrecto:

```sql
SELECT *
FROM tasks
WHERE id = $1;
```

cuando se necesita autorización.

Preferir:

```sql
SELECT *
FROM tasks
WHERE id = $1
AND user_id = $2;
```

Este principio deberá aplicarse a:

```text
Tasks
Columns
Subjects
Priorities
Images
Settings
```

Siempre que sea posible, la autorización deberá restringirse también desde la consulta SQL.

Esto reduce el riesgo de IDOR y acceso cruzado entre usuarios.

---

# 20. Configuración Centralizada

Las variables de entorno deberán leerse desde una única capa de configuración.

Ejemplo:

```text
config/
└── env.js
```

No deberán aparecer llamadas dispersas como:

```js
process.env.JWT_SECRET
```

por toda la aplicación.

Preferir:

```js
config.jwt.secret
```

La aplicación deberá validar las variables obligatorias al arrancar.

Si falta una configuración crítica:

```text
DATABASE_URL
JWT_SECRET
CLOUDINARY_API_SECRET
```

la aplicación deberá fallar inmediatamente en lugar de iniciar parcialmente configurada.

---

# 21. Estructura Recomendada del Backend

```text
src/
│
├── config/
│   ├── env.js
│   ├── database.js
│   ├── cloudinary.js
│   └── redis.js
│
├── routes/
│   ├── auth.routes.js
│   ├── tasks.routes.js
│   ├── columns.routes.js
│   ├── subjects.routes.js
│   ├── priorities.routes.js
│   ├── images.routes.js
│   └── settings.routes.js
│
├── controllers/
│   ├── auth.controller.js
│   ├── tasks.controller.js
│   ├── columns.controller.js
│   ├── images.controller.js
│   └── ...
│
├── services/
│   ├── auth.service.js
│   ├── tasks.service.js
│   ├── columns.service.js
│   ├── images.service.js
│   └── ...
│
├── repositories/
│   ├── users.repository.js
│   ├── tasks.repository.js
│   ├── columns.repository.js
│   ├── images.repository.js
│   └── ...
│
├── integrations/
│   ├── cloudinary.adapter.js
│   ├── google.adapter.js
│   └── rate-limit.adapter.js
│
├── middlewares/
│   ├── authenticate.middleware.js
│   ├── validate.middleware.js
│   ├── rate-limit.middleware.js
│   ├── request-logger.middleware.js
│   └── error-handler.middleware.js
│
├── validators/
│   ├── auth.schemas.js
│   ├── task.schemas.js
│   ├── column.schemas.js
│   └── image.schemas.js
│
├── errors/
│   ├── AppError.js
│   └── error-codes.js
│
├── mappers/
│   ├── user.mapper.js
│   └── task.mapper.js
│
├── utils/
│   ├── crypto.js
│   └── logger.js
│
├── app.js
└── server.js
```

Esta estructura podrá simplificarse si algunos módulos siguen siendo pequeños.

No será obligatorio crear un archivo por cada concepto si únicamente contiene unas pocas líneas.

---

# 22. Organización por Dominio cuando el Proyecto Crezca

La estructura anterior será suficiente inicialmente.

Si el proyecto crece significativamente, podrá evolucionarse gradualmente hacia módulos por dominio.

Ejemplo:

```text
modules/
├── auth/
├── tasks/
├── catalog/
├── images/
└── users/
```

No se realizará esta migración anticipadamente.

Solamente deberá hacerse cuando la cantidad de archivos haga que la organización actual resulte difícil de navegar.

---

# 23. Convenciones de Nombres

Se mantendrán convenciones consistentes.

## JavaScript

Variables y funciones:

```text
camelCase
```

Ejemplo:

```js
currentUser
createTask()
getUserByEmail()
```

Clases:

```text
PascalCase
```

Ejemplo:

```js
AppError
CloudinaryAdapter
```

Constantes globales:

```text
UPPER_SNAKE_CASE
```

Ejemplo:

```js
MAX_UPLOAD_SIZE
DEFAULT_PAGE_SIZE
```

---

## PostgreSQL

Tablas y columnas:

```text
snake_case
```

Ejemplo:

```text
users
revoked_tokens
created_at
position_order
```

---

## Archivos

Se utilizará una convención consistente.

Por ejemplo:

```text
task.service.js
task.repository.js
task.controller.js
task.routes.js
```

No mezclar diferentes estilos arbitrariamente.

---

# 24. Código Autoexplicativo

Se preferirá código legible antes que comentarios extensos.

Evitar:

```js
// Increment user attempts by one
attempts++;
```

Los comentarios deberán explicar principalmente:

```text
¿Por qué?
```

y no:

```text
¿Qué hace esta línea?
```

Un comentario será especialmente útil cuando exista:

* una decisión de seguridad;
* una limitación de proveedor;
* una solución poco intuitiva;
* una regla de negocio compleja.

---

# 25. Funciones Pequeñas y Responsabilidades Claras

Se evitarán funciones excesivamente grandes.

Una función deberá intentar resolver una responsabilidad concreta.

Si una función:

```text
valida
consulta DB
genera JWT
envía emails
sube archivos
crea logs
y devuelve HTTP
```

probablemente contiene demasiadas responsabilidades.

No se impondrá un límite artificial de líneas.

La separación deberá realizarse cuando mejore claramente la comprensión o reutilización.

---

# 26. Evitar Duplicación con Criterio

Se seguirá DRY:

```text
Don't Repeat Yourself
```

pero sin exagerarlo.

Dos fragmentos parecidos no necesariamente necesitan una abstracción inmediata.

Una buena regla práctica será:

> Si la misma lógica relevante aparece repetida varias veces y cambia por la misma razón, deberá extraerse.

Esto evita crear helpers prematuramente.

---

# 27. SOLID con Moderación

Se aplicarán los principios SOLID cuando aporten claridad.

Especialmente:

### Single Responsibility Principle

Cada módulo debe tener una razón principal para cambiar.

### Dependency Inversion

Los services no deberían depender innecesariamente de detalles específicos de proveedores externos.

### Interface Segregation

No se crearán dependencias gigantes cuando un componente solamente necesite una pequeña operación.

Sin embargo, SOLID no implicará crear:

```text
IUserRepository
IUserService
AbstractUserFactory
UserRepositoryFactory
```

si solamente existe una implementación y no aportan valor real.

---

# 28. KISS

Se seguirá:

```text
Keep It Simple
```

Cuando existan dos soluciones correctas, se preferirá la más sencilla de entender y mantener.

---

# 29. YAGNI

Se seguirá:

```text
You Aren't Gonna Need It
```

No se implementarán funcionalidades hipotéticas.

Ejemplos de cosas que no deberán añadirse sin necesidad real:

```text
Microservices
Event Sourcing
CQRS
Message Brokers
Complex dependency injection containers
Distributed locks
Multiple database replicas
Custom caching layers
Plugin systems
Advanced permission engines
```

---

# 30. No Implementar Clean Architecture de Forma Dogmática

El proyecto podrá adoptar ideas de:

```text
Clean Architecture
Hexagonal Architecture
Domain-Driven Design
```

como separación de responsabilidades y aislamiento de infraestructura.

Sin embargo, no se implementarán todas sus capas formalmente.

No será necesario crear:

```text
Entities
UseCases
Gateways
Ports
Presenters
Interactors
Factories
```

para cada operación sencilla.

La arquitectura debe ayudar al proyecto, no convertirse en el proyecto.

---

# 31. API REST Consistente

Los endpoints deberán seguir una estructura coherente.

Ejemplos:

```text
GET    /api/tasks
GET    /api/tasks/:id
POST   /api/tasks
PATCH  /api/tasks/:id
DELETE /api/tasks/:id
```

Evitar:

```text
POST /api/getTasks
POST /api/deleteTask
POST /api/updateTask
```

Los verbos HTTP deberán expresar la operación.

---

# 32. Códigos HTTP

Se utilizarán correctamente:

```text
200 OK
201 Created
204 No Content
400 Bad Request
401 Unauthorized
403 Forbidden
404 Not Found
409 Conflict
422 Unprocessable Content
429 Too Many Requests
500 Internal Server Error
```

No deberá responderse siempre `200` incluyendo errores dentro del cuerpo.

---

# 33. Formato Consistente de API

Las respuestas exitosas podrán seguir una estructura estable.

Ejemplo:

```json
{
  "data": {
    "id": 42,
    "name": "Prepare presentation"
  }
}
```

Errores:

```json
{
  "error": {
    "code": "TASK_NOT_FOUND",
    "message": "No se encontró la tarea solicitada."
  }
}
```

No será necesario envolver excesivamente todas las respuestas si no aporta valor, pero sí mantener consistencia en todo el backend.

---

# 34. Paginación

Las colecciones que potencialmente puedan crecer deberán permitir paginación cuando sea necesario.

No es necesario implementar paginación en absolutamente todos los catálogos pequeños.

Sí deberá considerarse para conjuntos potencialmente grandes, como:

```text
Tasks
Deleted tasks
Images
Activity history
```

si llegan a crecer significativamente.

---

# 35. Logging

No deberán mantenerse `console.log()` dispersos como mecanismo principal de observabilidad en producción.

Se utilizará un logger centralizado.

Los logs deberán incluir contexto relevante:

```text
requestId
userId
operation
errorCode
timestamp
```

Nunca deberán incluir:

```text
Passwords
JWT completos
Reset tokens
Cloudinary secrets
Redis tokens
Authorization headers
```

---

# 36. Request ID

Cada solicitud podrá recibir un identificador único.

Ejemplo:

```text
requestId
```

Esto permitirá relacionar errores entre diferentes logs.

No deberá construirse un sistema complejo de tracing distribuido mientras la aplicación siga siendo pequeña.

---

# 37. Seguridad por Defecto

Toda nueva funcionalidad deberá asumir:

```text
Private by default
```

Un usuario solamente podrá acceder a sus propios recursos salvo que explícitamente exista una característica pública.

La autorización deberá comprobarse en el backend independientemente de que la interfaz esconda determinados botones.

La seguridad del frontend nunca sustituye la seguridad del servidor.

---

# 38. Principio de Mínimo Privilegio

Las credenciales, tokens y servicios deberán disponer únicamente de los permisos necesarios.

Los secretos nunca deberán aparecer:

```text
en Git
en HTML
en JavaScript del navegador
en logs
en respuestas de error
```

---

# 39. Dependencias

Antes de añadir una nueva dependencia deberá preguntarse:

```text
¿Resuelve un problema suficientemente complejo?
¿Es mantenida?
¿Tiene una comunidad razonable?
¿Reduce realmente código o riesgo?
¿Podemos resolverlo claramente sin ella?
```

No se instalará una librería para operaciones triviales.

Por otro lado, tampoco se implementarán manualmente componentes críticos de seguridad que ya cuentan con librerías maduras.

Ejemplos donde sí se preferirá una librería:

```text
bcrypt
JWT
Google token verification
Schema validation
Cloudinary SDK
```

---

# 40. Versionado de Dependencias

El proyecto deberá mantener:

```text
package-lock.json
```

dentro del repositorio.

Las dependencias deberán actualizarse periódicamente, especialmente aquellas relacionadas con seguridad.

No se realizarán actualizaciones mayores automáticamente sin pruebas.

---

# 41. ESLint y Formateo

El proyecto deberá utilizar reglas automáticas de estilo.

Se utilizará:

```text
ESLint
```

y podrá utilizarse:

```text
Prettier
```

para mantener formato consistente.

El formato no deberá depender de preferencias manuales de cada desarrollador.

---

# 42. Código Limpio

Antes de considerar una funcionalidad terminada deberá eliminarse:

```text
Código muerto
Imports no utilizados
console.log temporales
TODO obsoletos
Funciones duplicadas
Variables innecesarias
Comentarios incorrectos
```

---

# 43. Tests

Las pruebas deberán priorizar comportamiento importante.

No se perseguirá inicialmente un porcentaje artificial de cobertura.

Se priorizarán:

### Unit Tests

Principalmente para:

```text
Services
Validation
Security helpers
Business rules
```

### Integration Tests

Para:

```text
Repositories
Database behavior
Authentication flows
```

### API Tests

Para endpoints críticos:

```text
Login
Register
Password reset
Tasks
Authorization
Uploads
```

El objetivo será cubrir aquello cuyo fallo pueda causar:

```text
Pérdida de datos
Problemas de seguridad
Acceso cruzado
Errores de negocio importantes
```

---

# 44. No Testear Implementación Interna Innecesariamente

Las pruebas deberán centrarse en comportamiento.

Evitar tests que fallen únicamente porque una función interna fue reorganizada sin cambiar comportamiento.

Esto facilita refactorizaciones.

---

# 45. Migraciones de Base de Datos

Los cambios futuros en PostgreSQL deberán gestionarse mediante migraciones versionadas.

No deberán modificarse manualmente tablas de producción sin registrar los cambios.

Ejemplo:

```text
migrations/
├── 001_initial_schema.sql
├── 002_add_images_asset_id.sql
└── 003_add_task_indexes.sql
```

Cada cambio estructural deberá poder reproducirse.

---

# 46. Seed Data

Los datos iniciales o de desarrollo deberán estar separados de las migraciones.

Ejemplo:

```text
seeds/
```

Las migraciones definen estructura.

Los seeds proporcionan datos iniciales o de prueba.

---

# 47. Entornos Separados

Deberán diferenciarse como mínimo:

```text
Development
Production
```

Cuando sea necesario también podrá existir:

```text
Test
Preview
```

Nunca deberán utilizarse credenciales o datos reales de producción durante pruebas locales.

---

# 48. Git

El control de versiones deberá mantener commits pequeños y comprensibles.

Los mensajes se escribirán en inglés.

Ejemplos:

```text
feat: add task soft delete

fix: prevent cross-user image access

refactor: extract Cloudinary adapter

test: add password reset integration tests
```

Se recomienda seguir una variante sencilla de:

```text
Conventional Commits
```

sin convertirlo en una obligación burocrática excesiva.

---

# 49. Branches

Para un proyecto personal no será necesario implementar un Git Flow complejo.

Una estructura suficiente será:

```text
main
feature/*
fix/*
```

`main` deberá representar código desplegable.

---

# 50. Pull Requests y Revisión

Aunque inicialmente exista un solo desarrollador, los cambios importantes deberán revisarse antes de integrarlos.

La revisión deberá comprobar principalmente:

```text
Correctness
Security
Readability
Tests
Database implications
Unnecessary complexity
```

---

# 51. Documentación

El repositorio deberá incluir como mínimo un:

```text
README.md
```

con:

* propósito del proyecto;
* requisitos;
* instalación;
* configuración;
* variables de entorno;
* ejecución local;
* arquitectura básica;
* migraciones;
* tests;
* despliegue.

No será necesario documentar cada función trivial.

Las decisiones técnicas importantes sí deberán quedar documentadas.

---

# 52. Architecture Decision Records cuando sea necesario

Las decisiones particularmente importantes podrán registrarse brevemente.

Por ejemplo:

```text
docs/decisions/
```

con documentos pequeños como:

```text
001-use-neon.md
002-cloudinary-direct-upload.md
```

Esto solamente deberá utilizarse para decisiones que realmente necesiten contexto futuro.

No se documentará cada decisión trivial.

---

# 53. Accesibilidad

La interfaz deberá utilizar HTML semántico siempre que sea posible.

Se deberán considerar:

```text
Labels en formularios
Keyboard navigation
Focus visible
ARIA cuando sea necesario
Contraste suficiente
Textos alternativos
```

Los elementos interactivos deberán poder utilizarse sin depender exclusivamente del mouse.

Esto es especialmente importante para Drag and Drop.

Siempre que sea viable deberá existir una alternativa accesible para mover elementos mediante teclado o controles explícitos.

---

# 54. Responsive Design

La interfaz deberá funcionar correctamente al menos en:

```text
Desktop
Tablet
Mobile
```

No se crearán interfaces completamente separadas.

Se utilizará diseño responsive.

---

# 55. Estado del Frontend

Mientras el frontend siga siendo Vanilla JavaScript, no se introducirá una librería global de estado sin necesidad.

El estado deberá mantenerse tan local como sea posible.

Si en el futuro la complejidad del frontend aumenta considerablemente, podrá reevaluarse la arquitectura.

---

# 56. DOM Seguro

No se utilizará `innerHTML` con información no confiable.

Preferir:

```js
element.textContent = value;
```

y creación segura de elementos DOM.

Los valores recibidos de PostgreSQL no deberán considerarse seguros solamente porque hayan pasado por el backend.

---

# 57. Performance

Las optimizaciones deberán basarse preferiblemente en evidencia.

Antes de introducir:

```text
Caching
Redis adicional
Query optimizations complejas
Denormalización
Lazy loading especializado
```

se deberá identificar primero un problema real.

Sí deberán implementarse desde el inicio optimizaciones baratas y obvias como:

```text
Índices correctos
Queries específicas
Evitar N+1 queries
No seleccionar columnas innecesarias
Compresión y CDN para imágenes
```

---

# 58. Consultas SQL

Evitar:

```sql
SELECT *
```

en endpoints sensibles o consultas donde solo se necesitan determinadas columnas.

Preferir:

```sql
SELECT
  id,
  name,
  due_date,
  column_id
FROM tasks
WHERE user_id = $1;
```

cuando sea razonable.

Esto también reduce el riesgo de exponer columnas nuevas accidentalmente en el futuro.

---

# 59. N+1 Queries

Se evitarán patrones como:

```text
1 query para tareas
+
1 query adicional por cada tarea
```

cuando una consulta o pequeño conjunto de consultas pueda resolverlo eficientemente.

No se intentará convertir todas las consultas en joins gigantes.

La legibilidad seguirá siendo importante.

---

# 60. Idempotencia

Las operaciones donde una repetición accidental pueda producir efectos incorrectos deberán diseñarse cuidadosamente.

Ejemplos:

```text
Cloudinary callbacks
Password reset
Account deletion
External service retries
```

Cuando sea relevante, repetir una operación no deberá producir datos duplicados o resultados inconsistentes.

---

# 61. Feature Flags solo cuando sean necesarias

No se implementará inicialmente una plataforma de feature flags.

Para cambios temporales simples podrá utilizarse configuración.

Una solución especializada solamente deberá introducirse si realmente aparecen múltiples funcionalidades experimentales o despliegues graduales.

---

# 62. Compatibilidad y Migraciones

Las actualizaciones importantes deberán intentar mantener compatibilidad durante el período necesario.

Por ejemplo, una migración no deberá asumir que todo el código nuevo y la base de datos cambian exactamente al mismo milisegundo si el mecanismo de despliegue puede producir una breve coexistencia entre versiones.

Para la escala inicial del proyecto será suficiente mantener migraciones simples y ordenadas.

---

# 63. Definición de Terminado

Una funcionalidad no deberá considerarse terminada únicamente porque funcione visualmente.

Antes de completarla se deberá revisar:

```text
✓ Funciona correctamente
✓ Entrada validada
✓ Autorización comprobada
✓ Manejo de errores
✓ No expone datos sensibles
✓ Código legible
✓ Sin duplicación significativa
✓ Tests relevantes
✓ Compatible con español e inglés cuando tenga texto visible
✓ No introduce dependencias innecesarias
✓ No introduce sobreingeniería
```

---

# 64. Checklist para Nuevas Abstracciones

Antes de crear una nueva capa, clase, helper, patrón o servicio deberá hacerse esta pregunta:

> **¿Qué problema concreto resuelve esto hoy?**

Si la respuesta principal es:

```text
"por si algún día..."
```

probablemente todavía no sea necesario.

Una abstracción deberá existir cuando simplifique el sistema actual, no solamente un sistema hipotético.

---

# 65. Patrones que Sí se Utilizarán

El proyecto utilizará principalmente:

```text
Layered Architecture
Service Layer
Repository Pattern
Adapter Pattern
Middleware Pattern
Dependency Injection ligera
DTO / Mapping
Centralized Error Handling
Configuration Pattern
```

Todos aplicados de manera pragmática.

---

# 66. Patrones y Arquitecturas que NO se Implementarán Inicialmente

No se utilizarán sin una necesidad demostrada:

```text
Microservices
CQRS
Event Sourcing
Full Domain-Driven Design
Full Hexagonal Architecture
Complex Clean Architecture
Enterprise Service Bus
Message Brokers
Distributed Transactions
Custom Dependency Injection Container
Factories innecesarias
Interfaces para cada clase
Generic Repository Pattern
Multiple abstraction layers over PostgreSQL
```

Esto no significa que sean malas herramientas.

Significa que actualmente no resuelven un problema proporcional a la complejidad que introducirían.

---

# 67. Principio Técnico Final

Toda la implementación deberá seguir esta filosofía:

> **Código profesional no significa código complicado.**

Un sistema bien construido debe ser fácil de leer, modificar, probar y operar.

La arquitectura deberá permanecer suficientemente estructurada para crecer, pero suficientemente sencilla para que un desarrollador pueda seguir una solicitud desde:

```text
Route
  ↓
Controller
  ↓
Service
  ↓
Repository / Adapter
```

sin atravesar una cantidad innecesaria de abstracciones.

El objetivo final será construir un software:

```text
Seguro
Consistente
Mantenible
Testeable
Internacionalizable
Escalable
Comprensible
```

pero siempre evitando convertir problemas simples en soluciones complejas.
