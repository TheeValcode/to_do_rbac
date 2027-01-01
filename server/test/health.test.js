import test from 'node:test';
import assert from 'node:assert/strict';

test('project test runner is configured', () => {
  assert.equal(typeof process.version, 'string');
});
