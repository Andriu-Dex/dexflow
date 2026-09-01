function placeId(ids, movingId, requestedPosition) {
  const remainingIds = ids.filter((id) => id !== movingId);
  const position = Math.max(0, Math.min(requestedPosition, remainingIds.length));
  remainingIds.splice(position, 0, movingId);
  return remainingIds;
}

module.exports = {
  placeId
};
