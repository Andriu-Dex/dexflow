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

CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires_at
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

CREATE INDEX IF NOT EXISTS idx_tasks_user_id
ON tasks(user_id);

CREATE INDEX IF NOT EXISTS idx_tasks_column_id
ON tasks(column_id);

CREATE INDEX IF NOT EXISTS idx_tasks_subject_id
ON tasks(subject_id);

CREATE INDEX IF NOT EXISTS idx_tasks_priority_id
ON tasks(priority_id);

CREATE INDEX IF NOT EXISTS idx_tasks_deleted_at
ON tasks(deleted_at)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_columns_user_id
ON columns(user_id);

CREATE INDEX IF NOT EXISTS idx_subjects_user_id
ON subjects(user_id);

CREATE INDEX IF NOT EXISTS idx_priorities_user_id
ON priorities(user_id);

CREATE INDEX IF NOT EXISTS idx_subtasks_task_id
ON subtasks(task_id);

CREATE INDEX IF NOT EXISTS idx_images_user_id
ON images(user_id);

CREATE INDEX IF NOT EXISTS idx_images_task_id
ON images(task_id);
