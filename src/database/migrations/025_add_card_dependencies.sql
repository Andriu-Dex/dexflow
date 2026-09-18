CREATE TABLE card_dependencies (
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  predecessor_task_id INTEGER NOT NULL,
  successor_task_id INTEGER NOT NULL,
  dependency_type VARCHAR(30) NOT NULL DEFAULT 'finish_to_start'
    CHECK (dependency_type IN ('finish_to_start')),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (predecessor_task_id, successor_task_id, dependency_type),
  FOREIGN KEY (predecessor_task_id, board_id)
    REFERENCES tasks(id, board_id) ON DELETE CASCADE,
  FOREIGN KEY (successor_task_id, board_id)
    REFERENCES tasks(id, board_id) ON DELETE CASCADE,
  CHECK (predecessor_task_id <> successor_task_id)
);

CREATE INDEX idx_card_dependencies_board_successor
ON card_dependencies(board_id, successor_task_id, predecessor_task_id);

CREATE INDEX idx_card_dependencies_board_predecessor
ON card_dependencies(board_id, predecessor_task_id, successor_task_id);
