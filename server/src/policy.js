export function canCompleteTask(role) {
  return role === 'SUPER_ADMIN';
}

export function canExecuteTask(role, assigneeId, userId) {
  return role === 'CONTENT_PROVIDER' && assigneeId === userId;
}

export function canAssignTask(role, creatorId, userId) {
  return role === 'SUPER_ADMIN' || (role === 'ADMIN' && creatorId === userId);
}
