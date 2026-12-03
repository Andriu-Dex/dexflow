const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const pool = require('../config/database');
const logger = require('../utils/logger');

const migrations = [
  {
    name: '001_initial_schema',
    path: path.join(__dirname, '..', 'schema.sql')
  },
  {
    name: '002_normalize_positions',
    path: path.join(__dirname, 'migrations', '002_normalize_positions.sql')
  },
  {
    name: '003_add_query_indexes',
    path: path.join(__dirname, 'migrations', '003_add_query_indexes.sql')
  },
  {
    name: '004_expand_board_ownership',
    path: path.join(__dirname, 'migrations', '004_expand_board_ownership.sql')
  },
  {
    name: '005_scope_uniqueness_to_boards',
    path: path.join(__dirname, 'migrations', '005_scope_uniqueness_to_boards.sql')
  },
  {
    name: '006_add_last_board_view',
    path: path.join(__dirname, 'migrations', '006_add_last_board_view.sql')
  },
  {
    name: '007_add_board_invitations',
    path: path.join(__dirname, 'migrations', '007_add_board_invitations.sql')
  },
  {
    name: '008_add_shareable_invitation_links',
    path: path.join(__dirname, 'migrations', '008_add_shareable_invitation_links.sql')
  },
  {
    name: '009_add_board_activities',
    path: path.join(__dirname, 'migrations', '009_add_board_activities.sql')
  },
  {
    name: '010_add_card_members',
    path: path.join(__dirname, 'migrations', '010_add_card_members.sql')
  },
  {
    name: '011_add_card_details',
    path: path.join(__dirname, 'migrations', '011_add_card_details.sql')
  },
  {
    name: '012_add_card_labels',
    path: path.join(__dirname, 'migrations', '012_add_card_labels.sql')
  },
  {
    name: '013_add_checklists',
    path: path.join(__dirname, 'migrations', '013_add_checklists.sql')
  },
  {
    name: '014_enforce_checklist_assignees',
    path: path.join(__dirname, 'migrations', '014_enforce_checklist_assignees.sql')
  },
  {
    name: '015_add_card_comments',
    path: path.join(__dirname, 'migrations', '015_add_card_comments.sql')
  },
  {
    name: '016_add_card_cover_color',
    path: path.join(__dirname, 'migrations', '016_add_card_cover_color.sql')
  },
  {
    name: '017_add_card_attachments',
    path: path.join(__dirname, 'migrations', '017_add_card_attachments.sql')
  },
  {
    name: '018_add_card_locations',
    path: path.join(__dirname, 'migrations', '018_add_card_locations.sql')
  },
  {
    name: '019_add_map_view_preference',
    path: path.join(__dirname, 'migrations', '019_add_map_view_preference.sql')
  },
  {
    name: '020_add_board_portability_audit',
    path: path.join(__dirname, 'migrations', '020_add_board_portability_audit.sql')
  },
  {
    name: '021_add_external_project_references',
    path: path.join(__dirname, 'migrations', '021_add_external_project_references.sql')
  },
  {
    name: '022_add_board_project_settings',
    path: path.join(__dirname, 'migrations', '022_add_board_project_settings.sql')
  },
  {
    name: '023_add_custom_fields',
    path: path.join(__dirname, 'migrations', '023_add_custom_fields.sql')
  },
  {
    name: '024_add_project_planning',
    path: path.join(__dirname, 'migrations', '024_add_project_planning.sql')
  },
  {
    name: '025_add_card_dependencies',
    path: path.join(__dirname, 'migrations', '025_add_card_dependencies.sql')
  },
  {
    name: '026_add_project_resources',
    path: path.join(__dirname, 'migrations', '026_add_project_resources.sql')
  },
  {
    name: '027_add_project_financials',
    path: path.join(__dirname, 'migrations', '027_add_project_financials.sql')
  },
  {
    name: '028_add_project_views_and_rules',
    path: path.join(__dirname, 'migrations', '028_add_project_views_and_rules.sql')
  },
  {
    name: '029_expand_legacy_assignee_length',
    path: path.join(__dirname, 'migrations', '029_expand_legacy_assignee_length.sql')
  },
  {
    name: '030_add_personal_widget_and_catalog_label',
    path: path.join(__dirname, 'migrations', '030_add_personal_widget_and_catalog_label.sql')
  },
  {
    name: '031_add_asset_cleanup_jobs',
    path: path.join(__dirname, 'migrations', '031_add_asset_cleanup_jobs.sql')
  },
  {
    name: '032_add_personal_inbox',
    path: path.join(__dirname, 'migrations', '032_add_personal_inbox.sql')
  },
  {
    name: '033_add_background_framing',
    path: path.join(__dirname, 'migrations', '033_add_background_framing.sql')
  }
];

function createChecksum(contents) {
  return crypto.createHash('sha256').update(contents).digest('hex');
}

function matchesMigrationChecksum(contents, storedChecksum) {
  const normalized = contents.replace(/\r\n/g, '\n');
  return [contents, normalized, normalized.replace(/\n/g, '\r\n')]
    .some((variant) => createChecksum(variant) === storedChecksum);
}

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name VARCHAR(255) PRIMARY KEY,
      checksum VARCHAR(64) NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

async function runMigration(client, definition) {
  const sql = await fs.readFile(definition.path, 'utf8');
  const checksum = createChecksum(sql);
  const result = await client.query(
    'SELECT checksum FROM schema_migrations WHERE name = $1',
    [definition.name]
  );

  if (result.rowCount > 0) {
    if (!matchesMigrationChecksum(sql, result.rows[0].checksum)) {
      throw new Error(`Applied migration ${definition.name} was modified`);
    }

    logger.info('Migration already applied', { migration: definition.name });
    return;
  }

  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query(
      'INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)',
      [definition.name, checksum]
    );
    await client.query('COMMIT');
    logger.info('Migration applied', { migration: definition.name });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function migrate() {
  const client = await pool.connect();

  try {
    await client.query("SELECT pg_advisory_lock(hashtext('dexflow_schema_migrations'))");
    await ensureMigrationsTable(client);
    for (const migration of migrations) {
      await runMigration(client, migration);
    }
  } finally {
    await client.query("SELECT pg_advisory_unlock(hashtext('dexflow_schema_migrations'))");
    client.release();
  }
}

if (require.main === module) {
  migrate()
    .catch((error) => {
      logger.error('Migration failed', error);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}

module.exports = {
  createChecksum,
  matchesMigrationChecksum,
  migrate
};
