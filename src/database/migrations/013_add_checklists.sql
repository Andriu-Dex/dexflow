CREATE TABLE checklists (
  id SERIAL PRIMARY KEY,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  task_id INTEGER NOT NULL,
  title VARCHAR(255) NOT NULL,
  position_order INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_checklists_id_board UNIQUE (id, board_id),
  CONSTRAINT uq_checklists_task_position UNIQUE (task_id, position_order)
    DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT fk_checklists_task_board
    FOREIGN KEY (task_id, board_id)
    REFERENCES tasks(id, board_id)
    ON DELETE CASCADE
);

CREATE TABLE checklist_items (
  id SERIAL PRIMARY KEY,
  checklist_id INTEGER NOT NULL,
  board_id INTEGER NOT NULL,
  title VARCHAR(255) NOT NULL,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  position_order INTEGER NOT NULL DEFAULT 0,
  assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  due_at TIMESTAMPTZ,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_checklist_items_checklist_position UNIQUE (checklist_id, position_order)
    DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT fk_checklist_items_checklist_board
    FOREIGN KEY (checklist_id, board_id)
    REFERENCES checklists(id, board_id)
    ON DELETE CASCADE
);

CREATE INDEX idx_checklists_board_task
ON checklists(board_id, task_id, position_order);

CREATE INDEX idx_checklist_items_board_checklist
ON checklist_items(board_id, checklist_id, position_order);

CREATE INDEX idx_checklist_items_assignee
ON checklist_items(assignee_id, board_id)
WHERE assignee_id IS NOT NULL;

INSERT INTO checklists (board_id, task_id, title, position_order, created_by)
SELECT task.board_id, task.id, 'Subtareas', 0, task.user_id
FROM tasks AS task
WHERE task.board_id IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM subtasks AS subtask
    WHERE subtask.task_id = task.id
  );

INSERT INTO checklist_items (
  checklist_id,
  board_id,
  title,
  is_completed,
  position_order,
  created_by
)
SELECT
  checklist.id,
  checklist.board_id,
  subtask.title,
  COALESCE(subtask.is_completed, FALSE),
  ROW_NUMBER() OVER (
    PARTITION BY subtask.task_id
    ORDER BY subtask.position_order ASC, subtask.id ASC
  ) - 1,
  task.user_id
FROM subtasks AS subtask
JOIN tasks AS task ON task.id = subtask.task_id
JOIN checklists AS checklist
  ON checklist.task_id = task.id
  AND checklist.board_id = task.board_id
  AND checklist.title = 'Subtareas'
WHERE task.board_id IS NOT NULL;
