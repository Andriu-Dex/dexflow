const inbox = require('../repositories/inbox.repository');

async function list(userId, { offset, status }) {
  const limit = 30;
  const [rows, unread] = await Promise.all([
    inbox.list(userId, offset, status === 'unread', limit + 1), inbox.countUnread(userId)
  ]);
  return { items: rows.slice(0, limit), has_more: rows.length > limit, unread };
}

module.exports = { list, markRead: inbox.markRead, markAllRead: inbox.markAllRead };
