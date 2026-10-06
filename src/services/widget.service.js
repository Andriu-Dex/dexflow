const repository = require('../repositories/widget.repository');

async function getPreferences(userId) {
  return repository.find(userId);
}

async function savePreferences(userId, preferences) {
  return repository.save(userId, preferences);
}

module.exports = { getPreferences, savePreferences };
