const BOARD_EXPORT_FORMAT = 'dexflow-board';
const BOARD_EXPORT_VERSION = '1.0';
const EXTERNAL_PROJECT_FORMAT = 'kanban_import_v1';
const EXTERNAL_PROJECT_VERSION = '1.1';
const BOARD_IMPORT_TOKEN_LIFETIME_MS = 15 * 60 * 1000;
const MAX_BOARD_IMPORT_BYTES = 10 * 1024 * 1024;

const BOARD_IMPORT_LIMITS = Object.freeze({
  members: 1000,
  lists: 100,
  cards: 5000,
  subjects: 500,
  priorities: 100,
  labels: 500,
  checklists: 10000,
  checklistItems: 50000,
  attachments: 50000,
  comments: 50000,
  cardMembers: 20,
  cardLabels: 20
});

module.exports = {
  BOARD_EXPORT_FORMAT,
  BOARD_EXPORT_VERSION,
  EXTERNAL_PROJECT_FORMAT,
  EXTERNAL_PROJECT_VERSION,
  BOARD_IMPORT_TOKEN_LIFETIME_MS,
  MAX_BOARD_IMPORT_BYTES,
  BOARD_IMPORT_LIMITS
};
