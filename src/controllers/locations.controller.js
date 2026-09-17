const locationsService = require('../services/locations.service');

async function searchLocations(req, res, next) {
  try {
    const result = await locationsService.searchLocations(
      req.user.id,
      req.boardId,
      Number(req.params.id),
      req.query.query
    );
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

async function updateLocation(req, res, next) {
  try {
    const location = await locationsService.updateLocation(
      req.user.id,
      req.boardId,
      Number(req.params.id),
      req.body
    );
    res.status(200).json({ data: location });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  searchLocations,
  updateLocation
};
