import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAll, flatten, newCode } from '../app/sync.js';
test('path updates merge, delete, and create parents', () => {
  const t = applyAll({ items: { eggs: { on: true, qty: 2 } } }, { 'items/eggs/on': false, '/items/milk/on': true, 'items/eggs/qty': null });
  assert.deepEqual(t, { items: { eggs: { on: false }, milk: { on: true } } });
});
test('flatten reverses into paths', () => assert.deepEqual(flatten({ a: { b: 1, c: { d: false } } }), { 'a/b': 1, 'a/c/d': false }));
test('codes are long and unique', () => { assert.match(newCode(), /^[0-9a-f]{32}$/); assert.notEqual(newCode(), newCode()); });
