const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const integrationEnabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('invitation acceptance is single-use and grants only the invited user access', {
  skip: integrationEnabled ? false : 'Requires an isolated PostgreSQL test database.'
}, async (context) => {
  const { Pool } = require('pg');
  const invitationsService = require('../src/services/invitations.service');
  const applicationPool = require('../src/config/database');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  context.after(async () => {
    await pool.end();
    await applicationPool.end();
  });

  const boardResult = await pool.query(`
    SELECT b.id AS board_id, b.owner_id, b.workspace_id
    FROM boards b
    JOIN users u ON u.id = b.owner_id
    WHERE u.email = 'legacy-migration@example.test' AND b.is_personal = TRUE
  `);
  const {
    board_id: boardId,
    owner_id: ownerId,
    workspace_id: workspaceId
  } = boardResult.rows[0];
  const usersResult = await pool.query(`
    INSERT INTO users (email, name, password_hash)
    VALUES
      ('invited-user@example.test', 'Persona invitada', 'test-hash'),
      ('wrong-user@example.test', 'Otra persona', 'test-hash')
    RETURNING id, email
  `);
  const invitedUser = usersResult.rows.find((user) => user.email === 'invited-user@example.test');
  const wrongUser = usersResult.rows.find((user) => user.email === 'wrong-user@example.test');
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  await pool.query(
    `INSERT INTO board_invitations (
       board_id, email, role, token_hash, invited_by, expires_at
     )
     VALUES ($1, $2, 'viewer', $3, $4, CURRENT_TIMESTAMP + INTERVAL '7 days')`,
    [boardId, invitedUser.email, tokenHash, ownerId]
  );

  await assert.rejects(
    invitationsService.acceptInvitation(wrongUser.id, rawToken),
    (error) => error.statusCode === 403
  );
  const result = await invitationsService.acceptInvitation(invitedUser.id, rawToken);
  assert.equal(result.board_id, boardId);
  assert.equal(result.role, 'viewer');

  const stateResult = await pool.query(
    `SELECT
       bi.status,
       bi.accepted_by,
       bm.role
     FROM board_invitations bi
     JOIN board_members bm ON bm.board_id = bi.board_id AND bm.user_id = bi.accepted_by
     WHERE bi.token_hash = $1`,
    [tokenHash]
  );
  assert.deepEqual(stateResult.rows[0], {
    status: 'accepted',
    accepted_by: invitedUser.id,
    role: 'viewer'
  });
  await assert.rejects(
    invitationsService.acceptInvitation(invitedUser.id, rawToken),
    (error) => error.statusCode === 400 && error.code === 'INVITATION_INVALID'
  );

  const linkToken = crypto.randomBytes(32).toString('hex');
  const linkTokenHash = crypto.createHash('sha256').update(linkToken).digest('hex');
  await pool.query(
    `INSERT INTO board_invitations (
       board_id, email, delivery_method, role, token_hash, invited_by, expires_at
     )
     VALUES ($1, NULL, 'link', 'member', $2, $3, CURRENT_TIMESTAMP + INTERVAL '1 day')`,
    [boardId, linkTokenHash, ownerId]
  );

  const linkResult = await invitationsService.acceptInvitation(wrongUser.id, linkToken);
  assert.equal(linkResult.delivery_method, 'link');
  assert.equal(linkResult.role, 'member');
  const linkMembership = await pool.query(
    'SELECT role FROM board_members WHERE board_id = $1 AND user_id = $2',
    [boardId, wrongUser.id]
  );
  assert.equal(linkMembership.rows[0].role, 'member');
  await assert.rejects(
    invitationsService.acceptInvitation(invitedUser.id, linkToken),
    (error) => error.statusCode === 400 && error.code === 'INVITATION_INVALID'
  );

  const revokedToken = crypto.randomBytes(32).toString('hex');
  const revokedTokenHash = crypto.createHash('sha256').update(revokedToken).digest('hex');
  const revokedResult = await pool.query(
    `INSERT INTO board_invitations (
       board_id, email, delivery_method, role, token_hash, invited_by, expires_at
     )
     VALUES ($1, NULL, 'link', 'viewer', $2, $3, CURRENT_TIMESTAMP + INTERVAL '7 days')
     RETURNING id`,
    [boardId, revokedTokenHash, ownerId]
  );
  const cancelled = await invitationsService.cancelInvitation(
    ownerId,
    boardId,
    revokedResult.rows[0].id
  );
  assert.equal(cancelled.status, 'cancelled');
  await assert.rejects(
    invitationsService.acceptInvitation(invitedUser.id, revokedToken),
    (error) => error.statusCode === 400 && error.code === 'INVITATION_INVALID'
  );

  const membersService = require('../src/services/members.service');
  const memberBoardResult = await pool.query(
    `INSERT INTO boards (workspace_id, owner_id, name, description, visibility)
     VALUES ($1, $2, 'Prueba de miembros', '', 'private')
     RETURNING id`,
    [workspaceId, ownerId]
  );
  const memberBoardId = memberBoardResult.rows[0].id;
  await pool.query(
    `INSERT INTO board_members (board_id, user_id, role)
     VALUES
       ($1, $2, 'owner'),
       ($1, $3, 'member'),
       ($1, $4, 'viewer')`,
    [memberBoardId, ownerId, wrongUser.id, invitedUser.id]
  );

  const promoted = await membersService.updateMemberRole(
    ownerId,
    memberBoardId,
    wrongUser.id,
    'admin'
  );
  assert.equal(promoted.role, 'admin');
  await assert.rejects(
    membersService.updateMemberRole(wrongUser.id, memberBoardId, invitedUser.id, 'admin'),
    (error) => error.statusCode === 403
  );
  const updatedByAdmin = await membersService.updateMemberRole(
    wrongUser.id,
    memberBoardId,
    invitedUser.id,
    'member'
  );
  assert.equal(updatedByAdmin.role, 'member');
  const removal = await membersService.removeMember(
    wrongUser.id,
    memberBoardId,
    invitedUser.id
  );
  assert.match(removal.message, /retirado/);

  const transfer = await membersService.transferOwnership(
    ownerId,
    memberBoardId,
    wrongUser.id
  );
  assert.equal(transfer.owner_id, wrongUser.id);
  const ownershipState = await pool.query(
    `SELECT
       b.owner_id,
       (SELECT role FROM board_members WHERE board_id = b.id AND user_id = $2) AS previous_role,
       (SELECT role FROM board_members WHERE board_id = b.id AND user_id = $3) AS owner_role
     FROM boards b
     WHERE b.id = $1`,
    [memberBoardId, ownerId, wrongUser.id]
  );
  assert.deepEqual(ownershipState.rows[0], {
    owner_id: wrongUser.id,
    previous_role: 'admin',
    owner_role: 'owner'
  });
  await assert.rejects(
    membersService.leaveBoard(wrongUser.id, memberBoardId),
    (error) => error.statusCode === 409
  );
  const leaveResult = await membersService.leaveBoard(ownerId, memberBoardId);
  assert.match(leaveResult.message, /Abandonaste/);

  const invitationActivities = await pool.query(
    `SELECT action, actor_id, target_user_id, invitation_id, metadata
     FROM board_activities
     WHERE board_id = $1
     ORDER BY id`,
    [boardId]
  );
  assert.deepEqual(
    invitationActivities.rows.map((activity) => activity.action),
    ['invitation.accepted', 'invitation.accepted', 'invitation.cancelled']
  );
  const acceptanceActivities = invitationActivities.rows.filter(
    (activity) => activity.action === 'invitation.accepted'
  );
  assert.equal(acceptanceActivities.every((activity) => (
    activity.actor_id === activity.target_user_id && activity.metadata.role
  )), true);
  assert.equal(invitationActivities.rows.every(
    (activity) => !Object.hasOwn(activity.metadata, 'token')
  ), true);

  const memberActivities = await pool.query(
    `SELECT action, actor_id, target_user_id, metadata
     FROM board_activities
     WHERE board_id = $1
     ORDER BY id`,
    [memberBoardId]
  );
  assert.deepEqual(
    memberActivities.rows.map((activity) => activity.action),
    [
      'member.role_changed',
      'member.role_changed',
      'member.removed',
      'board.ownership_transferred',
      'member.left'
    ]
  );
  assert.deepEqual(memberActivities.rows[0].metadata, {
    previous_role: 'member',
    new_role: 'admin'
  });
});
