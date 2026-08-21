
const service = require('../services/catalogService');
exports.getAll = async (req, res) => { try { res.json(await service.getAll(req.user.id)); } catch(e) { res.status(400).json({error: e.message}); } };
exports.getById = async (req, res) => { try { res.json(await service.getById(req.params.id, req.user.id)); } catch(e) { res.status(400).json({error: e.message}); } };
exports.create = async (req, res) => { try { res.status(201).json(await service.create(req.body, req.user.id)); } catch(e) { res.status(400).json({error: e.message}); } };
exports.update = async (req, res) => { try { res.json(await service.update(req.params.id, req.body, req.user.id)); } catch(e) { res.status(400).json({error: e.message}); } };
exports.delete = async (req, res) => { try { await service.delete(req.params.id, req.user.id); res.json({message: 'Deleted'}); } catch(e) { res.status(400).json({error: e.message}); } };