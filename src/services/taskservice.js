
const repo = require('../repositories/taskRepository');
class TaskService {
  async getAll(userId) { return await repo.findAll(userId); }
  async getById(id, userId) { return await repo.findById(id, userId); }
  async create(data, userId) { return await repo.create(data, userId); }
  async update(id, data, userId) { return await repo.update(id, data, userId); }
  async delete(id, userId) { await repo.delete(id, userId); }
}
module.exports = new TaskService();