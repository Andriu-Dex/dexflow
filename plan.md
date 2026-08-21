# Plan de Implementación Final: Backend PostgreSQL, Auth, Catálogos Dinámicos y Despliegue

Este plan detalla la transformación de la aplicación a una arquitectura cliente-servidor profesional, escalable y mantenible, evitando sobreingeniería y aplicando principios SOLID, normalización en Tercera Forma Normal (3FN) y buenas prácticas de seguridad.

---

## ⚠️ User Review Required

Revisar los siguientes componentes clave antes de comenzar la implementación:

### 1. Sistema de Autenticación Completo y Seguridad

* **Inicio de sesión y Registro:** Correo y contraseña utilizando hashing seguro mediante `bcrypt`.
* **Sesiones:** Autenticación mediante JWT.
* **Revocación de Sesiones:** Se implementará una tabla `revoked_tokens` para almacenar tokens revocados mediante Logout. El middleware de autenticación podrá consultar esta blacklist antes de aceptar un JWT.
* **Google Sign-In:** Integración con Google Identity Services.

  * El frontend recibirá el `id_token` de Google.
  * El backend verificará su autenticidad utilizando `google-auth-library`.
  * Nunca se confiará únicamente en los datos enviados por el navegador.
  * Solo después de verificar correctamente el token se creará o autenticará al usuario.
* **Recuperación de Contraseña:**

  * Se generará un token temporal criptográficamente seguro.
  * En la base de datos solamente se almacenará el hash SHA-256 del token.
  * El token tendrá fecha de expiración.
  * Las cuentas creadas exclusivamente mediante Google Sign-In no podrán utilizar recuperación de contraseña tradicional hasta definir una contraseña.
* **Rate Limiting:**

  * Los endpoints sensibles estarán protegidos contra abuso y fuerza bruta.
  * Se utilizará Upstash Redis como almacenamiento temporal para los contadores del rate limiting.
  * Se aplicarán límites por IP y, cuando corresponda, también por email normalizado.

Endpoints especialmente protegidos:

```text
POST /api/auth/login
POST /api/auth/register
POST /api/auth/forgot-password
POST /api/auth/reset-password
```

---

## 2. Catálogos Dinámicos y Reordenamiento

Se implementará un modal llamado:

```text
Gestor de Catálogos
```

que permitirá administrar:

* Materias.
* Prioridades.
* Colores.
* Íconos.
* Niveles de prioridad.

También se implementará reordenamiento por Drag and Drop.

Las columnas del tablero podrán moverse horizontalmente y el nuevo orden se persistirá mediante:

```text
position_order
```

La misma estrategia podrá utilizarse para subtareas y otros elementos ordenables.

---

## 3. Base de Datos y Protección de Datos

La base de datos utilizará PostgreSQL y seguirá una estructura normalizada.

Principales decisiones:

* Evitar cascadas agresivas entre columnas y tareas.
* Utilizar `ON DELETE RESTRICT` cuando corresponda.
* Utilizar `ON DELETE SET NULL` para relaciones opcionales.
* Implementar Soft Delete mediante `deleted_at`.
* Añadir `updated_at` en entidades principales.
* Crear índices explícitos sobre Foreign Keys utilizadas frecuentemente.
* Mantener subtareas en una tabla separada.
* Mantener metadata de archivos en PostgreSQL, pero almacenar los archivos físicos en Cloudinary.

---

# 🛠️ Modelo de Base de Datos PostgreSQL

```sql
-- ============================================
-- 1. Usuarios
-- ============================================

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,

  email VARCHAR(255) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,

  password_hash VARCHAR(255),

  google_id VARCHAR(255) UNIQUE,
  avatar_url TEXT,

  reset_token_hash VARCHAR(255),
  reset_token_expires TIMESTAMP,

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


-- ============================================
-- 2. Tokens Revocados
-- ============================================

CREATE TABLE IF NOT EXISTS revoked_tokens (
  token TEXT PRIMARY KEY,

  revoked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP NOT NULL
);

CREATE INDEX idx_revoked_tokens_expires_at
ON revoked_tokens(expires_at);


-- ============================================
-- 3. Configuraciones de Usuario
-- ============================================

CREATE TABLE IF NOT EXISTS user_settings (
  id SERIAL PRIMARY KEY,

  user_id INT
    REFERENCES users(id)
    ON DELETE CASCADE
    UNIQUE,

  background_type VARCHAR(50) DEFAULT 'default',
  background_value TEXT,

  background_opacity INT
    DEFAULT 85
    CHECK (background_opacity BETWEEN 0 AND 100),

  custom_image_url TEXT,

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


-- ============================================
-- 4. Columnas del Tablero
-- ============================================

CREATE TABLE IF NOT EXISTS columns (
  id SERIAL PRIMARY KEY,

  user_id INT
    REFERENCES users(id)
    ON DELETE CASCADE,

  name VARCHAR(100) NOT NULL,
  color VARCHAR(50) NOT NULL,

  is_done BOOLEAN DEFAULT FALSE,

  position_order INT DEFAULT 0,

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  UNIQUE (user_id, name)
);


-- ============================================
-- 5. Materias
-- ============================================

CREATE TABLE IF NOT EXISTS subjects (
  id SERIAL PRIMARY KEY,

  user_id INT
    REFERENCES users(id)
    ON DELETE CASCADE,

  name VARCHAR(100) NOT NULL,
  color VARCHAR(50) NOT NULL,

  UNIQUE (user_id, name)
);


-- ============================================
-- 6. Prioridades
-- ============================================

CREATE TABLE IF NOT EXISTS priorities (
  id SERIAL PRIMARY KEY,

  user_id INT
    REFERENCES users(id)
    ON DELETE CASCADE,

  name VARCHAR(100) NOT NULL,
  color VARCHAR(50) NOT NULL,

  icon VARCHAR(20) DEFAULT '',
  level INT DEFAULT 0,

  UNIQUE (user_id, name)
);


-- ============================================
-- 7. Tareas
-- ============================================

CREATE TABLE IF NOT EXISTS tasks (
  id SERIAL PRIMARY KEY,

  user_id INT
    REFERENCES users(id)
    ON DELETE CASCADE,

  name VARCHAR(255) NOT NULL,

  notes TEXT DEFAULT '',

  due_date DATE,

  assignee VARCHAR(100) DEFAULT '',

  column_id INT
    REFERENCES columns(id)
    ON DELETE RESTRICT,

  subject_id INT
    REFERENCES subjects(id)
    ON DELETE SET NULL,

  priority_id INT
    REFERENCES priorities(id)
    ON DELETE SET NULL,

  position_order INT DEFAULT 0,

  deleted_at TIMESTAMP NULL,

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


-- ============================================
-- 8. Subtareas
-- ============================================

CREATE TABLE IF NOT EXISTS subtasks (
  id SERIAL PRIMARY KEY,

  task_id INT
    REFERENCES tasks(id)
    ON DELETE CASCADE,

  title VARCHAR(255) NOT NULL,

  is_completed BOOLEAN DEFAULT FALSE,

  position_order INT DEFAULT 0
);


-- ============================================
-- 9. Reglas de Color
-- ============================================

CREATE TABLE IF NOT EXISTS color_rules (
  id SERIAL PRIMARY KEY,

  user_id INT
    REFERENCES users(id)
    ON DELETE CASCADE,

  target VARCHAR(20) NOT NULL,

  column_name VARCHAR(50) NOT NULL,
  value_text VARCHAR(100) NOT NULL,

  color VARCHAR(50) NOT NULL
);


-- ============================================
-- 10. Galería de Archivos
-- ============================================

CREATE TABLE IF NOT EXISTS images (
  id SERIAL PRIMARY KEY,

  user_id INT
    REFERENCES users(id)
    ON DELETE CASCADE,

  task_id INT
    REFERENCES tasks(id)
    ON DELETE CASCADE,

  cloudinary_asset_id VARCHAR(255)
    UNIQUE
    NOT NULL,

  public_id VARCHAR(255)
    NOT NULL,

  filename VARCHAR(255),

  secure_url TEXT
    NOT NULL,

  resource_type VARCHAR(50)
    DEFAULT 'image',

  type VARCHAR(50)
    NOT NULL,

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


-- ============================================
-- 11. Índices de Rendimiento
-- ============================================

CREATE INDEX idx_tasks_user_id
ON tasks(user_id);

CREATE INDEX idx_tasks_column_id
ON tasks(column_id);

CREATE INDEX idx_tasks_subject_id
ON tasks(subject_id);

CREATE INDEX idx_tasks_priority_id
ON tasks(priority_id);

CREATE INDEX idx_tasks_deleted_at
ON tasks(deleted_at)
WHERE deleted_at IS NULL;

CREATE INDEX idx_columns_user_id
ON columns(user_id);

CREATE INDEX idx_subjects_user_id
ON subjects(user_id);

CREATE INDEX idx_priorities_user_id
ON priorities(user_id);

CREATE INDEX idx_subtasks_task_id
ON subtasks(task_id);

CREATE INDEX idx_images_user_id
ON images(user_id);

CREATE INDEX idx_images_task_id
ON images(task_id);
```

---

# 🚀 Estrategia Final de Despliegue

El proyecto utilizará una arquitectura serverless de bajo mantenimiento basada en:

```text
Vercel
+
Neon PostgreSQL
+
Cloudinary
+
Upstash Redis
```

No se utilizarán Docker, Kubernetes, microservicios ni infraestructura adicional mientras no exista una necesidad real.

---

# 1. Base de Datos: Neon PostgreSQL

Se utilizará Neon como proveedor PostgreSQL.

Neon está diseñado para arquitecturas serverless y permite que el compute reduzca su consumo cuando no existe actividad y vuelva a activarse automáticamente cuando aparecen nuevas consultas.

No se utilizarán consultas artificiales como:

```sql
SELECT 1;
```

únicamente para mantener activa la base de datos.

La aplicación aprovechará el comportamiento serverless de Neon.

La conexión será almacenada mediante:

```env
DATABASE_URL=postgresql://...
```

Se utilizará la URL pooled/serverless proporcionada por Neon.

---

## Driver PostgreSQL

El backend utilizará:

```text
pg
```

No se añadirá Prisma únicamente por razones de despliegue.

Se mantendrá SQL explícito acompañado de una arquitectura organizada mediante:

```text
routes/
controllers/
services/
repositories/
middlewares/
```

La conexión PostgreSQL deberá crearse mediante un pool reutilizable a nivel de módulo.

Ejemplo conceptual:

```js
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: true
});

module.exports = pool;
```

No se asumirá que `max: 1` sea una regla universal.

El número máximo de conexiones deberá ajustarse posteriormente según las necesidades y límites reales de la aplicación.

Tampoco se deshabilitarán prepared statements de manera general.

La aplicación seguirá las recomendaciones vigentes de Neon y del driver PostgreSQL utilizado.

---

# 2. Backend: Node.js + Express en Vercel

El backend utilizará:

```text
Node.js
Express
```

y será desplegado mediante Vercel Functions.

El backend manejará:

* Registro.
* Login.
* Logout.
* Google Sign-In.
* Recuperación de contraseña.
* Gestión de tareas.
* Subtareas.
* Columnas.
* Materias.
* Prioridades.
* Configuraciones.
* Soft Delete.
* Papelera.
* Generación de firmas Cloudinary.
* Validación de uploads.
* Eliminación de archivos Cloudinary.
* Rate limiting.
* Limpieza periódica de tokens expirados.

---

# 3. Frontend: Vercel

El frontend continuará utilizando:

```text
HTML
CSS
JavaScript
```

y será servido directamente desde Vercel.

Frontend y backend podrán permanecer dentro del mismo repositorio.

Arquitectura:

```text
Usuario
   │
   ▼
Vercel
   │
   ├── HTML / CSS / JavaScript
   │
   └── Express API
            │
            ▼
       Neon PostgreSQL
```

---

# 4. Cloudinary para Imágenes

Los archivos físicos no se guardarán permanentemente dentro de:

```text
server/uploads/
```

en producción.

Las funciones serverless de Vercel tienen almacenamiento efímero.

Por lo tanto, Cloudinary será responsable de almacenar:

* Avatares.
* Fondos.
* GIFs.
* Imágenes.
* Adjuntos gráficos.

PostgreSQL solamente almacenará metadata.

---

# 5. Direct Upload Firmado a Cloudinary

La subida de archivos no hará que Vercel actúe como proxy del archivo completo.

El flujo será:

```text
Usuario
   │
   │ 1. Solicita firma
   ▼
Vercel API
   │
   │ 2. Genera firma
   ▼
Usuario
   │
   │ 3. Upload directo
   ▼
Cloudinary
   │
   │ 4. Respuesta del upload
   ▼
Usuario
   │
   │ 5. Envía metadata + signature
   ▼
Vercel API
   │
   │ 6. Verifica respuesta
   ▼
Neon PostgreSQL
```

---

# 6. Verificación de la Respuesta de Cloudinary

El backend nunca confiará ciegamente en valores como:

```text
secure_url
public_id
asset_id
```

enviados por el navegador.

Después del upload, Cloudinary devolverá metadata firmada.

El cliente enviará al backend la información necesaria, incluyendo:

```text
public_id
asset_id
version
secure_url
signature
```

El backend verificará criptográficamente la firma utilizando:

```env
CLOUDINARY_API_SECRET
```

Solo después de una verificación correcta se almacenará el registro en PostgreSQL.

Esto evita que un cliente modificado pueda enviar URLs o identificadores arbitrarios a la API.

---

# 7. Validación de Archivos

Los uploads deberán restringirse inicialmente a formatos permitidos.

Por ejemplo:

```text
image/jpeg
image/png
image/gif
image/webp
```

También se establecerá un tamaño máximo.

La firma generada por el backend podrá restringir parámetros del upload siempre que Cloudinary lo permita.

El secreto:

```env
CLOUDINARY_API_SECRET
```

nunca será enviado al navegador.

---

# 8. Autorización de Archivos

Todas las operaciones relacionadas con archivos deberán comprobar propiedad.

Por ejemplo:

```text
DELETE /api/images/:id
```

no podrá limitarse a:

```sql
DELETE FROM images
WHERE id = $1;
```

La API deberá verificar también que el archivo pertenece al usuario autenticado.

Conceptualmente:

```sql
SELECT *
FROM images
WHERE id = $1
AND user_id = $2;
```

La misma regla aplicará al asociar imágenes con tareas.

Antes de relacionar un archivo con:

```text
task_id
```

la API comprobará que esa tarea pertenece al usuario autenticado.

---

# 9. Eliminación de Recursos de Cloudinary

Eliminar una fila de PostgreSQL no elimina automáticamente el archivo físico de Cloudinary.

Por tanto, cuando se elimine una imagen se deberá:

```text
1. Buscar el registro en PostgreSQL.
2. Verificar que pertenece al usuario.
3. Obtener public_id / asset_id.
4. Solicitar eliminación a Cloudinary.
5. Eliminar la fila de PostgreSQL.
6. Registrar cualquier fallo inesperado.
```

---

# 10. Eliminación de Usuario

Al eliminar una cuenta, `ON DELETE CASCADE` podrá eliminar los registros relacionados en PostgreSQL.

Sin embargo, los archivos almacenados en Cloudinary deben eliminarse explícitamente.

Flujo:

```text
Eliminar usuario
     │
     ├── Obtener recursos Cloudinary
     │
     ├── Intentar eliminarlos
     │
     ├── Registrar errores de limpieza
     │
     └── Eliminar usuario y datos PostgreSQL
```

No se intentará crear una falsa transacción distribuida entre PostgreSQL y Cloudinary.

Si en el futuro se necesita mayor robustez, podrá implementarse una cola de reintentos para archivos huérfanos.

---

# 11. Rate Limiting con Upstash Redis

Se utilizará Upstash Redis exclusivamente para rate limiting.

No se utilizará inicialmente para:

```text
revoked_tokens
sesiones
datos principales
```

Esos datos seguirán almacenados en Neon PostgreSQL.

Upstash servirá para mantener contadores temporales de solicitudes.

Ejemplo conceptual:

```text
rate-limit:login:ip:181.x.x.x
TTL: 15 minutos
contador: 4
```

---

## Login

Se aplicará limitación por:

```text
IP
+
email normalizado
```

Esto reduce intentos de fuerza bruta contra una cuenta específica y ataques automatizados desde una misma dirección.

---

## Recuperación de contraseña

Se aplicará limitación por:

```text
IP
+
email normalizado
```

La respuesta del endpoint tampoco deberá revelar si una dirección de correo existe o no en el sistema.

Ejemplo:

```text
Si existe una cuenta asociada, recibirás instrucciones para continuar.
```

---

## Registro

Se aplicará principalmente limitación por IP para evitar creación automatizada masiva de cuentas.

---

# 12. Tokens Revocados

Los JWT revocados continuarán almacenándose en PostgreSQL.

```sql
revoked_tokens
```

La API podrá comprobar si un token está revocado antes de aceptar determinadas operaciones.

Para la escala inicial del proyecto no se añadirá Redis para esta función.

---

# 13. Limpieza Automática de Tokens

Los tokens revocados que ya hayan expirado dejarán de ser necesarios.

Por tanto se ejecutará:

```sql
DELETE FROM revoked_tokens
WHERE expires_at < NOW();
```

una vez al día.

Se utilizará:

```text
Vercel Cron
```

mediante un endpoint como:

```text
/api/cron/cleanup
```

Este endpoint deberá estar protegido mediante un secreto.

Ejemplo:

```env
CRON_SECRET=
```

No se utilizarán inicialmente:

```text
cron-job.org
GitHub Actions
otros schedulers externos
```

---

# 14. Frontend

## Drag and Drop

Se utilizará HTML5 Drag and Drop para permitir reordenar columnas horizontalmente.

Después de cada movimiento se actualizará:

```text
position_order
```

en PostgreSQL.

---

## Login

`login.html` incluirá:

* Email/password.
* Registro.
* Google Sign-In.
* Recuperación de contraseña.
* Dark Mode.
* Manejo seguro de errores.

---

## Gestor de Catálogos

Se implementará CRUD para:

* Materias.
* Prioridades.
* Colores.
* Íconos.
* Nivel.

---

## Cliente API

Se utilizará un cliente centralizado:

```text
api.js
```

para manejar solicitudes HTTP de forma consistente.

---

# 15. Seguridad del Frontend

El frontend nunca deberá insertar datos provenientes del usuario mediante:

```js
element.innerHTML = userData;
```

cuando exista una alternativa segura.

Se preferirá:

```js
element.textContent = userData;
```

Para URLs de imágenes se utilizarán propiedades DOM específicas como:

```js
img.src = validatedUrl;
```

Los valores almacenados en PostgreSQL nunca deberán considerarse confiables únicamente por estar dentro de la base de datos.

---

# 16. Variables de Entorno

La configuración sensible utilizará variables de entorno.

```env
DATABASE_URL=

JWT_SECRET=

GOOGLE_CLIENT_ID=

CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=

CRON_SECRET=
```

Ningún secreto deberá escribirse directamente en el código.

`.env` deberá incluirse en:

```text
.gitignore
```

---

# 17. Regiones

Siempre que sea posible:

```text
Vercel
Neon
Upstash
```

deberán encontrarse en regiones geográficamente cercanas.

Especialmente importante:

```text
Vercel API
    │
    ▼
Neon PostgreSQL
```

porque cada solicitud del backend puede implicar una o varias consultas SQL.

Reducir la distancia física entre ambos servicios reducirá la latencia general.

---

# 18. Backups

El hosting no se considerará por sí solo una estrategia suficiente de respaldo.

Cuando la información almacenada tenga importancia real, se implementarán backups periódicos.

Conceptualmente:

```text
Neon PostgreSQL
      │
      ▼
Backup periódico
      │
      ▼
Almacenamiento externo
```

La frecuencia dependerá de la importancia y volumen de los datos.

---

# 19. Arquitectura Final

```text
                         ┌─────────────────┐
                         │     Usuario     │
                         └────────┬────────┘
                                  │
                                  ▼
                         ┌─────────────────┐
                         │     Vercel      │
                         │                 │
                         │ HTML/CSS/JS     │
                         │ Express API     │
                         │ Cron            │
                         └────┬───────┬────┘
                              │       │
                        datos │       │ rate limiting
                              ▼       ▼
                      ┌───────────┐ ┌───────────┐
                      │   Neon    │ │  Upstash  │
                      │PostgreSQL │ │   Redis   │
                      └───────────┘ └───────────┘
```

Uploads:

```text
Usuario
   │
   │ solicita firma
   ▼
Vercel API
   │
   │ genera firma
   ▼
Usuario
   │
   │ upload directo
   ▼
Cloudinary
   │
   │ asset_id
   │ public_id
   │ secure_url
   │ version
   │ signature
   ▼
Usuario
   │
   ▼
Vercel API
   │
   │ verifica signature
   │ verifica propiedad
   ▼
Neon PostgreSQL
```

---

# ✅ Stack Final

| Área                | Tecnología               |
| ------------------- | ------------------------ |
| Frontend            | HTML / CSS / JavaScript  |
| Hosting Frontend    | Vercel                   |
| Backend             | Node.js + Express        |
| Backend Hosting     | Vercel Functions         |
| Base de Datos       | Neon PostgreSQL          |
| Driver PostgreSQL   | `pg`                     |
| Archivos            | Cloudinary               |
| Uploads             | Direct Upload firmado    |
| Validación Upload   | Firma Cloudinary         |
| Auth                | JWT                      |
| Login Social        | Google Identity Services |
| Verificación Google | `google-auth-library`    |
| Password Hashing    | `bcrypt`                 |
| Reset Token         | SHA-256                  |
| Tokens Revocados    | PostgreSQL               |
| Rate Limiting       | Upstash Redis            |
| Cron                | Vercel Cron              |
| ORM                 | No inicialmente          |
| Docker              | No inicialmente          |
| Microservicios      | No inicialmente          |

---

# 🧪 Verification Plan

## 1. Base de Datos

* Ejecutar el esquema PostgreSQL.
* Verificar Foreign Keys.
* Verificar restricciones.
* Verificar índices.
* Probar conexiones mediante Neon.

---

## 2. Registro

Probar:

* Registro válido.
* Email duplicado.
* Password inválido.
* Rate limiting.
* Normalización de email.

---

## 3. Login

Probar:

* Credenciales válidas.
* Password incorrecto.
* Usuario inexistente.
* Rate limiting por IP.
* Rate limiting por cuenta.
* Generación correcta de JWT.

---

## 4. Google Sign-In

Probar:

* Token válido.
* Token inválido.
* Token expirado.
* Usuario existente.
* Usuario nuevo.
* Vinculación correcta de cuenta.

---

## 5. Recuperación de contraseña

Probar:

* Generación de token.
* Hash SHA-256 almacenado.
* Expiración.
* Token inválido.
* Token utilizado anteriormente.
* Cuenta Google sin contraseña.
* Rate limiting.
* No revelar existencia del email.

---

## 6. Revocación de JWT

Probar:

* Logout.
* Inserción en `revoked_tokens`.
* Reutilización del token revocado.
* Limpieza mediante Cron.
* Token expirado.

---

## 7. CRUD de Tareas

Probar:

* Crear.
* Editar.
* Reordenar.
* Soft Delete.
* Restaurar.
* Eliminación definitiva.
* Intento de acceder a tareas de otro usuario.

---

## 8. Columnas

Probar:

* Crear.
* Renombrar.
* Reordenar.
* Persistencia de `position_order`.
* Intentar borrar una columna con tareas.

---

## 9. Subtareas

Probar:

* Crear.
* Completar.
* Reordenar.
* Eliminar.
* Cascada al eliminar tarea.

---

## 10. Cloudinary

Probar:

* Solicitud de firma.
* Upload directo.
* Firma válida.
* Firma manipulada.
* `public_id` manipulado.
* URL manipulada.
* Asociación con tarea propia.
* Intento de asociar imagen a tarea ajena.
* Eliminación del archivo.
* Eliminación de metadata.

---

## 11. Eliminación de Usuario

Probar:

* Eliminación de datos PostgreSQL.
* Eliminación de recursos Cloudinary.
* Manejo de fallos de Cloudinary.
* Ausencia de archivos huérfanos cuando el flujo funciona correctamente.

---

## 12. Seguridad

Probar:

* Fuerza bruta.
* Rate limiting.
* JWT inválido.
* JWT revocado.
* Acceso cruzado entre usuarios.
* XSS mediante nombres y notas.
* Manipulación de IDs.
* Manipulación de uploads.
* Endpoints Cron sin autorización.
* Variables de entorno no expuestas.

---

# 🎯 Principio Final de Arquitectura

La aplicación seguirá el principio:

> **Utilizar la solución más simple que resuelva correctamente los problemas reales del proyecto, incorporando desde el inicio las medidas de seguridad necesarias para poder exponerlo públicamente y dejando las optimizaciones avanzadas para cuando existan métricas que las justifiquen.**

Por tanto, inicialmente no se añadirán:

* Microservicios.
* Docker.
* Kubernetes.
* Message Brokers.
* Workers dedicados.
* Redis para sesiones.
* Redis para `revoked_tokens`.
* ORM adicional.
* Infraestructura distribuida innecesaria.

La arquitectura final será:

```text
Vercel
+
Neon PostgreSQL
+
Cloudinary
+
Upstash Redis únicamente para Rate Limiting
```

Esta será la base definitiva para comenzar la implementación del proyecto.
