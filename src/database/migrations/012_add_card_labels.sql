CREATE TABLE labels (
  id SERIAL PRIMARY KEY,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  name VARCHAR(100) NOT NULL,
  color VARCHAR(7) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_labels_id_board UNIQUE (id, board_id),
  CONSTRAINT chk_labels_color CHECK (color ~ '^#[0-9A-Fa-f]{6}$')
);

CREATE UNIQUE INDEX uq_labels_board_name_ci
ON labels(board_id, LOWER(name));

CREATE TABLE card_labels (
  task_id INTEGER NOT NULL,
  board_id INTEGER NOT NULL,
  label_id INTEGER NOT NULL,
  added_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (task_id, label_id),
  CONSTRAINT fk_card_labels_task
    FOREIGN KEY (task_id, board_id)
    REFERENCES tasks(id, board_id)
    ON DELETE CASCADE,
  CONSTRAINT fk_card_labels_label
    FOREIGN KEY (label_id, board_id)
    REFERENCES labels(id, board_id)
    ON DELETE CASCADE
);

CREATE INDEX idx_card_labels_board_label
ON card_labels(board_id, label_id, task_id);
