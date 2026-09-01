const test = require('node:test');
const assert = require('node:assert/strict');
const { placeId } = require('../src/utils/order');

test('placeId moves an existing id to the requested position', () => {
  assert.deepEqual(placeId([10, 20, 30, 40], 30, 1), [10, 30, 20, 40]);
});

test('placeId inserts an id into another list', () => {
  assert.deepEqual(placeId([10, 20, 30], 99, 2), [10, 20, 99, 30]);
});

test('placeId clamps positions outside the available range', () => {
  assert.deepEqual(placeId([10, 20, 30], 20, -5), [20, 10, 30]);
  assert.deepEqual(placeId([10, 20, 30], 20, 50), [10, 30, 20]);
});

test('placeId removes duplicate occurrences of the moving id', () => {
  assert.deepEqual(placeId([10, 20, 20, 30], 20, 1), [10, 20, 30]);
});
