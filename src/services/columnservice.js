
const repo = require('../repositories/columnRepository');
class ColumnService {
  async getAll(userId) { return await repo.findAll(userId); }
  async getById(id, userId) { return await repo.findById(id, userId); }
  async create(data, userId) { return await repo.create(data, userId); }
  async update(id, data, userId) { return await repo.update(id, data, userId); }
  async delete(id, userId) { await repo.delete(id, userId); }
}
module.exports = new ColumnService();