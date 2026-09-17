ALTER TABLE checklist_items
ADD CONSTRAINT fk_checklist_items_board_assignee
FOREIGN KEY (board_id, assignee_id)
REFERENCES board_members(board_id, user_id)
DEFERRABLE INITIALLY DEFERRED;
