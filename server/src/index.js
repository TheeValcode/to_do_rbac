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

const demoUser = { id: 'demo-super-admin', name: 'Amina Okafor', email: 'admin@example.com', role: 'SUPER_ADMIN', isActive: true };
const demoTasks = [
  { id: 'task-1', title: 'Review weekly content calendar', description: 'Review and approve the content calendar for the next publishing cycle.', status: 'SUBMITTED_FOR_APPROVAL', priority: 'High', dueDate: '2027-01-03', assignee: { name: 'Chidi Eze' }, creator: { name: 'Amina Okafor' } },
  { id: 'task-2', title: 'Publish January campaign assets', description: 'Publish approved campaign assets across the agreed channels.', status: 'IN_PROGRESS', priority: 'Medium', dueDate: '2027-01-05', assignee: { name: 'Fatima Bello' }, creator: { name: 'Amina Okafor' } },
  { id: 'task-3', title: 'Update product FAQ', description: 'Update frequently asked questions with the latest product information.', status: 'APPROVED_COMPLETED', priority: 'Low', dueDate: '2026-12-28', assignee: { name: 'Chidi Eze' }, creator: { name: 'Amina Okafor' } }
];

function id() { return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; }
function sign(user) { return jwt.sign({ sub: user.id, role: user.role, email: user.email, name: user.name }, process.env.JWT_SECRET || 'dev-secret', { expiresIn: '15m' }); }
function hashToken(token) { return crypto.createHash('sha256').update(token).digest('hex'); }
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
  const parsed = z.object({ title: z.string().min(3), description: z.string().min(1), priority: z.string().default('Medium'), dueDate: z.string().optional(), frequency: z.enum(['NONE', 'DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'CUSTOM']).default('NONE'), checklist: z.array(z.object({ label: z.string().min(1), required: z.boolean().default(true) })).default([]), assigneeId: z.string().optional(), managerId: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Title and description are required.' });
  const taskId = id();
  if (demo) return res.status(201).json({ task: { id: taskId, ...parsed.data, status: 'DRAFT' } });
  db.prepare('INSERT INTO tasks (id,title,description,priority,due_date,frequency,creator_id,assignee_id,manager_id) VALUES (?,?,?,?,?,?,?,?,?)').run(taskId, parsed.data.title, parsed.data.description, parsed.data.priority, parsed.data.dueDate || null, parsed.data.frequency, req.user.sub, parsed.data.assigneeId || null, parsed.data.managerId || null);
  parsed.data.checklist.forEach((item, position) => db.prepare('INSERT INTO checklist_items (id,task_id,label,required,position) VALUES (?,?,?,?,?)').run(id(), taskId, item.label, item.required ? 1 : 0, position));
  if (parsed.data.dueDate) db.prepare('INSERT OR IGNORE INTO task_occurrences (id,task_id,due_date,status) VALUES (?,?,?,?)').run(id(), taskId, parsed.data.dueDate, parsed.data.assigneeId ? 'ASSIGNED' : 'DRAFT');
  audit(req.user.sub, 'TASK_CREATED', taskId); res.status(201).json({ task: mapTask(db.prepare('SELECT * FROM tasks WHERE id=?').get(taskId)) });
});
app.patch('/api/tasks/:id/status', auth, (req, res) => {
  const parsed = z.object({ status: z.enum(['IN_PROGRESS', 'SUBMITTED_FOR_APPROVAL', 'APPROVED_COMPLETED']) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid task status.' });
  if (parsed.data.status === 'APPROVED_COMPLETED' && req.user.role !== 'SUPER_ADMIN') return res.status(403).json({ message: 'Only a super admin can approve and complete a task.' });
  if (demo) return res.json({ task: { id: req.params.id, status: parsed.data.status } });
  db.prepare("UPDATE tasks SET status=?, updated_at=datetime('now') WHERE id=?").run(parsed.data.status, req.params.id); audit(req.user.sub, `TASK_${parsed.data.status}`, req.params.id); res.json({ task: mapTask(db.prepare('SELECT * FROM tasks WHERE id=?').get(req.params.id)) });
});

app.get('/api/tasks/:id', auth, (req, res) => {
  if (demo) return res.json({ task: demoTasks.find((task) => task.id === req.params.id) || demoTasks[0], checklist: [], comments: [], proof: [] });
  const task = mapTask(db.prepare('SELECT t.*, a.name AS assignee_name, c.name AS creator_name FROM tasks t LEFT JOIN users a ON a.id=t.assignee_id LEFT JOIN users c ON c.id=t.creator_id WHERE t.id=?').get(req.params.id));
  if (!task) return res.status(404).json({ message: 'Task not found.' });
  if (req.user.role === 'CONTENT_PROVIDER' && task.assignee_id !== req.user.sub) return res.status(403).json({ message: 'You cannot view this task.' });
  res.json({ task, checklist: db.prepare('SELECT id,label,required,complete,position FROM checklist_items WHERE task_id=? ORDER BY position').all(req.params.id), comments: db.prepare('SELECT c.*,u.name AS author_name FROM comments c JOIN users u ON u.id=c.author_id WHERE c.task_id=? ORDER BY c.created_at DESC').all(req.params.id).map((c) => ({ ...c, author: { name: c.author_name } })), proof: db.prepare('SELECT id,original_name,mime_type,size,created_at FROM proof_files WHERE task_id=? ORDER BY created_at DESC').all(req.params.id) });
});
app.post('/api/tasks/:id/comments', auth, (req, res) => { const parsed = z.object({ body: z.string().min(1).max(5000) }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ message: 'Comment cannot be empty.' }); if (!demo) { db.prepare('INSERT INTO comments (id,body,task_id,author_id) VALUES (?,?,?,?)').run(id(), parsed.data.body, req.params.id, req.user.sub); audit(req.user.sub, 'COMMENT_ADDED', req.params.id); } res.status(201).json({ message: 'Comment added.' }); });
app.patch('/api/tasks/:taskId/checklist/:itemId', auth, (req, res) => { const parsed = z.object({ complete: z.boolean() }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ message: 'Invalid checklist value.' }); if (demo) return res.json({ ok: true }); db.prepare('UPDATE checklist_items SET complete=? WHERE id=? AND task_id=?').run(parsed.data.complete ? 1 : 0, req.params.itemId, req.params.taskId); audit(req.user.sub, 'CHECKLIST_UPDATED', req.params.taskId, { itemId: req.params.itemId }); res.json({ ok: true }); });

app.get('/api/users', auth, allow('SUPER_ADMIN', 'ADMIN'), (req, res) => { const users = req.user.role === 'ADMIN' ? db.prepare("SELECT id,name,email,role,is_active,created_at FROM users WHERE role='CONTENT_PROVIDER' ORDER BY name").all() : db.prepare('SELECT id,name,email,role,is_active,created_at FROM users ORDER BY name').all(); res.json({ users: users.map((u) => ({ ...u, isActive: Boolean(u.is_active) })) }); });
app.post('/api/users', auth, allow('SUPER_ADMIN', 'ADMIN'), async (req, res) => { const parsed = z.object({ name: z.string().min(2), email: z.string().email(), role: z.enum(['SUPER_ADMIN', 'ADMIN', 'CONTENT_PROVIDER']).default('CONTENT_PROVIDER') }).safeParse(req.body); if (!parsed.success || (req.user.role === 'ADMIN' && parsed.data.role !== 'CONTENT_PROVIDER')) return res.status(400).json({ message: 'Admins can create content providers only.' }); const temporaryPassword = crypto.randomBytes(9).toString('base64url'); try { const userId = id(); db.prepare('INSERT INTO users (id,name,email,password_hash,role,must_set_password) VALUES (?,?,?,?,?,1)').run(userId, parsed.data.name, parsed.data.email.toLowerCase(), await bcrypt.hash(temporaryPassword, 12), parsed.data.role); audit(req.user.sub, 'USER_CREATED', userId); res.status(201).json({ user: { id: userId, name: parsed.data.name, email: parsed.data.email, role: parsed.data.role }, temporaryPassword }); } catch { res.status(409).json({ message: 'A user with that email already exists.' }); } });
const importUpload = multer({ storage, limits: { fileSize: 2 * 1024 * 1024 } });
app.post('/api/users/import', auth, allow('SUPER_ADMIN', 'ADMIN'), importUpload.single('file'), async (req, res) => { if (!req.file) return res.status(400).json({ message: 'Upload a CSV file.' }); const rows = parseCsv(fs.readFileSync(req.file.path, 'utf8')); const errors = []; let created = 0; for (const [index, row] of rows.entries()) { const role = row.role || 'CONTENT_PROVIDER'; if (!row.name || !z.string().email().safeParse(row.email).success || (req.user.role === 'ADMIN' && role !== 'CONTENT_PROVIDER')) { errors.push(`Row ${index + 2}: invalid name, email, or role.`); continue; } if (db.prepare('SELECT id FROM users WHERE email=?').get(row.email.toLowerCase())) { errors.push(`Row ${index + 2}: duplicate email skipped.`); continue; } const temporaryPassword = crypto.randomBytes(9).toString('base64url'); db.prepare('INSERT INTO users (id,name,email,password_hash,role,must_set_password) VALUES (?,?,?,?,?,1)').run(id(), row.name, row.email.toLowerCase(), await bcrypt.hash(temporaryPassword, 12), role); created++; } fs.rmSync(req.file.path, { force: true }); res.status(201).json({ created, skipped: errors.length, errors }); });
app.post('/api/tasks/import', auth, allow('SUPER_ADMIN'), importUpload.single('file'), (req, res) => { if (!req.file) return res.status(400).json({ message: 'Upload an Excel file.' }); const rows = XLSX.utils.sheet_to_json(XLSX.readFile(req.file.path).Sheets[XLSX.readFile(req.file.path).SheetNames[0]], { defval: '' }); const errors = []; let created = 0; for (const [index, row] of rows.entries()) { const title = row.title || row.Title; const description = row.description || row.Description || ''; const email = String(row.assignee_email || row.assigneeEmail || row.assignee || '').toLowerCase(); const assignee = email ? db.prepare('SELECT id FROM users WHERE email=? AND role=\'CONTENT_PROVIDER\'').get(email) : null; if (!title || !description || (email && !assignee)) { errors.push(`Row ${index + 2}: missing title/description or invalid assignee.`); continue; } const taskId = id(); db.prepare('INSERT INTO tasks (id,title,description,priority,due_date,frequency,creator_id,assignee_id) VALUES (?,?,?,?,?,?,?,?)').run(taskId, title, description, row.priority || 'Medium', row.due_date || row.dueDate || null, row.frequency || 'NONE', req.user.sub, assignee?.id || null); created++; } fs.rmSync(req.file.path, { force: true }); res.status(201).json({ created, skipped: errors.length, errors, templateColumns: ['title', 'description', 'assignee_email', 'due_date', 'priority', 'frequency'] }); });

app.get('/api/reports/tasks.pdf', auth, (req, res) => { const rows = demo ? demoTasks : taskSelect(req.user.role === 'CONTENT_PROVIDER' ? 'WHERE t.assignee_id=?' : '', req.user.role === 'CONTENT_PROVIDER' ? [req.user.sub] : []); const lines = [`Generated: ${new Date().toLocaleString('en-NG', { timeZone: 'Africa/Lagos' })}`, '', ...rows.map((task) => `${task.status.replaceAll('_', ' ')} | ${task.title} | Due: ${task.dueDate || '—'}`)]; res.type('application/pdf').set('Content-Disposition', 'attachment; filename="task-report.pdf"').send(pdfReport('Todo RBAC task report', lines)); });

app.get('/api/profile', auth, (req, res) => { if (demo) return res.json({ user: demoUser }); const u = db.prepare('SELECT id,name,email,role,is_active FROM users WHERE id=?').get(req.user.sub); res.json({ user: { ...u, isActive: Boolean(u.is_active) } }); });
app.patch('/api/profile', auth, (req, res) => { const parsed = z.object({ name: z.string().min(2).max(100) }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ message: 'Name must be at least 2 characters.' }); if (demo) return res.json({ user: { ...demoUser, name: parsed.data.name } }); db.prepare("UPDATE users SET name=?,updated_at=datetime('now') WHERE id=?").run(parsed.data.name, req.user.sub); audit(req.user.sub, 'PROFILE_UPDATED', req.user.sub); res.json({ user: db.prepare('SELECT id,name,email,role FROM users WHERE id=?').get(req.user.sub) }); });
app.patch('/api/profile/password', auth, async (req, res) => { const parsed = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8) }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ message: 'Use a password of at least 8 characters.' }); if (demo) return res.json({ message: 'Password updated in demo mode.' }); const u = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.sub); if (!u || !(await bcrypt.compare(parsed.data.currentPassword, u.password_hash))) return res.status(400).json({ message: 'Current password is incorrect.' }); db.prepare("UPDATE users SET password_hash=?,must_set_password=0,updated_at=datetime('now') WHERE id=?").run(await bcrypt.hash(parsed.data.newPassword, 12), req.user.sub); audit(req.user.sub, 'PASSWORD_CHANGED', req.user.sub); res.json({ message: 'Password updated.' }); });

app.get('/api/notifications', auth, (req, res) => { if (demo) return res.json({ notifications: [{ id: 'n1', title: 'Approval needed', body: 'Review weekly content calendar', readAt: null, createdAt: new Date().toISOString() }, { id: 'n2', title: 'Task completed', body: 'Product FAQ was approved', readAt: new Date().toISOString(), createdAt: new Date().toISOString() }] }); res.json({ notifications: db.prepare('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 20').all(req.user.sub).map((n) => ({ ...n, readAt: n.read_at, createdAt: n.created_at })) }); });

const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (_req, file, cb) => cb(null, /^(image\/(jpeg|png|webp)|application\/pdf|video\/mp4|video\/webm)$/.test(file.mimetype)) });
app.post('/api/tasks/:id/proof', auth, upload.single('proof'), (req, res) => { if (!req.file) return res.status(400).json({ message: 'Upload an image, PDF, MP4, or WebM file up to 10 MB.' }); if (demo) return res.status(201).json({ proof: { path: req.file.path, originalName: req.file.originalname } }); const proofId = id(); db.prepare('INSERT INTO proof_files (id,task_id,original_name,path,mime_type,size,uploaded_by_id) VALUES (?,?,?,?,?,?,?)').run(proofId, req.params.id, req.file.originalname, path.relative(root, req.file.path), req.file.mimetype, req.file.size, req.user.sub); audit(req.user.sub, 'PROOF_UPLOADED', req.params.id, { proofId }); res.status(201).json({ proof: { id: proofId, path: path.relative(root, req.file.path), originalName: req.file.originalname } }); });

app.use((err, _req, res, _next) => { if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'Files must be 10 MB or smaller.' }); console.error(err); res.status(500).json({ message: 'Something went wrong.' }); });
app.listen(port, () => console.log(`Todo RBAC API listening on http://localhost:${port}`));

export { app };
