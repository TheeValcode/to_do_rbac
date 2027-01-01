import test from 'node:test';
import assert from 'node:assert/strict';
import { canAssignTask, canCompleteTask, canExecuteTask } from '../src/policy.js';

test('only super admins can complete tasks', () => {
  assert.equal(canCompleteTask('SUPER_ADMIN'), true);
  assert.equal(canCompleteTask('ADMIN'), false);
  assert.equal(canCompleteTask('CONTENT_PROVIDER'), false);
});

test('only the assigned content provider can execute a task', () => {
  assert.equal(canExecuteTask('CONTENT_PROVIDER', 'provider-1', 'provider-1'), true);
  assert.equal(canExecuteTask('CONTENT_PROVIDER', 'provider-1', 'provider-2'), false);
  assert.equal(canExecuteTask('ADMIN', 'provider-1', 'admin-1'), false);
});

test('admins can assign only tasks they created', () => {
  assert.equal(canAssignTask('ADMIN', 'admin-1', 'admin-1'), true);
  assert.equal(canAssignTask('ADMIN', 'admin-1', 'admin-2'), false);
  assert.equal(canAssignTask('SUPER_ADMIN', 'admin-1', 'super-1'), true);
});
