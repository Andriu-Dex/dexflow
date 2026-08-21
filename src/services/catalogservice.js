
const repo = require('../repositories/catalogRepository');
class CatalogService {
  async getAll(userId) { 
    return { subjects: await repo.getSubjects(userId), priorities: await repo.getPriorities(userId) }; 
  }
  async create(data, userId) {
    if(data.type === 'subject') return await repo.createSubject(data, userId);
    return await repo.createPriority(data, userId);
  }
  async delete(id, userId, type) {
    if(type === 'subject') await repo.deleteSubject(id, userId);
    else await repo.deletePriority(id, userId);
  }
  // No update for briefness, would normally be here
  async getById() {}
  async update() {}
}
module.exports = new CatalogService();