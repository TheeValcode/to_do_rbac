import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import XLSX from 'xlsx';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { openDatabase } from './database.js';
import { seedSuperAdmin } from './seed-super-admin.js';

const app = express();
const port = Number(process.env.PORT || 4000);
const demo = process.env.DEMO_MODE === 'true';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const databasePath = path.resolve(root, process.env.DATABASE_PATH || 'data/dev.db');
const uploadDir = path.resolve(root, process.env.UPLOAD_DIR || 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });
const db = openDatabase(databasePath);
const seedResult = seedSuperAdmin(db);
if (seedResult.created) console.log(`Seeded super admin: ${seedResult.email}`);
generateRecurringOccurrences();
sendDueReminders();
if (!demo) setInterval(() => { generateRecurringOccurrences(); sendDueReminders(); }, 60 * 60 * 1000);
const demoUsers = [
  { id: 'demo-admin', name: 'Bola Adeyemi', email: 'admin@example.com', role: 'ADMIN', isActive: true },
  { id: 'demo-provider', name: 'Chidi Eze', email: 'provider@example.com', role: 'CONTENT_PROVIDER', isActive: true },
  { id: 'demo-provider-2', name: 'Fatima Bello', email: 'fatima@example.com', role: 'CONTENT_PROVIDER', isActive: true }
];

const demoUser = { id: 'demo-super-admin', name: 'Amina Okafor', email: 'admin@example.com', role: 'SUPER_ADMIN', isActive: true };
const demoTasks = [
  { id: 'task-1', title: 'Review weekly content calendar', description: 'Review and approve the content calendar for the next publishing cycle.', status: 'SUBMITTED_FOR_APPROVAL', priority: 'High', dueDate: '2027-01-03', assignee: { name: 'Chidi Eze' }, creator: { name: 'Amina Okafor' } },
  { id: 'task-2', title: 'Publish January campaign assets', description: 'Publish approved campaign assets across the agreed channels.', status: 'IN_PROGRESS', priority: 'Medium', dueDate: '2027-01-05', assignee: { name: 'Fatima Bello' }, creator: { name: 'Amina Okafor' } },
  { id: 'task-3', title: 'Update product FAQ', description: 'Update frequently asked questions with the latest product information.', status: 'APPROVED_COMPLETED', priority: 'Low', dueDate: '2026-12-28', assignee: { name: 'Chidi Eze' }, creator: { name: 'Amina Okafor' } }
];

function id() { return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; }
function sign(user) { return jwt.sign({ sub: user.id, role: user.role, email: user.email, name: user.name }, process.env.JWT_SECRET || 'dev-secret', { expiresIn: '15m' }); }
function hashToken(token) { return crypto.createHash('sha256').update(token).digest('hex'); }
function setupLink(userId) { const token = crypto.randomBytes(40).toString('hex'); db.prepare('INSERT INTO setup_tokens (id,user_id,token_hash,expires_at) VALUES (?,?,?,datetime(\'now\',\'+48 hours\'))').run(id(), userId, hashToken(token)); return `${process.env.CLIENT_URL || 'http://localhost:5173'}/setup-password?token=${token}`; }
function previewToken(type, userId, payload) { const token = crypto.randomBytes(32).toString('hex'); db.prepare("INSERT INTO import_previews (id,type,created_by_id,payload,expires_at) VALUES (?,?,?,?,datetime('now','+30 minutes'))").run(token, type, userId, JSON.stringify(payload)); return token; }
function issueRefreshToken(userId, res) {
  const token = crypto.randomBytes(48).toString('hex');
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO refresh_tokens (id,user_id,token_hash,expires_at) VALUES (?,?,?,?)').run(id(), userId, hashToken(token), expiresAt);
  res.cookie('refreshToken', token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 30 * 24 * 60 * 60 * 1000, path: '/api/auth' });
}
function issueSession(user, res) {
  res.cookie('accessToken', sign(user), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 15 * 60 * 1000 });
  issueRefreshToken(user.id, res);
}
function auth(req, res, next) {
  if (demo) { req.user = demoUser; return next(); }
  const token = req.cookies.accessToken;
  if (!token) return res.status(401).json({ message: 'Authentication required.' });
  try { req.user = jwt.verify(token, process.env.JWT_SECRET || 'dev-secret'); next(); } catch { res.status(401).json({ message: 'Session expired.' }); }
}
function allow(...roles) { return (req, res, next) => roles.includes(req.user.role) ? next() : res.status(403).json({ message: 'You do not have permission for this action.' }); }
function audit(actorId, action, targetId, metadata = {}) { if (!demo) db.prepare('INSERT INTO audit_logs (id, actor_id, action, target_id, metadata) VALUES (?, ?, ?, ?, ?)').run(id(), actorId, action, targetId, JSON.stringify(metadata)); }
function notify(userId, title, body) { if (!demo && userId) db.prepare('INSERT INTO notifications (id,user_id,title,body) VALUES (?,?,?,?)').run(id(), userId, title, body); }
function userForTask(taskId) { return db.prepare('SELECT * FROM tasks WHERE id=?').get(taskId); }
function canAccessTask(task, user) { return task && (user.role !== 'CONTENT_PROVIDER' || task.assignee_id === user.sub); }
function generateRecurringOccurrences() {
  if (demo) return;
  const tasks = db.prepare("SELECT * FROM tasks WHERE frequency != 'NONE' AND due_date IS NOT NULL").all();
  const step = { DAILY: 1, WEEKLY: 7, MONTHLY: 30, QUARTERLY: 91 };
  for (const task of tasks) {
    const last = db.prepare('SELECT due_date FROM task_occurrences WHERE task_id=? ORDER BY due_date DESC LIMIT 1').get(task.id);
    let due = new Date(last?.due_date || task.due_date);
    while (due < new Date()) due = new Date(due.getTime() + (task.frequency === 'CUSTOM' ? (task.recurrence_interval_days || 1) : (step[task.frequency] || 1)) * 86400000);
    db.prepare('INSERT OR IGNORE INTO task_occurrences (id,task_id,due_date,status) VALUES (?,?,?,?)').run(id(), task.id, due.toISOString(), task.assignee_id ? 'ASSIGNED' : 'DRAFT');
  }
}
function sendDueReminders() {
  if (demo) return;
  const upcoming = db.prepare("SELECT id,title,assignee_id,due_date FROM tasks WHERE assignee_id IS NOT NULL AND due_date IS NOT NULL AND status NOT IN ('APPROVED_COMPLETED','DRAFT') AND due_date > datetime('now') AND due_date <= datetime('now','+24 hours')").all();
  for (const task of upcoming) {
    const exists = db.prepare("SELECT id FROM notifications WHERE user_id=? AND title='Task due soon' AND body=? AND created_at >= datetime('now','-24 hours')").get(task.assignee_id, `${task.title} is due within 24 hours.`);
    if (!exists) notify(task.assignee_id, 'Task due soon', `${task.title} is due within 24 hours.`);
  }
}
function mapTask(row) { return row ? { ...row, dueDate: row.due_date, assignee: row.assignee_name ? { name: row.assignee_name } : null, creator: row.creator_name ? { name: row.creator_name } : null } : row; }
function taskSelect(where = '', params = []) { return db.prepare(`SELECT t.*, a.name AS assignee_name, c.name AS creator_name FROM tasks t LEFT JOIN users a ON a.id=t.assignee_id LEFT JOIN users c ON c.id=t.creator_id ${where} ORDER BY t.due_date ASC`).all(...params).map(mapTask); }
function parseCsv(text) { const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean); if (!lines.length) return []; const headers = lines.shift().split(',').map((h) => h.trim().toLowerCase()); return lines.map((line) => { const values = line.split(',').map((v) => v.trim().replace(/^"|"$/g, '')); return Object.fromEntries(headers.map((header, i) => [header, values[i] || ''])); }); }
function pdfReport(title, lines) { const esc = (value) => String(value).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'); const content = ['BT', '/F1 18 Tf', '40 760 Td', `(${esc(title)}) Tj`, '/F1 10 Tf', ...lines.flatMap((line) => ['0 -20 Td', `(${esc(line)}) Tj`]), 'ET'].join('\n'); const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']; let pdf = '%PDF-1.4\n'; const offsets = [0]; objects.forEach((object, index) => { offsets.push(pdf.length); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; }); const start = pdf.length; pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`; offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, '0')} 00000 n \n`; }); pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`; return Buffer.from(pdf); }
const storage = multer.diskStorage({ destination: (_req, _file, cb) => cb(null, uploadDir), filename: (_req, file, cb) => cb(null, `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '-')}`) });

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use('/api/auth', rateLimit({ windowMs: 60_000, limit: 20 }));

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'todo-rbac-api' }));
app.post('/api/auth/login', async (req, res) => {
  const body = z.object({ email: z.string().email(), password: z.string().min(8) }).safeParse(req.body);
  if (!body.success) return res.status(400).json({ message: 'Enter a valid email and password.' });
  if (demo) return res.json({ user: demoUser, demo: true });
  const user = db.prepare('SELECT * FROM users WHERE email=? AND is_active=1').get(body.data.email.toLowerCase());
  if (!user || !(await bcrypt.compare(body.data.password, user.password_hash))) return res.status(401).json({ message: 'Invalid email or password.' });
  issueSession(user, res);
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role, mustSetPassword: Boolean(user.must_set_password) } });
});
app.post('/api/auth/setup-password', async (req, res) => { const parsed = z.object({ token: z.string().min(20), password: z.string().min(8) }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ message: 'Use a valid setup token and a password of at least 8 characters.' }); const setup = db.prepare("SELECT * FROM setup_tokens WHERE token_hash=? AND used_at IS NULL AND expires_at > datetime('now')").get(hashToken(parsed.data.token)); if (!setup) return res.status(400).json({ message: 'This setup link is invalid or expired.' }); const passwordHash = await bcrypt.hash(parsed.data.password, 12); db.prepare("UPDATE users SET password_hash=?,must_set_password=0,updated_at=datetime('now') WHERE id=?").run(passwordHash, setup.user_id); db.prepare("UPDATE setup_tokens SET used_at=datetime('now') WHERE id=?").run(setup.id); audit(setup.user_id, 'PASSWORD_SETUP_COMPLETED', setup.user_id); res.json({ message: 'Password created. You can now sign in.' }); });
app.post('/api/auth/refresh', (req, res) => {
  const token = req.cookies.refreshToken;
  if (!token) return res.status(401).json({ message: 'Refresh token is missing.' });
  const stored = db.prepare("SELECT * FROM refresh_tokens WHERE token_hash=? AND revoked_at IS NULL AND expires_at > datetime('now')").get(hashToken(token));
  if (!stored) return res.status(401).json({ message: 'Refresh token is invalid or expired.' });
  const user = db.prepare('SELECT * FROM users WHERE id=? AND is_active=1').get(stored.user_id);
  if (!user) return res.status(401).json({ message: 'User account is unavailable.' });
  db.prepare("UPDATE refresh_tokens SET revoked_at=datetime('now') WHERE id=?").run(stored.id);
  issueSession(user, res);
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role, mustSetPassword: Boolean(user.must_set_password) } });
});
app.post('/api/auth/logout', (req, res) => {
  if (req.cookies.refreshToken) db.prepare("UPDATE refresh_tokens SET revoked_at=datetime('now') WHERE token_hash=?").run(hashToken(req.cookies.refreshToken));
  res.clearCookie('accessToken'); res.clearCookie('refreshToken', { path: '/api/auth' }); res.status(204).end();
});
app.get('/api/auth/me', auth, (req, res) => res.json({ user: req.user }));

app.get('/api/dashboard', auth, (req, res) => {
  if (demo) return res.json({ counts: { total: 24, pending: 5, overdue: 2, completed: 17 }, performance: [42, 56, 49, 68, 61, 78], recent: demoTasks });
  const scope = req.user.role === 'CONTENT_PROVIDER' ? ' WHERE assignee_id=?' : '';
  const args = req.user.role === 'CONTENT_PROVIDER' ? [req.user.sub] : [];
  const count = (extra = '') => db.prepare(`SELECT COUNT(*) AS count FROM tasks${scope ? `${scope} AND` : ' WHERE'} ${extra}`).get(...args).count;
  res.json({ counts: { total: count('1=1'), pending: count("status='SUBMITTED_FOR_APPROVAL'"), overdue: count("due_date < datetime('now') AND status != 'APPROVED_COMPLETED'"), completed: count("status='APPROVED_COMPLETED'") }, performance: [42, 56, 49, 68, 61, 78], recent: taskSelect(scope, args).slice(0, 5) });
});
app.get('/api/tasks', auth, (req, res) => { if (demo) return res.json({ tasks: demoTasks }); const where = req.user.role === 'CONTENT_PROVIDER' ? 'WHERE t.assignee_id=?' : ''; res.json({ tasks: taskSelect(where, req.user.role === 'CONTENT_PROVIDER' ? [req.user.sub] : []) }); });
app.post('/api/tasks', auth, allow('SUPER_ADMIN', 'ADMIN'), (req, res) => {
  const parsed = z.object({ title: z.string().min(3), description: z.string().min(1), priority: z.string().default('Medium'), dueDate: z.string().optional(), frequency: z.enum(['NONE', 'DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'CUSTOM']).default('NONE'), recurrenceIntervalDays: z.coerce.number().int().min(1).max(365).optional(), checklist: z.array(z.object({ label: z.string().min(1), required: z.boolean().default(true) })).default([]), assigneeId: z.string().optional(), managerId: z.string().optional() }).superRefine((value, ctx) => { if (value.frequency === 'CUSTOM' && !value.recurrenceIntervalDays) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['recurrenceIntervalDays'], message: 'Custom recurrence requires an interval.' }); }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Title and description are required.' });
  const taskId = id();
  if (demo) return res.status(201).json({ task: { id: taskId, ...parsed.data, status: 'DRAFT' } });
  db.prepare('INSERT INTO tasks (id,title,description,priority,due_date,frequency,recurrence_interval_days,status,creator_id,assignee_id,manager_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(taskId, parsed.data.title, parsed.data.description, parsed.data.priority, parsed.data.dueDate || null, parsed.data.frequency, parsed.data.recurrenceIntervalDays || null, parsed.data.assigneeId ? 'ASSIGNED' : 'DRAFT', req.user.sub, parsed.data.assigneeId || null, parsed.data.managerId || null);
  parsed.data.checklist.forEach((item, position) => db.prepare('INSERT INTO checklist_items (id,task_id,label,required,position) VALUES (?,?,?,?,?)').run(id(), taskId, item.label, item.required ? 1 : 0, position));
  if (parsed.data.dueDate) db.prepare('INSERT OR IGNORE INTO task_occurrences (id,task_id,due_date,status) VALUES (?,?,?,?)').run(id(), taskId, parsed.data.dueDate, parsed.data.assigneeId ? 'ASSIGNED' : 'DRAFT');
  audit(req.user.sub, 'TASK_CREATED', taskId); notify(parsed.data.assigneeId, 'New task assigned', `You have been assigned: ${parsed.data.title}`); res.status(201).json({ task: mapTask(db.prepare('SELECT * FROM tasks WHERE id=?').get(taskId)) });
});
app.patch('/api/tasks/:id/status', auth, (req, res) => {
  const parsed = z.object({ status: z.enum(['IN_PROGRESS', 'SUBMITTED_FOR_APPROVAL', 'APPROVED_COMPLETED']) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid task status.' });
  if (parsed.data.status === 'APPROVED_COMPLETED' && req.user.role !== 'SUPER_ADMIN') return res.status(403).json({ message: 'Only a super admin can approve and complete a task.' });
  if (!demo) {
    const task = userForTask(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found.' });
    if (['IN_PROGRESS', 'SUBMITTED_FOR_APPROVAL'].includes(parsed.data.status) && (req.user.role !== 'CONTENT_PROVIDER' || task.assignee_id !== req.user.sub)) return res.status(403).json({ message: 'Only the assigned content provider can execute and submit this task.' });
    if (parsed.data.status === 'SUBMITTED_FOR_APPROVAL') {
      const incomplete = db.prepare('SELECT COUNT(*) AS count FROM checklist_items WHERE task_id=? AND required=1 AND complete=0').get(req.params.id).count;
      if (incomplete) return res.status(400).json({ message: 'Complete all required checklist items before submitting.' });
    }
  }
  if (demo) return res.json({ task: { id: req.params.id, status: parsed.data.status } });
  const task = userForTask(req.params.id);
  db.prepare("UPDATE tasks SET status=?, updated_at=datetime('now') WHERE id=?").run(parsed.data.status, req.params.id); audit(req.user.sub, `TASK_${parsed.data.status}`, req.params.id); if (parsed.data.status === 'SUBMITTED_FOR_APPROVAL') notify(task.manager_id || task.creator_id, 'Task submitted for approval', 'A task is ready for your review.'); if (parsed.data.status === 'APPROVED_COMPLETED') notify(task.assignee_id, 'Task approved', 'Your submitted task was approved and completed.'); res.json({ task: mapTask(db.prepare('SELECT * FROM tasks WHERE id=?').get(req.params.id)) });
});
app.patch('/api/tasks/:id/assignment', auth, (req, res) => {
  if (!['SUPER_ADMIN', 'ADMIN'].includes(req.user.role)) return res.status(403).json({ message: 'You cannot assign tasks.' });
  const parsed = z.object({ assigneeId: z.string().min(1), managerId: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'A content provider and line manager are required.' });
  if (demo) return res.json({ message: 'Task assignment updated.' });
  const task = userForTask(req.params.id); if (!task) return res.status(404).json({ message: 'Task not found.' });
  if (req.user.role !== 'SUPER_ADMIN' && task.creator_id !== req.user.sub) return res.status(403).json({ message: 'Only the task creator or super admin can assign this task.' });
  const assignee = db.prepare("SELECT id FROM users WHERE id=? AND role='CONTENT_PROVIDER' AND is_active=1").get(parsed.data.assigneeId); const manager = db.prepare("SELECT id FROM users WHERE id=? AND role IN ('ADMIN','SUPER_ADMIN') AND is_active=1").get(parsed.data.managerId);
  if (!assignee || !manager) return res.status(400).json({ message: 'Choose a valid content provider and line manager.' });
  db.prepare("UPDATE tasks SET assignee_id=?, manager_id=?, status='ASSIGNED', updated_at=datetime('now') WHERE id=?").run(assignee.id, manager.id, req.params.id); notify(assignee.id, 'Task assigned', `You have been assigned: ${task.title}`); audit(req.user.sub, 'TASK_ASSIGNED', req.params.id, parsed.data); res.json({ message: 'Task assigned.' });
});
app.post('/api/tasks/:id/return', auth, (req, res) => {
  if (!['SUPER_ADMIN', 'ADMIN'].includes(req.user.role)) return res.status(403).json({ message: 'Only a line manager can return work for correction.' });
  const parsed = z.object({ comment: z.string().min(1).max(5000) }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ message: 'A correction comment is required.' });
  if (demo) return res.json({ message: 'Task returned for correction.' });
  const task = userForTask(req.params.id); if (!task || task.status !== 'SUBMITTED_FOR_APPROVAL') return res.status(400).json({ message: 'Only submitted tasks can be returned.' });
  db.prepare("UPDATE tasks SET status='IN_PROGRESS', updated_at=datetime('now') WHERE id=?").run(req.params.id); db.prepare('INSERT INTO comments (id,body,task_id,author_id) VALUES (?,?,?,?)').run(id(), `Returned for correction: ${parsed.data.comment}`, req.params.id, req.user.sub); notify(task.assignee_id, 'Task needs correction', parsed.data.comment); audit(req.user.sub, 'TASK_RETURNED_FOR_CORRECTION', req.params.id); res.json({ message: 'Task returned for correction.' });
});

app.get('/api/tasks/:id', auth, (req, res) => {
  if (demo) return res.json({ task: demoTasks.find((task) => task.id === req.params.id) || demoTasks[0], checklist: [], comments: [], proof: [] });
  const task = mapTask(db.prepare('SELECT t.*, a.name AS assignee_name, c.name AS creator_name FROM tasks t LEFT JOIN users a ON a.id=t.assignee_id LEFT JOIN users c ON c.id=t.creator_id WHERE t.id=?').get(req.params.id));
  if (!task) return res.status(404).json({ message: 'Task not found.' });
  if (req.user.role === 'CONTENT_PROVIDER' && task.assignee_id !== req.user.sub) return res.status(403).json({ message: 'You cannot view this task.' });
  res.json({ task, checklist: db.prepare('SELECT id,label,required,complete,position FROM checklist_items WHERE task_id=? ORDER BY position').all(req.params.id), comments: db.prepare('SELECT c.*,u.name AS author_name FROM comments c JOIN users u ON u.id=c.author_id WHERE c.task_id=? ORDER BY c.created_at DESC').all(req.params.id).map((c) => ({ ...c, author: { name: c.author_name } })), proof: db.prepare('SELECT id,original_name,mime_type,size,created_at FROM proof_files WHERE task_id=? ORDER BY created_at DESC').all(req.params.id) });
});
app.get('/api/tasks/:id/occurrences', auth, (req, res) => { if (demo) return res.json({ occurrences: [{ id: 'demo-occurrence', dueDate: demoTasks[0].dueDate, status: demoTasks[0].status }] }); const task = userForTask(req.params.id); if (!canAccessTask(task, req.user)) return res.status(403).json({ message: 'You cannot view this task.' }); res.json({ occurrences: db.prepare('SELECT id,due_date,status,created_at FROM task_occurrences WHERE task_id=? ORDER BY due_date DESC').all(req.params.id).map((o) => ({ ...o, dueDate: o.due_date, createdAt: o.created_at })) }); });
app.patch('/api/tasks/:id/occurrences/:occurrenceId/status', auth, (req, res) => { const parsed = z.object({ status: z.enum(['ASSIGNED', 'IN_PROGRESS', 'SUBMITTED_FOR_APPROVAL', 'APPROVED_COMPLETED']) }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ message: 'Invalid occurrence status.' }); const task = userForTask(req.params.id); if (!canAccessTask(task, req.user)) return res.status(403).json({ message: 'You cannot update this occurrence.' }); if (parsed.data.status === 'APPROVED_COMPLETED' && req.user.role !== 'SUPER_ADMIN') return res.status(403).json({ message: 'Only a super admin can complete an occurrence.' }); if (parsed.data.status !== 'APPROVED_COMPLETED' && req.user.role !== 'CONTENT_PROVIDER') return res.status(403).json({ message: 'Only the assigned content provider can update an occurrence.' }); if (demo) return res.json({ message: 'Occurrence updated.' }); db.prepare('UPDATE task_occurrences SET status=? WHERE id=? AND task_id=?').run(parsed.data.status, req.params.occurrenceId, req.params.id); audit(req.user.sub, `OCCURRENCE_${parsed.data.status}`, req.params.id, { occurrenceId: req.params.occurrenceId }); res.json({ message: 'Occurrence updated.' }); });
app.post('/api/tasks/:id/comments', auth, (req, res) => { const parsed = z.object({ body: z.string().min(1).max(5000) }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ message: 'Comment cannot be empty.' }); if (!demo) { if (!canAccessTask(userForTask(req.params.id), req.user)) return res.status(403).json({ message: 'You cannot comment on this task.' }); db.prepare('INSERT INTO comments (id,body,task_id,author_id) VALUES (?,?,?,?)').run(id(), parsed.data.body, req.params.id, req.user.sub); audit(req.user.sub, 'COMMENT_ADDED', req.params.id); } res.status(201).json({ message: 'Comment added.' }); });
app.patch('/api/tasks/:taskId/checklist/:itemId', auth, (req, res) => { const parsed = z.object({ complete: z.boolean() }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ message: 'Invalid checklist value.' }); if (demo) return res.json({ ok: true }); if (!canAccessTask(userForTask(req.params.taskId), req.user)) return res.status(403).json({ message: 'You cannot update this task.' }); db.prepare('UPDATE checklist_items SET complete=? WHERE id=? AND task_id=?').run(parsed.data.complete ? 1 : 0, req.params.itemId, req.params.taskId); audit(req.user.sub, 'CHECKLIST_UPDATED', req.params.taskId, { itemId: req.params.itemId }); res.json({ ok: true }); });

app.get('/api/users', auth, allow('SUPER_ADMIN', 'ADMIN'), (req, res) => { if (demo) return res.json({ users: [demoUser, ...demoUsers].filter((u) => req.user.role === 'SUPER_ADMIN' || u.role === 'CONTENT_PROVIDER') }); const users = req.user.role === 'ADMIN' ? db.prepare("SELECT id,name,email,role,is_active,created_at FROM users WHERE role='CONTENT_PROVIDER' ORDER BY name").all() : db.prepare('SELECT id,name,email,role,is_active,created_at FROM users ORDER BY name').all(); res.json({ users: users.map((u) => ({ ...u, isActive: Boolean(u.is_active) })) }); });
app.post('/api/users', auth, allow('SUPER_ADMIN', 'ADMIN'), async (req, res) => { const parsed = z.object({ name: z.string().min(2), email: z.string().email(), role: z.enum(['SUPER_ADMIN', 'ADMIN', 'CONTENT_PROVIDER']).default('CONTENT_PROVIDER') }).safeParse(req.body); if (!parsed.success || (req.user.role === 'ADMIN' && parsed.data.role !== 'CONTENT_PROVIDER')) return res.status(400).json({ message: 'Admins can create content providers only.' }); try { const userId = id(); db.prepare('INSERT INTO users (id,name,email,password_hash,role,must_set_password) VALUES (?,?,?,?,?,1)').run(userId, parsed.data.name, parsed.data.email.toLowerCase(), await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12), parsed.data.role); const setupUrl = setupLink(userId); audit(req.user.sub, 'USER_CREATED', userId); res.status(201).json({ user: { id: userId, name: parsed.data.name, email: parsed.data.email, role: parsed.data.role }, setupUrl }); } catch { res.status(409).json({ message: 'A user with that email already exists.' }); } });
app.patch('/api/users/:id', auth, allow('SUPER_ADMIN'), (req, res) => { const parsed = z.object({ name: z.string().min(2).optional(), email: z.string().email().optional(), role: z.enum(['SUPER_ADMIN', 'ADMIN', 'CONTENT_PROVIDER']).optional(), isActive: z.boolean().optional() }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ message: 'Invalid user details.' }); if (req.params.id === req.user.sub && parsed.data.isActive === false) return res.status(400).json({ message: 'You cannot deactivate your own account.' }); const existing = db.prepare('SELECT id FROM users WHERE id=?').get(req.params.id); if (!existing) return res.status(404).json({ message: 'User not found.' }); const fields = []; const values = []; for (const [key, value] of Object.entries(parsed.data)) { fields.push(`${key === 'isActive' ? 'is_active' : key}=?`); values.push(key === 'isActive' ? (value ? 1 : 0) : value); } if (fields.length) db.prepare(`UPDATE users SET ${fields.join(',')},updated_at=datetime('now') WHERE id=?`).run(...values, req.params.id); audit(req.user.sub, 'USER_UPDATED', req.params.id, parsed.data); res.json({ message: 'User updated.' }); });
const importUpload = multer({ storage, limits: { fileSize: 2 * 1024 * 1024 } });
app.post('/api/users/import', auth, allow('SUPER_ADMIN', 'ADMIN'), importUpload.single('file'), async (req, res) => { if (!req.file) return res.status(400).json({ message: 'Upload a CSV file.' }); const rows = parseCsv(fs.readFileSync(req.file.path, 'utf8')); const errors = []; const setupUrls = []; let created = 0; for (const [index, row] of rows.entries()) { const role = row.role || 'CONTENT_PROVIDER'; if (!row.name || !z.string().email().safeParse(row.email).success || (req.user.role === 'ADMIN' && role !== 'CONTENT_PROVIDER')) { errors.push(`Row ${index + 2}: invalid name, email, or role.`); continue; } if (db.prepare('SELECT id FROM users WHERE email=?').get(row.email.toLowerCase())) { errors.push(`Row ${index + 2}: duplicate email skipped.`); continue; } const userId = id(); db.prepare('INSERT INTO users (id,name,email,password_hash,role,must_set_password) VALUES (?,?,?,?,?,1)').run(userId, row.name, row.email.toLowerCase(), await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12), role); setupUrls.push({ email: row.email.toLowerCase(), setupUrl: setupLink(userId) }); created++; } fs.rmSync(req.file.path, { force: true }); const jobId = id(); db.prepare('INSERT INTO import_jobs (id,type,created_by_id,created_count,skipped_count,error_count,errors) VALUES (?,?,?,?,?,?,?)').run(jobId, 'USERS_CSV', req.user.sub, created, errors.length, errors.length, JSON.stringify(errors)); audit(req.user.sub, 'USERS_IMPORTED', jobId, { created, skipped: errors.length }); res.status(201).json({ jobId, created, skipped: errors.length, errors, setupUrls }); });
app.post('/api/tasks/import', auth, allow('SUPER_ADMIN'), importUpload.single('file'), (req, res) => { if (!req.file) return res.status(400).json({ message: 'Upload an Excel file.' }); const workbook = XLSX.readFile(req.file.path); const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: '' }); const errors = []; let created = 0; for (const [index, row] of rows.entries()) { const title = row.title || row.Title; const description = row.description || row.Description || ''; const email = String(row.assignee_email || row.assigneeEmail || row.assignee || '').toLowerCase(); const assignee = email ? db.prepare("SELECT id FROM users WHERE email=? AND role='CONTENT_PROVIDER'").get(email) : null; if (!title || !description || (email && !assignee)) { errors.push(`Row ${index + 2}: missing title/description or invalid assignee.`); continue; } const taskId = id(); db.prepare('INSERT INTO tasks (id,title,description,priority,due_date,frequency,recurrence_interval_days,creator_id,assignee_id,status) VALUES (?,?,?,?,?,?,?,?,?,?)').run(taskId, title, description, row.priority || 'Medium', row.due_date || row.dueDate || null, row.frequency || 'NONE', row.recurrence_interval_days || null, req.user.sub, assignee?.id || null, assignee ? 'ASSIGNED' : 'DRAFT'); created++; } fs.rmSync(req.file.path, { force: true }); const jobId = id(); db.prepare('INSERT INTO import_jobs (id,type,created_by_id,created_count,skipped_count,error_count,errors) VALUES (?,?,?,?,?,?,?)').run(jobId, 'TASKS_EXCEL', req.user.sub, created, errors.length, errors.length, JSON.stringify(errors)); audit(req.user.sub, 'TASKS_IMPORTED', jobId, { created, skipped: errors.length }); res.status(201).json({ jobId, created, skipped: errors.length, errors, templateColumns: ['title', 'description', 'assignee_email', 'due_date', 'priority', 'frequency', 'recurrence_interval_days'] }); });
app.get('/api/templates/users.csv', auth, allow('SUPER_ADMIN', 'ADMIN'), (_req, res) => { res.type('text/csv').set('Content-Disposition', 'attachment; filename="users-template.csv"').send('name,email,role\nExample User,example@example.com,CONTENT_PROVIDER\n'); });
app.get('/api/templates/tasks.xlsx', auth, allow('SUPER_ADMIN'), (_req, res) => { const workbook = XLSX.utils.book_new(); const sheet = XLSX.utils.json_to_sheet([{ title: 'Example task', description: 'Example description', assignee_email: 'provider@example.com', due_date: '2027-01-15', priority: 'Medium', frequency: 'NONE', recurrence_interval_days: '' }]); XLSX.utils.book_append_sheet(workbook, sheet, 'Tasks'); const file = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }); res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').set('Content-Disposition', 'attachment; filename="tasks-template.xlsx"').send(file); });
app.post('/api/imports/users/preview', auth, allow('SUPER_ADMIN', 'ADMIN'), importUpload.single('file'), (req, res) => { if (!req.file) return res.status(400).json({ message: 'Upload a CSV file.' }); const rows = parseCsv(fs.readFileSync(req.file.path, 'utf8')); fs.rmSync(req.file.path, { force: true }); const errors = rows.flatMap((row, index) => (!row.name || !z.string().email().safeParse(row.email).success || (req.user.role === 'ADMIN' && (row.role || 'CONTENT_PROVIDER') !== 'CONTENT_PROVIDER')) ? [`Row ${index + 2}: invalid name, email, or role.`] : []); const token = previewToken('USERS_CSV', req.user.sub, { rows, errors }); res.json({ previewToken: token, type: 'USERS_CSV', total: rows.length, valid: rows.length - errors.length, errors, rows: rows.slice(0, 20) }); });
app.post('/api/imports/tasks/preview', auth, allow('SUPER_ADMIN'), importUpload.single('file'), (req, res) => { if (!req.file) return res.status(400).json({ message: 'Upload an Excel file.' }); const workbook = XLSX.readFile(req.file.path); const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: '' }); fs.rmSync(req.file.path, { force: true }); const errors = rows.flatMap((row, index) => (!row.title || !row.description) ? [`Row ${index + 2}: title and description are required.`] : []); const token = previewToken('TASKS_EXCEL', req.user.sub, { rows, errors }); res.json({ previewToken: token, type: 'TASKS_EXCEL', total: rows.length, valid: rows.length - errors.length, errors, rows: rows.slice(0, 20) }); });
app.post('/api/imports/:token/commit', auth, allow('SUPER_ADMIN', 'ADMIN'), async (req, res) => { const preview = db.prepare("SELECT * FROM import_previews WHERE id=? AND created_by_id=? AND used_at IS NULL AND expires_at > datetime('now')").get(req.params.token, req.user.sub); if (!preview) return res.status(400).json({ message: 'This import preview is invalid or expired.' }); const data = JSON.parse(preview.payload); if (preview.type === 'TASKS_EXCEL' && req.user.role !== 'SUPER_ADMIN') return res.status(403).json({ message: 'Only a super admin can import tasks.' }); let created = 0; const errors = [...data.errors]; if (preview.type === 'USERS_CSV') { for (const [index, row] of data.rows.entries()) { const role = row.role || 'CONTENT_PROVIDER'; if (errors.some((error) => error.startsWith(`Row ${index + 2}:`)) || db.prepare('SELECT id FROM users WHERE email=?').get(row.email.toLowerCase())) { if (!errors.some((error) => error.startsWith(`Row ${index + 2}:`))) errors.push(`Row ${index + 2}: duplicate email skipped.`); continue; } const userId = id(); db.prepare('INSERT INTO users (id,name,email,password_hash,role,must_set_password) VALUES (?,?,?,?,?,1)').run(userId, row.name, row.email.toLowerCase(), await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12), role); setupLink(userId); created++; } } else { for (const [index, row] of data.rows.entries()) { const title = row.title || row.Title; const description = row.description || row.Description || ''; const email = String(row.assignee_email || row.assigneeEmail || row.assignee || '').toLowerCase(); const assignee = email ? db.prepare("SELECT id FROM users WHERE email=? AND role='CONTENT_PROVIDER'").get(email) : null; if (errors.some((error) => error.startsWith(`Row ${index + 2}:`)) || !title || !description || (email && !assignee)) continue; db.prepare('INSERT INTO tasks (id,title,description,priority,due_date,frequency,recurrence_interval_days,creator_id,assignee_id,status) VALUES (?,?,?,?,?,?,?,?,?,?)').run(id(), title, description, row.priority || 'Medium', row.due_date || row.dueDate || null, row.frequency || 'NONE', row.recurrence_interval_days || null, req.user.sub, assignee?.id || null, assignee ? 'ASSIGNED' : 'DRAFT'); created++; } } db.prepare("UPDATE import_previews SET used_at=datetime('now') WHERE id=?").run(preview.id); const jobId = id(); db.prepare('INSERT INTO import_jobs (id,type,created_by_id,created_count,skipped_count,error_count,errors) VALUES (?,?,?,?,?,?,?)').run(jobId, preview.type, req.user.sub, created, errors.length, errors.length, JSON.stringify(errors)); audit(req.user.sub, `${preview.type}_COMMITTED`, jobId, { created, skipped: errors.length }); res.status(201).json({ jobId, created, skipped: errors.length, errors }); });
app.get('/api/imports', auth, allow('SUPER_ADMIN', 'ADMIN'), (req, res) => { const jobs = db.prepare('SELECT id,type,created_count,skipped_count,error_count,errors,created_at FROM import_jobs WHERE created_by_id=? ORDER BY created_at DESC LIMIT 25').all(req.user.sub).map((job) => ({ ...job, errors: JSON.parse(job.errors || '[]') })); res.json({ jobs }); });
app.get('/api/imports/:id/errors.pdf', auth, allow('SUPER_ADMIN', 'ADMIN'), (req, res) => { const job = db.prepare('SELECT * FROM import_jobs WHERE id=? AND created_by_id=?').get(req.params.id, req.user.sub); if (!job) return res.status(404).json({ message: 'Import job not found.' }); const errors = JSON.parse(job.errors || '[]'); res.type('application/pdf').set('Content-Disposition', `attachment; filename="${job.type.toLowerCase()}-${job.id}-errors.pdf"`).send(pdfReport(`${job.type} import errors`, errors.length ? errors : ['No errors were recorded.'])); });
app.get('/api/audit', auth, allow('SUPER_ADMIN', 'ADMIN'), (req, res) => { const logs = req.user.role === 'SUPER_ADMIN' ? db.prepare('SELECT a.*,u.name AS actor_name FROM audit_logs a JOIN users u ON u.id=a.actor_id ORDER BY a.created_at DESC LIMIT 100').all() : db.prepare('SELECT a.*,u.name AS actor_name FROM audit_logs a JOIN users u ON u.id=a.actor_id WHERE a.actor_id=? ORDER BY a.created_at DESC LIMIT 100').all(req.user.sub); res.json({ logs: logs.map((log) => ({ ...log, actor: log.actor_name })) }); });

app.get('/api/reports/tasks.pdf', auth, (req, res) => { const rows = demo ? demoTasks : taskSelect(req.user.role === 'CONTENT_PROVIDER' ? 'WHERE t.assignee_id=?' : '', req.user.role === 'CONTENT_PROVIDER' ? [req.user.sub] : []); const lines = [`Generated: ${new Date().toLocaleString('en-NG', { timeZone: 'Africa/Lagos' })}`, '', ...rows.map((task) => `${task.status.replaceAll('_', ' ')} | ${task.title} | Due: ${task.dueDate || '—'}`)]; res.type('application/pdf').set('Content-Disposition', 'attachment; filename="task-report.pdf"').send(pdfReport('Todo RBAC task report', lines)); });

app.get('/api/profile', auth, (req, res) => { if (demo) return res.json({ user: demoUser }); const u = db.prepare('SELECT id,name,email,role,is_active FROM users WHERE id=?').get(req.user.sub); res.json({ user: { ...u, isActive: Boolean(u.is_active) } }); });
app.patch('/api/profile', auth, (req, res) => { const parsed = z.object({ name: z.string().min(2).max(100) }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ message: 'Name must be at least 2 characters.' }); if (demo) return res.json({ user: { ...demoUser, name: parsed.data.name } }); db.prepare("UPDATE users SET name=?,updated_at=datetime('now') WHERE id=?").run(parsed.data.name, req.user.sub); audit(req.user.sub, 'PROFILE_UPDATED', req.user.sub); res.json({ user: db.prepare('SELECT id,name,email,role FROM users WHERE id=?').get(req.user.sub) }); });
app.patch('/api/profile/password', auth, async (req, res) => { const parsed = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8) }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ message: 'Use a password of at least 8 characters.' }); if (demo) return res.json({ message: 'Password updated in demo mode.' }); const u = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.sub); if (!u || !(await bcrypt.compare(parsed.data.currentPassword, u.password_hash))) return res.status(400).json({ message: 'Current password is incorrect.' }); db.prepare("UPDATE users SET password_hash=?,must_set_password=0,updated_at=datetime('now') WHERE id=?").run(await bcrypt.hash(parsed.data.newPassword, 12), req.user.sub); audit(req.user.sub, 'PASSWORD_CHANGED', req.user.sub); res.json({ message: 'Password updated.' }); });

app.get('/api/notifications', auth, (req, res) => { if (demo) return res.json({ notifications: [{ id: 'n1', title: 'Approval needed', body: 'Review weekly content calendar', readAt: null, createdAt: new Date().toISOString() }, { id: 'n2', title: 'Task completed', body: 'Product FAQ was approved', readAt: new Date().toISOString(), createdAt: new Date().toISOString() }] }); res.json({ notifications: db.prepare('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 20').all(req.user.sub).map((n) => ({ ...n, readAt: n.read_at, createdAt: n.created_at })) }); });

const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (_req, file, cb) => cb(null, /^(image\/(jpeg|png|webp)|application\/pdf|video\/mp4|video\/webm)$/.test(file.mimetype)) });
app.post('/api/tasks/:id/proof', auth, upload.single('proof'), (req, res) => { if (!req.file) return res.status(400).json({ message: 'Upload an image, PDF, MP4, or WebM file up to 10 MB.' }); if (demo) return res.status(201).json({ proof: { path: req.file.path, originalName: req.file.originalname } }); if (!canAccessTask(userForTask(req.params.id), req.user)) return res.status(403).json({ message: 'You cannot upload proof for this task.' }); const proofId = id(); db.prepare('INSERT INTO proof_files (id,task_id,original_name,path,mime_type,size,uploaded_by_id) VALUES (?,?,?,?,?,?,?)').run(proofId, req.params.id, req.file.originalname, path.relative(root, req.file.path), req.file.mimetype, req.file.size, req.user.sub); audit(req.user.sub, 'PROOF_UPLOADED', req.params.id, { proofId }); res.status(201).json({ proof: { id: proofId, path: path.relative(root, req.file.path), originalName: req.file.originalname } }); });

app.use((err, _req, res, _next) => { if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'Files must be 10 MB or smaller.' }); console.error(err); res.status(500).json({ message: 'Something went wrong.' }); });
app.listen(port, () => console.log(`Todo RBAC API listening on http://localhost:${port}`));

export { app };
