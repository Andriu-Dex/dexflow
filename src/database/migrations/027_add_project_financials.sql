CREATE TABLE card_financials (
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  task_id INTEGER PRIMARY KEY,
  currency CHAR(3) NOT NULL CHECK (currency = UPPER(currency)),
  planned_cost NUMERIC(16, 2),
  actual_cost NUMERIC(16, 2),
  payment_status VARCHAR(30) NOT NULL CHECK (
    payment_status IN ('not_applicable', 'not_recorded', 'pending', 'partial', 'paid')
  ),
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (task_id, board_id) REFERENCES tasks(id, board_id) ON DELETE CASCADE,
  CHECK (planned_cost IS NULL OR planned_cost >= 0),
  CHECK (actual_cost IS NULL OR actual_cost >= 0)
);

CREATE INDEX idx_card_financials_board_status
ON card_financials(board_id, payment_status, task_id);

CREATE TABLE sprint_financials (
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  sprint_id BIGINT PRIMARY KEY,
  currency CHAR(3) NOT NULL CHECK (currency = UPPER(currency)),
  planned_cost NUMERIC(16, 2) NOT NULL DEFAULT 0 CHECK (planned_cost >= 0),
  actual_cost NUMERIC(16, 2) NOT NULL DEFAULT 0 CHECK (actual_cost >= 0),
  amount_paid NUMERIC(16, 2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  pending_payments NUMERIC(16, 2) NOT NULL DEFAULT 0 CHECK (pending_payments >= 0),
  note TEXT,
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (sprint_id, board_id) REFERENCES project_sprints(id, board_id) ON DELETE CASCADE
);

CREATE INDEX idx_sprint_financials_board
ON sprint_financials(board_id, sprint_id);
