const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const ExcelJS = require('exceljs');
const Papa = require('papaparse');
const { connectToDatabase, initializeDatabase, getDatabase, ObjectId } = require('./mongodb');

require('dotenv').config({ path: path.join(__dirname, '.env') });

// Production-only logging guard
const isDev = process.env.NODE_ENV !== 'production';
const logger = {
  log: (...args) => isDev && console.log(...args),
  warn: (...args) => isDev && console.warn(...args),
  error: (...args) => isDev && console.error(...args),
  debug: (...args) => isDev && console.debug(...args),
};

const app = express();
const PORT = process.env.PORT || 3002;
const CLIENT_ORIGIN = 'http://localhost:5174';
const DEFAULT_ALLOWED_ORIGINS = [
  CLIENT_ORIGIN,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
];

// Security middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

const corsOptions = {
  origin: function (origin, callback) {
    const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',').map((item) => item.trim()).filter(Boolean) || DEFAULT_ALLOWED_ORIGINS;
    if (!origin) return callback(null, true);
    if (allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX || '1000', 10),
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.method === 'OPTIONS',
  handler: (req, res) => {
    logger.warn('Rate limit exceeded:', req.ip, req.method, req.originalUrl);
    res.status(429).json({
      error: 'Too many requests',
      details: 'Please try again later.'
    });
  }
});
app.use(limiter);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// File upload configuration
const uploadDir = path.isAbsolute(process.env.UPLOAD_DIR || '')
  ? process.env.UPLOAD_DIR
  : path.resolve(__dirname, process.env.UPLOAD_DIR || 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}-${file.originalname}`;
    cb(null, uniqueName);
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: parseInt(process.env.MAX_FILE_SIZE) || 10485760 }
});

// Serve uploaded files
app.use('/uploads', express.static(uploadDir));

const frontendDistPath = path.resolve(process.cwd(), 'dist');
const frontendAssetsPath = path.join(frontendDistPath, 'assets');
const frontendDistExists = fs.existsSync(frontendDistPath);
const frontendAssetsExists = fs.existsSync(frontendAssetsPath);
console.log(`Frontend dist path: ${frontendDistPath}, exists: ${frontendDistExists}`);
console.log(`Frontend assets path: ${frontendAssetsPath}, exists: ${frontendAssetsExists}`);
if (!frontendDistExists) {
  console.error('ERROR: dist folder not found. Make sure build command ran successfully.');
}
if (!frontendAssetsExists) {
  console.error('ERROR: dist/assets folder not found. Make sure build command ran successfully.');
}
app.use('/assets', express.static(frontendAssetsPath, { fallthrough: false }));
app.use(express.static(frontendDistPath, { index: false, fallthrough: true }));

let db;

const EXPORT_COLLECTIONS = [
  { name: 'users', label: 'Users' },
  { name: 'it_engineers', label: 'IT Engineers' },
  { name: 'tickets', label: 'Tickets' },
  { name: 'ticket_comments', label: 'Ticket Comments' },
  { name: 'ticket_attachments', label: 'Ticket Attachments' },
  { name: 'ticket_approvals', label: 'Ticket Approvals' },
  { name: 'admin_audit_logs', label: 'Admin Audit Logs' },
];

function serializeValue(value) {
  if (value instanceof ObjectId) return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(serializeValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, nested]) => [key, serializeValue(nested)]));
  }
  return value;
}

function flattenForExport(record) {
  return Object.fromEntries(
    Object.entries(serializeValue(record)).map(([key, value]) => [
      key,
      value && typeof value === 'object' ? JSON.stringify(value) : value,
    ])
  );
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tryParseObjectId(value) {
  try {
    return new ObjectId(String(value));
  } catch {
    return null;
  }
}

function normalizeRole(role) {
  const normalized = String(role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (normalized === 'superadmin' || normalized === 'super_admin') return 'super_admin';
  if (normalized === 'master') return 'master';
  if (normalized === 'engineer') return 'engineer';
  if (normalized === 'saloni') return 'saloni';
  if (normalized === 'manager') return 'manager';
  if (normalized === 'admin') return 'admin';
  if (normalized === 'user') return 'user';
  return normalized;
}

const DEFAULT_MASTER_EMAIL = String(process.env.DEFAULT_MASTER_EMAIL || 'master@ithelpdesk.com').trim().toLowerCase();

function isProtectedMasterEmail(email) {
  return String(email || '').trim().toLowerCase() === DEFAULT_MASTER_EMAIL;
}

function canAccessAdminPortal(role) {
  const normalized = normalizeRole(role);
  return ['admin', 'super_admin', 'master'].includes(normalized);
}

function canAccessUserPortal(role) {
  const normalized = normalizeRole(role);
  return ['user', 'master'].includes(normalized);
}

function getManageableUserRoles(role) {
  const normalized = normalizeRole(role);
  if (normalized === 'master') return ['user', 'admin', 'super_admin', 'master'];
  if (normalized === 'super_admin') return ['user', 'admin'];
  if (normalized === 'admin') return ['user'];
  return [];
}

function canManageRole(actorRole, targetRole) {
  const allowed = getManageableUserRoles(actorRole);
  return allowed.includes(normalizeRole(targetRole));
}

function canManageEngineers(role) {
  return canAccessAdminPortal(role);
}

function canApproveProcurement(role) {
  const normalized = normalizeRole(role);
  return ['super_admin', 'master'].includes(normalized);
}

function canDeleteTickets(role) {
  return normalizeRole(role) === 'master';
}

function getSessionExpiry() {
  const expiresIn = process.env.JWT_EXPIRES_IN || '30m';
  const match = /^(\d+)([smhd])?$/.exec(expiresIn);
  if (!match) return new Date(Date.now() + 24 * 60 * 60 * 1000);

  const amount = Number(match[1]);
  const unit = match[2] || 's';
  const multipliers = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  return new Date(Date.now() + amount * multipliers[unit]);
}

async function logAdminAction(req, action, targetUserEmail, details = {}) {
  try {
    const adminLogsCollection = db.collection('admin_audit_logs');
    await adminLogsCollection.insertOne({
      admin_email: req.user?.email || 'unknown',
      action,
      target_user_email: targetUserEmail || null,
      details: JSON.stringify(details),
      ip_address: req.ip || null,
      user_agent: req.headers['user-agent'] || null,
      created_at: new Date(),
    });
  } catch (error) {
    logger.warn('Admin audit log failed:', error.message);
  }
}

// Authentication middleware
const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
if (!token) {
return res.status(401).json({ error: 'Access token required' });
  }

  try {
if (!process.env.JWT_SECRET) {
return res.status(500).json({ error: 'Server configuration error' });
    }
    
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
// Enforce session expiry using user_sessions collection
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const sessionsCollection = db.collection('user_sessions');
    
    const session = await sessionsCollection.findOne({
      token_hash: tokenHash,
      expires_at: { $gt: new Date() }
    });

    if (!session) {
return res.status(403).json({ error: 'Invalid token', details: 'jwt expired' });
    }
req.user = decoded;
    next();
  } catch (error) {
return res.status(403).json({ error: 'Invalid token', details: error.message });
  }
};

// Helper function to generate ticket ID
async function generateUniqueTicketId() {
  const ticketsCollection = db.collection('tickets');
  for (let attempt = 0; attempt < 10; attempt++) {
    const year = new Date().getFullYear();
    const random = Math.floor(Math.random() * 1000000).toString().padStart(6, '0');
    const ticketId = `TKT-${year}-${random}`;
    
    const existing = await ticketsCollection.findOne({ id: ticketId });
    if (!existing) {
      return ticketId;
    }
    logger.warn('Generated duplicate ticket ID, retrying:', { ticketId, attempt: attempt + 1 });
  }

  return `TKT-${new Date().getFullYear()}-${Date.now()}`;
}

async function ensureUserForEngineer(engineer) {
  const usersCollection = db.collection('users');
  const engineersCollection = db.collection('it_engineers');
  const placeholderPasswordHash = '$2a$10$7b6gkZ8b1q8GkQ8o1rQG9uGQ9v9yVfR5mJ0m8m6nR9n5uH4cKqC1K';
  const normalizedEmail = String(engineer.email).trim().toLowerCase();
  const previousEmail = engineer.previous_email ? String(engineer.previous_email).trim().toLowerCase() : '';
  const engineerRecordId = engineer._id || engineer.id;
  const engineerUserId = engineer.user_id ? tryParseObjectId(engineer.user_id) : null;

  let existingUser = null;
  if (engineerUserId) {
    existingUser = await usersCollection.findOne({ _id: engineerUserId, role: 'engineer' });
  }
  if (!existingUser) {
    if (previousEmail) {
      existingUser = await usersCollection.findOne({
        email: previousEmail,
        role: 'engineer'
      });
    }
  }
  if (!existingUser) {
    existingUser = await usersCollection.findOne({
      email: normalizedEmail,
      role: 'engineer'
    });
  }

  if (existingUser) {
    await usersCollection.updateOne(
      { _id: existingUser._id },
      {
        $set: {
          email: normalizedEmail,
          name: engineer.name || existingUser.name,
          display_name: engineer.display_name || engineer.name || existingUser.display_name || existingUser.name,
          role: 'engineer',
          is_active: true,
          updated_at: new Date()
        }
      }
    );

    if (engineerRecordId) {
      await engineersCollection.updateOne(
        { _id: engineerRecordId },
        { $set: { user_id: existingUser._id, updated_at: new Date() } }
      );
    }

    return existingUser._id;
  }

  const newUser = {
    email: normalizedEmail,
    password_hash: placeholderPasswordHash,
    role: 'engineer',
    name: engineer.name,
    display_name: engineer.display_name || engineer.name,
    is_active: true,
    created_at: new Date(),
    updated_at: new Date(),
  };

  const result = await usersCollection.insertOne(newUser);
  if (engineerRecordId) {
    await engineersCollection.updateOne(
      { _id: engineerRecordId },
      { $set: { user_id: result.insertedId, updated_at: new Date() } }
    );
  }

  return result.insertedId;
}

async function ensureDefaultMasterAccount() {
  const usersCollection = db.collection('users');
  const masterEmail = String(process.env.DEFAULT_MASTER_EMAIL || 'master@ithelpdesk.com').trim().toLowerCase();
  const masterPassword = String(process.env.DEFAULT_MASTER_PASSWORD || 'password').trim();
  const masterName = String(process.env.DEFAULT_MASTER_NAME || 'Master User').trim();
  const masterRole = 'master';

  let existingMaster = await usersCollection.findOne({ email: masterEmail, role: masterRole });
  if (existingMaster) {
    const normalizedExistingRole = normalizeRole(existingMaster.role);
    if (normalizedExistingRole !== masterRole || existingMaster.is_active === false) {
      await usersCollection.updateOne(
      { _id: existingMaster._id },
        {
          $set: {
            role: masterRole,
            name: masterName || existingMaster.name || 'Master User',
            is_active: true,
            updated_at: new Date(),
          }
        }
      );
    }
    return { email: masterEmail, password: masterPassword, created: false };
  }

  const saltRounds = 10;
  const passwordHash = await bcrypt.hash(masterPassword, saltRounds);
  const lastUser = await usersCollection.findOne({}, { sort: { id: -1 } });
  const nextId = (lastUser?.id || 0) + 1;

  await usersCollection.insertOne({
    id: nextId,
    email: masterEmail,
    password_hash: passwordHash,
    role: masterRole,
    name: masterName,
    display_name: masterName,
    contact_number: null,
    password_last_2_digits: masterPassword.slice(-2),
    is_active: true,
    created_at: new Date(),
    updated_at: new Date()
  });

  return { email: masterEmail, password: masterPassword, created: true };
}

async function resolveTicketAssignee(input) {
  const rawEmail = input.assigneeEmail ?? input.assignee_email;
  const rawName = input.assigneeName ?? input.assignee_name ?? input.assignee;

  if (rawEmail === null || rawName === null) {
    return { provided: true, email: null, name: null };
  }

  const email = rawEmail !== undefined ? String(rawEmail).trim() : '';
  const name = rawName !== undefined ? String(rawName).trim() : '';

  if (rawEmail === undefined && rawName === undefined) {
    return { provided: false };
  }

  const usersCollection = db.collection('users');
  const engineersCollection = db.collection('it_engineers');

  const findByEmailOrName = async (collection, queryEmail, queryName, extra = {}) => {
    if (queryEmail) {
      const normalizedEmail = String(queryEmail).trim();
      const exactEmail = await collection.findOne({ ...extra, email: normalizedEmail });
      if (exactEmail) return exactEmail;

      const caseInsensitiveEmail = await collection.findOne({
        ...extra,
        email: { $regex: `^${escapeRegex(normalizedEmail)}$`, $options: 'i' },
      });
      if (caseInsensitiveEmail) return caseInsensitiveEmail;
    }

    if (queryName) {
      const normalizedName = String(queryName).trim();
      const exactName = await collection.findOne({ ...extra, name: normalizedName });
      if (exactName) return exactName;

      const caseInsensitiveName = await collection.findOne({
        ...extra,
        name: { $regex: `^${escapeRegex(normalizedName)}$`, $options: 'i' },
      });
      if (caseInsensitiveName) return caseInsensitiveName;

      const displayNameMatch = await collection.findOne({
        ...extra,
        display_name: { $regex: `^${escapeRegex(normalizedName)}$`, $options: 'i' },
      });
      if (displayNameMatch) return displayNameMatch;
    }

    return null;
  };

  // First, try to find in users collection.
  const matchedUser = await findByEmailOrName(usersCollection, email, name);
  if (matchedUser) {
    return { provided: true, email: matchedUser.email, name: matchedUser.name };
  }

  // If not found in users, try active engineers with the same value.
  const matchedEngineer = await findByEmailOrName(engineersCollection, email, name, { is_active: true });
  if (matchedEngineer) {
    return { provided: true, email: matchedEngineer.email, name: matchedEngineer.name };
  }

  if (email || name) {
    return {
      provided: true,
      email: email || null,
      name: name || null,
      invalid: true
    };
  }

  return { provided: false };
}

function parseAssigneeList(value) {
  if (value === undefined || value === null || value === '') {
    return [];
  }

  if (Array.isArray(value)) {
    return value.flatMap((item) => parseAssigneeList(item));
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return [];
    }

    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.flatMap((item) => parseAssigneeList(item));
      }
      if (parsed && typeof parsed === 'object') {
        return [parsed];
      }
    } catch {
      // Fall back to comma-separated or single values.
    }

    if (trimmed.includes(',')) {
      return trimmed.split(',').map((item) => item.trim()).filter(Boolean);
    }

    return [trimmed];
  }

  if (typeof value === 'object') {
    return [value];
  }

  return [value];
}

async function resolveTicketAssignees(input) {
  const assigneeObjects = parseAssigneeList(input.assignees);
  const assigneeEmails = parseAssigneeList(input.assigneeEmails ?? input.assignee_emails);
  const assigneeNames = parseAssigneeList(input.assigneeNames ?? input.assignee_names);

  const candidates = [];

  if (assigneeObjects.length > 0) {
    for (const item of assigneeObjects) {
      if (typeof item === 'string') {
        candidates.push({ assigneeEmail: item, assigneeName: item });
      } else if (item && typeof item === 'object') {
        candidates.push({
          assigneeEmail: item.email ?? item.assigneeEmail ?? item.assignee_email ?? '',
          assigneeName: item.name ?? item.assigneeName ?? item.assignee_name ?? '',
        });
      }
    }
  } else if (assigneeEmails.length > 0 || assigneeNames.length > 0) {
    const maxLength = Math.max(assigneeEmails.length, assigneeNames.length);
    for (let index = 0; index < maxLength; index += 1) {
      candidates.push({
        assigneeEmail: assigneeEmails[index] ?? '',
        assigneeName: assigneeNames[index] ?? '',
      });
    }
  } else {
    const singleEmail = input.assigneeEmail ?? input.assignee_email ?? input.assignee;
    const singleName = input.assigneeName ?? input.assignee_name ?? input.assignee;
    if (singleEmail !== undefined || singleName !== undefined) {
      candidates.push({
        assigneeEmail: singleEmail ?? '',
        assigneeName: singleName ?? '',
      });
    }
  }

  const resolved = [];
  const seen = new Set();

  for (const candidate of candidates) {
    const cleanedEmail = String(candidate.assigneeEmail || '').trim();
    const cleanedName = String(candidate.assigneeName || '').trim();

    if (!cleanedEmail && !cleanedName) {
      continue;
    }

    const resolvedAssignee = await resolveTicketAssignee({
      assigneeEmail: cleanedEmail || undefined,
      assigneeName: cleanedName || undefined,
    });

    const finalEmail = String(resolvedAssignee.email || cleanedEmail || '').trim().toLowerCase() || null;
    const finalName = String(resolvedAssignee.name || cleanedName || '').trim() || null;
    const dedupeKey = finalEmail || finalName;

    if (!dedupeKey || seen.has(dedupeKey)) {
      continue;
    }

    seen.add(dedupeKey);
    resolved.push({
      email: finalEmail,
      name: finalName,
    });
  }

  return {
    provided: candidates.length > 0,
    assignees: resolved,
    primaryEmail: resolved[0]?.email || null,
    primaryName: resolved[0]?.name || null,
  };
}

async function deleteTicketRelatedData(ticketId) {
  const attachmentsCollection = db.collection('ticket_attachments');
  const commentsCollection = db.collection('ticket_comments');
  const approvalsCollection = db.collection('ticket_approvals');

  const attachments = await attachmentsCollection.find({ ticket_id: ticketId }).toArray();
  for (const attachment of attachments) {
    const filePath = attachment.file_path;
    if (!filePath) continue;

    const resolvedPath = path.isAbsolute(filePath) ? filePath : path.join(__dirname, filePath);
    try {
      await fs.promises.unlink(resolvedPath);
    } catch (unlinkError) {
      if (unlinkError.code !== 'ENOENT') {
        logger.warn('Failed to remove ticket attachment file:', resolvedPath, unlinkError.message);
      }
    }
  }

  await Promise.all([
    attachmentsCollection.deleteMany({ ticket_id: ticketId }),
    commentsCollection.deleteMany({ ticket_id: ticketId }),
    approvalsCollection.deleteMany({ ticket_id: ticketId }),
  ]);
}

async function deleteEngineerFromDatabase(engineer) {
  const engineersCollection = db.collection('it_engineers');
  const usersCollection = db.collection('users');

  const result = await engineersCollection.deleteOne({ _id: engineer._id });
  if (result.deletedCount === 0) {
    return { deleted: false };
  }

  const linkedUserId = engineer.user_id ? tryParseObjectId(engineer.user_id) || engineer.user_id : null;
  const linkedUser = linkedUserId
    ? await usersCollection.findOne({ _id: linkedUserId, role: 'engineer' })
    : await usersCollection.findOne({ email: engineer.email, role: 'engineer' });

  if (linkedUser) {
    try {
      await usersCollection.deleteOne({ _id: linkedUser._id });
    } catch (syncError) {
      logger.warn('Linked user delete failed after engineer delete:', syncError.message);
    }
  }

  return { deleted: true };
}

// ==================== Authentication Routes ====================

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password, portal } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Missing email or password' });
    }

    const usersCollection = db.collection('users');
    const normalizedEmail = String(email).trim().toLowerCase();
    const normalizedPortal = String(portal || '').trim().toLowerCase();
    const portalRoleSet = normalizedPortal === 'user'
      ? new Set(['user', 'master'])
      : normalizedPortal === 'admin'
        ? new Set(['admin', 'super_admin', 'master'])
        : null;

    const candidates = await usersCollection.find({
      email: normalizedEmail,
      is_active: true,
      ...(portalRoleSet ? { role: { $in: Array.from(portalRoleSet) } } : {})
    }).toArray();

    if (candidates.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    let user = null;
    for (const candidate of candidates) {
      const isPasswordValid = await bcrypt.compare(password, candidate.password_hash);
      if (isPasswordValid) {
        user = candidate;
        break;
      }
    }

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
const normalizedRole = normalizeRole(user.role);

    const token = jwt.sign(
      { email: user.email, role: normalizedRole, name: user.name },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '30m' }
    );
// Store session in database
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = getSessionExpiry();

    const sessionsCollection = db.collection('user_sessions');
    await sessionsCollection.insertOne({
      token_hash: tokenHash,
      user_email: user.email,
      expires_at: expiresAt,
      ip_address: req.ip,
      user_agent: req.get('User-Agent') || '',
      created_at: new Date()
    });

    // Update last login
    await usersCollection.updateOne(
      { _id: user._id },
      { $set: { last_login: new Date() } }
    );

    res.json({
      token,
      user: {
        email: user.email,
        role: normalizedRole,
        name: user.name,
        displayName: user.display_name,
        designation: String(user.display_name || '').split('|')[0] || null,
        contact_number: user.contact_number || String(user.display_name || '').split('|')[1] || null,
        department: user.department || null
      }
    });
  } catch (error) {
    logger.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/auth/logout', authenticateToken, async (req, res) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const sessionsCollection = db.collection('user_sessions');
    await sessionsCollection.deleteOne({ token_hash: tokenHash });

    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    logger.error('Logout error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/auth/me', authenticateToken, async (req, res) => {
  try {
    const email = req.user.email;
    const role = normalizeRole(req.user.role);

    const usersCollection = db.collection('users');
    const user = await usersCollection.findOne({ email, role, is_active: true });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
const [designationFromDisplay, phoneFromDisplay] = String(user.display_name || '').split('|');

    const responsePayload = {
      user: {
        email: user.email,
        role,
        name: user.name,
        designation: designationFromDisplay || null,
        contact_number: user.contact_number ?? phoneFromDisplay ?? null,
        department: user.department ?? null,
        employee_id: user.employee_id ?? null,
      }
    };
res.json(responsePayload);
  } catch (error) {
    logger.error('Get /api/auth/me error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ==================== Admin Routes ====================

app.get('/api/admin/users', authenticateToken, async (req, res) => {
  try {
    if (!canAccessAdminPortal(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const usersCollection = db.collection('users');
    const allowedRoles = getManageableUserRoles(req.user.role);
    const requesterEmail = String(req.user.email || '').trim().toLowerCase();
    const userQuery = { role: { $in: allowedRoles } };
    if (normalizeRole(req.user.role) === 'master' && requesterEmail !== DEFAULT_MASTER_EMAIL) {
      userQuery.email = { $ne: DEFAULT_MASTER_EMAIL };
    }
    const limit = Math.min(Math.max(parseInt(req.query.limit || '50', 10), 1), 500);
    const skip = Math.max(parseInt(req.query.skip || '0', 10), 0);
    const filteredUsers = await usersCollection.find(userQuery)
      .project({
        _id: 0,
        id: 1,
        name: 1,
        email: 1,
        role: 1,
        designation: 1,
        contact_number: 1,
        department: 1,
        is_active: 1,
        password_last_2_digits: 1,
        display_name: 1,
      })
      .skip(skip)
      .limit(limit)
      .toArray();

    res.set('X-Total-Count', String(await usersCollection.countDocuments(userQuery)));
    res.set('X-Page-Limit', String(limit));
    res.set('X-Page-Skip', String(skip));
    res.json(filteredUsers);
  } catch (error) {
    logger.error('Get admin users error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/admin/users/:id/password-info', authenticateToken, async (req, res) => {
  try {
    if (!canAccessAdminPortal(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { id } = req.params;
    const usersCollection = db.collection('users');
    const user = await usersCollection.findOne({ id: parseInt(id) });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const passwordDisplay = user.password_last_2_digits ? `**${user.password_last_2_digits}` : null;

    if (isProtectedMasterEmail(user.email) && normalizeRole(req.user.role) === 'master' && String(req.user.email || '').trim().toLowerCase() !== DEFAULT_MASTER_EMAIL) {
      return res.status(403).json({ error: 'Forbidden', details: 'Only the exact master account can view this profile data.' });
    }

    res.json({
      userId: user.id,
      email: user.email,
      name: user.name,
      passwordDisplay,
      message: passwordDisplay ? 'Password retrieved' : 'No password info'
    });
  } catch (error) {
    logger.error('Get password info error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/admin/create-user', authenticateToken, async (req, res) => {
  try {
    if (!canAccessAdminPortal(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { name, designation, email, phone, password, role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Missing required fields: name, email, password' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const normalizedRole = normalizeRole(role || 'user');
    const allowedRoles = getManageableUserRoles(req.user.role);

    if (!allowedRoles.includes(normalizedRole)) {
      return res.status(400).json({ error: 'Invalid role' });
    }

    const usersCollection = db.collection('users');
    const existingUser = await usersCollection.findOne({ email: normalizedEmail, role: normalizedRole });

    if (existingUser) {
      return res.status(409).json({ error: 'User with this email and role already exists' });
    }

    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);
    const last2 = String(password).slice(-2);

    const displayName = `${designation || ''}|${phone || ''}`;
    
    // Get the next ID
    const lastUser = await usersCollection.findOne({}, { sort: { id: -1 } });
    const nextId = (lastUser?.id || 0) + 1;

    const newUser = {
      id: nextId,
      email: normalizedEmail,
      password_hash: passwordHash,
      role: normalizedRole,
      name,
      display_name: displayName,
      contact_number: phone || null,
      password_last_2_digits: last2,
      is_active: true,
      created_at: new Date(),
      updated_at: new Date()
    };

    const result = await usersCollection.insertOne(newUser);
    await logAdminAction(req, 'CREATE_USER', normalizedEmail, { targetUserId: nextId, role: normalizedRole });

    res.status(201).json({
      user: {
        id: nextId,
        email: normalizedEmail,
        password_last_2_digits: last2,
        role: normalizedRole,
        name,
        designation,
        contact_number: phone
      }
    });
  } catch (error) {
    logger.error('Create user error:', error);
    if (error && error.code === 11000) {
      return res.status(409).json({
        error: 'User with this email and role already exists',
        details: 'Use a different role or delete the existing record first.'
      });
    }
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/admin/delete-user', authenticateToken, async (req, res) => {
  try {
    if (!canAccessAdminPortal(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { name, email } = req.body;

    if (!name || !email) {
      return res.status(400).json({ error: 'Missing required fields: name, email' });
    }

    const normalizedName = String(name).trim();
    const normalizedEmail = String(email).trim().toLowerCase();

    const usersCollection = db.collection('users');
    const targetRole = normalizeRole(req.body.role || req.body.userRole || '');
    const query = {
      email: normalizedEmail,
      name: normalizedName,
      is_active: true
    };
    if (targetRole) query.role = targetRole;

    const matches = await usersCollection.find(query).toArray();

    if (matches.length > 1 && !targetRole) {
      return res.status(409).json({ error: 'Multiple users found', details: 'Please specify the role to delete this user.' });
    }

    const user = matches[0];

    if (!user) {
      return res.status(404).json({ error: 'User not found (name + email did not match)' });
    }

    if (!canManageRole(req.user.role, user.role)) {
      return res.status(403).json({ error: 'Forbidden', details: `You cannot delete ${normalizeRole(user.role)} users.` });
    }

    if (isProtectedMasterEmail(user.email) && String(req.user.email || '').trim().toLowerCase() !== DEFAULT_MASTER_EMAIL) {
      return res.status(403).json({ error: 'Forbidden', details: 'Only master@ithelpdesk.com can delete this account.' });
    }

    await usersCollection.deleteOne({ _id: user._id });
    await logAdminAction(req, 'DELETE_USER', normalizedEmail, { targetUserId: user.id });

    res.json({ message: 'User deleted successfully', deleted: { id: user.id, email: user.email, name: user.name } });
  } catch (error) {
    logger.error('Delete user error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.put('/api/admin/update-user', authenticateToken, async (req, res) => {
  try {
    if (!canAccessAdminPortal(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { userId, name, email, designation, phone, role } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'Missing userId' });
    }

    const usersCollection = db.collection('users');
    const user = await usersCollection.findOne({ id: parseInt(userId) });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const normalizedEmail = email ? String(email).trim().toLowerCase() : user.email;
    const targetRole = normalizeRole(role || user.role);
    const allowedRoles = getManageableUserRoles(req.user.role);

    if (!allowedRoles.includes(targetRole)) {
      return res.status(403).json({ error: 'Forbidden', details: `You cannot manage ${targetRole} users.` });
    }

    if (isProtectedMasterEmail(user.email) && String(req.user.email || '').trim().toLowerCase() !== DEFAULT_MASTER_EMAIL) {
      return res.status(403).json({ error: 'Forbidden', details: 'Only master@ithelpdesk.com can update this account.' });
    }

    if (email && email !== user.email) {
      const existingUser = await usersCollection.findOne({ email: normalizedEmail, role: targetRole });
      if (existingUser) {
        return res.status(409).json({ error: 'User with this email and role already exists' });
      }
    }

    const displayName = `${designation || ''}|${phone || ''}`;

    const updateData = {};
    if (name) updateData.name = name;
    if (normalizedEmail) updateData.email = normalizedEmail;
    if (designation !== undefined) updateData.display_name = displayName;
    if (phone !== undefined) updateData.contact_number = phone || null;
    if (role) updateData.role = targetRole;
    updateData.updated_at = new Date();

    await usersCollection.updateOne(
      { _id: user._id },
      { $set: updateData }
    );

    const updatedUser = await usersCollection.findOne({ _id: user._id });
    await logAdminAction(req, 'UPDATE_USER', updatedUser.email, { targetUserId: userId });

    res.json({
      message: 'User updated successfully',
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        name: updatedUser.name,
        role: updatedUser.role,
        contact_number: updatedUser.contact_number
      }
    });
  } catch (error) {
    logger.error('Update user error:', error);
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

app.post('/api/admin/change-password', authenticateToken, async (req, res) => {
  try {
    if (!canAccessAdminPortal(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { userId, newPassword } = req.body;

    if (!userId || !newPassword) {
      return res.status(400).json({ error: 'Missing required fields: userId, newPassword' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long' });
    }

    const usersCollection = db.collection('users');
    const user = await usersCollection.findOne({ id: parseInt(userId) });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (!canManageRole(req.user.role, user.role)) {
      return res.status(403).json({ error: 'Forbidden', details: `You cannot change password for ${normalizeRole(user.role)} users.` });
    }

    if (isProtectedMasterEmail(user.email) && String(req.user.email || '').trim().toLowerCase() !== DEFAULT_MASTER_EMAIL) {
      return res.status(403).json({ error: 'Forbidden', details: 'Only master@ithelpdesk.com can change this password.' });
    }

    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(newPassword, saltRounds);
    const last2 = String(newPassword).slice(-2);

    await usersCollection.updateOne(
      { _id: user._id },
      {
        $set: {
          password_hash: passwordHash,
          password_last_2_digits: last2,
          updated_at: new Date()
        }
      }
    );

    await logAdminAction(req, 'CHANGE_USER_PASSWORD', user.email, { targetUserId: user.id });

    res.json({
      message: 'Password changed successfully',
      password_last_2_digits: last2
    });
  } catch (error) {
    logger.error('Change password error:', error);
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// ==================== Tickets Routes ====================

app.get('/api/tickets', authenticateToken, async (req, res) => {
  try {
    const { status, priority, assignee, search, user_email, created_by } = req.query;

    const ticketsCollection = db.collection('tickets');
    const query = {};
    const limit = Math.min(Math.max(parseInt(req.query.limit || '500', 10), 1), 1000);
    const skip = Math.max(parseInt(req.query.skip || '0', 10), 0);

    // Handle comma-separated status values (e.g., "open,in-progress,pending")
    if (status) {
      const statuses = String(status).split(',').map(s => s.trim()).filter(Boolean);
      if (statuses.length > 1) {
        query.status = { $in: statuses };
      } else if (statuses.length === 1) {
        query.status = statuses[0];
      }
    }
    if (priority) query.priority = priority;
    if (assignee) {
      const normalizedAssignee = String(assignee).trim();
      query.$and = query.$and || [];
      query.$and.push({
        $or: [
          { assignee_email: normalizedAssignee },
          { assignee_name: normalizedAssignee },
          { 'assignees.email': normalizedAssignee },
          { 'assignees.name': normalizedAssignee }
        ]
      });
    }
    if (user_email) query.user_email = String(user_email).trim().toLowerCase();
    if (created_by) query.created_by = String(created_by).trim().toLowerCase();
    if (search) {
      const safeSearch = escapeRegex(String(search).trim());
      const searchConditions = [
        { title: { $regex: safeSearch, $options: 'i' } },
        { description: { $regex: safeSearch, $options: 'i' } },
        { id: { $regex: safeSearch, $options: 'i' } },
        { user_email: { $regex: safeSearch, $options: 'i' } },
        { created_by: { $regex: safeSearch, $options: 'i' } },
        { assignee_email: { $regex: safeSearch, $options: 'i' } },
        { assignee_name: { $regex: safeSearch, $options: 'i' } }
      ];
      if (query.$and) {
        query.$and.push({ $or: searchConditions });
      } else {
        query.$or = searchConditions;
      }
    }

    const tickets = await ticketsCollection.find(query)
      .sort({ created_at: -1 })
      .skip(skip)
      .limit(limit)
      .project({
        _id: 0,
        id: 1,
        title: 1,
        description: 1,
        status: 1,
        priority: 1,
        assignee_name: 1,
        assignee_email: 1,
        assignees: 1,
        created_at: 1,
        updated_at: 1,
        category: 1,
        created_by: 1,
        user_name: 1,
        user_email: 1,
        phone: 1,
        department: 1,
        designation: 1,
        due_date: 1,
        procurement_request: 1,
        procurement_item: 1,
        procurement_status: 1,
        procurement_approvals: 1,
        resolution: 1,
      })
      .toArray();

    res.set('X-Total-Count', String(await ticketsCollection.countDocuments(query)));
    res.set('X-Page-Limit', String(limit));
    res.set('X-Page-Skip', String(skip));
    res.json(tickets);
  } catch (error) {
    logger.error('Get tickets error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/tickets', authenticateToken, upload.array('attachments', 5), async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      requesterName,
      requesterEmail,
      requesterPhone,
      requesterDepartment,
      requesterDesignation,
      preferredEngineer: preferredEngineerValue,
      preferred_engineer,
      assigneeEmail: assigneeEmailInput,
      assignee_email,
      assigneeName: assigneeNameInput,
      assignee_name,
      procurementRequest: procurementValue,
      procurement_request,
      procurementItem: procurementItemValue,
      procurement_item,
      user_email,
      user_name,
      phone,
      department,
      designation,
    } = req.body;

    if (!title || !description) {
      return res.status(400).json({ error: 'Missing required fields: title, description' });
    }

    const userEmail = String(requesterEmail || user_email || req.user.email).trim().toLowerCase();
    const requesterNameValue = requesterName || user_name || req.user.name || null;
    const departmentValue = requesterDepartment || department || null;
    const preferredEngineer = preferredEngineerValue || preferred_engineer || '';
    const procurementRequest = procurementValue || procurement_request || 'No';
    const procurementItem = procurementItemValue || procurement_item || null;
    const resolvedAssignees = await resolveTicketAssignees({
      assignees: req.body.assignees,
      assigneeEmails: req.body.assigneeEmails ?? req.body.assignee_emails,
      assigneeNames: req.body.assigneeNames ?? req.body.assignee_names,
      assigneeEmail: assigneeEmailInput,
      assignee_email,
      assigneeName: assigneeNameInput,
      assignee_name,
      assignee: preferredEngineer || assigneeEmailInput || assigneeNameInput,
    });

    const ticketId = await generateUniqueTicketId();

    // Resolve assignee
    let assigneeEmail = resolvedAssignees.primaryEmail;
    let assigneeName = resolvedAssignees.primaryName;

    if ((!assigneeEmail && !assigneeName) && preferredEngineer) {
      const preferredAssignee = await resolveTicketAssignee({
        assigneeEmail: preferredEngineer,
        assigneeName: preferredEngineer
      });

      if (preferredAssignee.provided && !preferredAssignee.invalid) {
        assigneeEmail = preferredAssignee.email;
        assigneeName = preferredAssignee.name;
      } else {
        logger.warn('Preferred engineer could not be resolved, creating ticket without assignee:', preferredEngineer);
      }
    }

    const assigneeEmails = resolvedAssignees.assignees.map((item) => item.email).filter(Boolean);
    const assigneeNames = resolvedAssignees.assignees.map((item) => item.name).filter(Boolean);

    const ticketsCollection = db.collection('tickets');
    const newTicket = {
      id: ticketId,
      title,
      description,
      status: 'open',
      priority: 'medium',
      category: category || null,
      user_email: userEmail,
      user_name: requesterNameValue,
      assignee_email: assigneeEmail,
      assignee_name: assigneeName,
      assignee_emails: assigneeEmails,
      assignee_names: assigneeNames,
      assignees: resolvedAssignees.assignees,
      preferred_engineer: preferredEngineer || null,
      phone: requesterPhone || phone || null,
      department: departmentValue,
      designation: requesterDesignation || designation || null,
      procurement_request: procurementRequest,
      procurement_item: procurementItem,
      created_at: new Date(),
      updated_at: new Date(),
      created_by: userEmail
    };

    const result = await ticketsCollection.insertOne(newTicket);

    // Handle attachments
    if (req.files && req.files.length > 0) {
      const attachmentsCollection = db.collection('ticket_attachments');
      const attachments = req.files.map(file => ({
        ticket_id: ticketId,
        file_name: file.filename,
        original_name: file.originalname,
        file_size: file.size,
        file_type: file.mimetype,
        file_path: file.path,
        uploaded_by: userEmail,
        uploaded_at: new Date()
      }));

      await attachmentsCollection.insertMany(attachments);
    }

    res.status(201).json({ id: ticketId, message: 'Ticket created successfully' });
  } catch (error) {
    logger.error('Create ticket error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/tickets/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    const ticketsCollection = db.collection('tickets');
    const ticket = await ticketsCollection.findOne({ id });

    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    // Get attachments
    const attachmentsCollection = db.collection('ticket_attachments');
    const attachments = await attachmentsCollection.find({ ticket_id: id }).toArray();

    res.json({ ...ticket, attachments });
  } catch (error) {
    logger.error('Get ticket error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.put('/api/tickets/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      status,
      priority,
      assigneeEmail,
      assigneeName,
      assignee_email,
      assignee_name,
      assigneeEmails,
      assigneeNames,
      assignees,
      title,
      description,
      category,
      procurementStatus,
      procurement_status,
      procurementRequest,
      procurement_request,
      procurementItem,
      procurement_item,
      resolution,
    } = req.body;

    const ticketsCollection = db.collection('tickets');
    const ticket = await ticketsCollection.findOne({ id });

    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const updateData = {};
    if (status) updateData.status = status;
    if (priority) updateData.priority = priority;
    if (title) updateData.title = title;
    if (description) updateData.description = description;
    if (category !== undefined) updateData.category = category || null;
    if (assigneeEmail !== undefined || assignee_email !== undefined || assigneeEmails !== undefined || assigneeNames !== undefined || assignees !== undefined) {
      const resolvedAssignees = await resolveTicketAssignees({
        assignees,
        assigneeEmails,
        assigneeNames,
        assigneeEmail: assigneeEmail ?? assignee_email ?? ticket.assignee_email,
        assigneeName: assigneeName ?? assignee_name ?? ticket.assignee_name,
      });
      updateData.assignee_email = resolvedAssignees.primaryEmail;
      updateData.assignee_name = resolvedAssignees.primaryName;
      updateData.assignee_emails = resolvedAssignees.assignees.map((item) => item.email).filter(Boolean);
      updateData.assignee_names = resolvedAssignees.assignees.map((item) => item.name).filter(Boolean);
      updateData.assignees = resolvedAssignees.assignees;
    }
    if (procurementStatus !== undefined || procurement_status !== undefined) updateData.procurement_status = procurementStatus ?? procurement_status ?? null;
    if (procurementRequest !== undefined || procurement_request !== undefined) updateData.procurement_request = procurementRequest ?? procurement_request ?? 'No';
    if (procurementItem !== undefined || procurement_item !== undefined) updateData.procurement_item = procurementItem ?? procurement_item ?? null;
    if (resolution !== undefined) updateData.resolution = resolution || null;
    updateData.updated_at = new Date();

    if (status === 'resolved' || status === 'closed') {
      updateData.resolved_at = new Date();
    }

    await ticketsCollection.updateOne(
      { _id: ticket._id },
      { $set: updateData }
    );

    res.json({ message: 'Ticket updated successfully' });
  } catch (error) {
    logger.error('Update ticket error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.delete('/api/tickets/:id', authenticateToken, async (req, res) => {
  try {
    if (!canDeleteTickets(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden', details: 'Only master can delete tickets.' });
    }

    const { id } = req.params;
    const ticketsCollection = db.collection('tickets');
    const ticket = await ticketsCollection.findOne({ id });

    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    await deleteTicketRelatedData(id);
    await ticketsCollection.deleteOne({ _id: ticket._id });
    await logAdminAction(req, 'DELETE_TICKET', ticket.user_email || ticket.created_by || ticket.id, {
      ticketId: ticket.id,
      status: ticket.status,
    });

    res.json({ message: 'Ticket deleted successfully', deleted: { id: ticket.id, status: ticket.status } });
  } catch (error) {
    logger.error('Delete ticket error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/tickets/bulk-delete', authenticateToken, async (req, res) => {
  try {
    if (!canDeleteTickets(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden', details: 'Only master can bulk delete tickets.' });
    }

    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'Missing required fields: ids' });
    }

    const uniqueIds = [...new Set(ids.map((value) => String(value).trim()).filter(Boolean))];
    if (uniqueIds.length === 0) {
      return res.status(400).json({ error: 'Missing required fields: ids' });
    }

    const ticketsCollection = db.collection('tickets');
    const tickets = await ticketsCollection.find({ id: { $in: uniqueIds } }).toArray();

    const missingIds = uniqueIds.filter((ticketId) => !tickets.some((ticket) => ticket.id === ticketId));
    if (missingIds.length > 0) {
      return res.status(404).json({ error: 'Ticket not found', details: `Missing ticket ids: ${missingIds.join(', ')}` });
    }

    const nonResolved = tickets.filter((ticket) => ticket.status !== 'resolved');
    if (nonResolved.length > 0) {
      return res.status(400).json({
        error: 'Bulk delete allowed only for resolved tickets',
        details: `These tickets are not resolved: ${nonResolved.map((ticket) => ticket.id).join(', ')}`
      });
    }

    for (const ticket of tickets) {
      await deleteTicketRelatedData(ticket.id);
      await ticketsCollection.deleteOne({ _id: ticket._id });
    }

    await logAdminAction(req, 'BULK_DELETE_TICKETS', null, {
      ticketIds: uniqueIds,
      count: uniqueIds.length,
    });

    res.json({
      message: 'Tickets deleted successfully',
      deletedCount: uniqueIds.length,
      deletedIds: uniqueIds
    });
  } catch (error) {
    logger.error('Bulk delete tickets error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ==================== Ticket Comments Routes ====================

app.get('/api/tickets/:id/comments', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const limit = Math.min(Math.max(parseInt(req.query.limit || '100', 10), 1), 500);

    const commentsCollection = db.collection('ticket_comments');
    const comments = await commentsCollection.find({ ticket_id: id })
      .sort({ created_at: -1 })
      .limit(limit)
      .project({
        _id: 0,
        id: 1,
        ticket_id: 1,
        comment: 1,
        author_name: 1,
        author_email: 1,
        is_internal: 1,
        created_at: 1,
      })
      .toArray();

    res.set('X-Total-Count', String(await commentsCollection.countDocuments({ ticket_id: id })));
    res.set('X-Page-Limit', String(limit));
    res.set('X-Page-Skip', '0');
    res.json(comments);
  } catch (error) {
    console.error('Get comments error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/tickets/:id/comments', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { comment, is_internal, isInternal } = req.body;

    if (!comment) {
      return res.status(400).json({ error: 'Comment is required' });
    }

    const ticketsCollection = db.collection('tickets');
    const ticket = await ticketsCollection.findOne({ id });

    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const commentsCollection = db.collection('ticket_comments');
    const newComment = {
      ticket_id: id,
      author_email: req.user.email,
      author_name: req.user.name,
      comment,
      is_internal: is_internal ?? isInternal ?? false,
      created_at: new Date()
    };

    await commentsCollection.insertOne(newComment);

    res.status(201).json({ message: 'Comment added successfully' });
  } catch (error) {
    console.error('Add comment error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ==================== Ticket Approvals Routes ====================

app.get('/api/tickets/:id/approvals', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    const approvalsCollection = db.collection('ticket_approvals');
    const approvals = await approvalsCollection.find({ ticket_id: id }).toArray();

    const approvalsObj = {
      saloni: null,
      manager: null,
      saloniStatus: 'Pending',
      managerStatus: 'Pending',
      saloniComment: null,
      managerComment: null,
    };

    approvals.forEach(approval => {
      if (approval.approver_type === 'saloni') {
        approvalsObj.saloni = approval.approved;
        approvalsObj.saloniStatus = approval.approval_status;
        approvalsObj.saloniComment = approval.comment;
      } else if (approval.approver_type === 'manager') {
        approvalsObj.manager = approval.approved;
        approvalsObj.managerStatus = approval.approval_status;
        approvalsObj.managerComment = approval.comment;
      }
    });

    res.json({ approvals: approvalsObj, ...approvalsObj });
  } catch (error) {
    console.error('Get approvals error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/tickets/:id/approvals', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { approverType, approved, comment } = req.body;

    if (!approverType || approved === undefined) {
      return res.status(400).json({ error: 'Missing required fields: approverType, approved' });
    }

    if (!canApproveProcurement(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden', details: 'Only super admin and master can approve or reject procurement requests.' });
    }

    const ticketsCollection = db.collection('tickets');
    const ticket = await ticketsCollection.findOne({ id });

    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const approvalsCollection = db.collection('ticket_approvals');
    const approval = await approvalsCollection.findOne({ ticket_id: id, approver_type: approverType });

    const status = approved ? 'Approved' : 'Rejected';

    if (approval) {
      await approvalsCollection.updateOne(
        { _id: approval._id },
        {
          $set: {
            approved,
            approval_status: status,
            comment: comment || null,
            updated_at: new Date()
          }
        }
      );
    } else {
      await approvalsCollection.insertOne({
        ticket_id: id,
        approver_type: approverType,
        approver_name: req.user.name,
        approver_email: req.user.email,
        approved,
        approval_status: status,
        comment: comment || null,
        created_at: new Date(),
        updated_at: new Date()
      });
    }

    res.json({ message: 'Approval updated successfully' });
  } catch (error) {
    console.error('Update approval error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ==================== Engineers Routes ====================

app.get('/api/engineers', authenticateToken, async (req, res) => {
  try {
    const engineersCollection = db.collection('it_engineers');
    const limit = Math.min(Math.max(parseInt(req.query.limit || '200', 10), 1), 500);
    const skip = Math.max(parseInt(req.query.skip || '0', 10), 0);
    
    // Fetch ALL engineers (active and inactive) from MongoDB - filtering is done on UI side
    const engineers = await engineersCollection.find({})
      .sort({ created_at: -1, name: 1 })
      .skip(skip)
      .limit(limit)
      .project({
        _id: 1,
        id: 1,
        name: 1,
        email: 1,
        role: 1,
        is_active: 1,
        user_id: 1,
        display_name: 1,
      })
      .toArray();

    res.set('X-Total-Count', String(await engineersCollection.countDocuments({})));
    res.set('X-Page-Limit', String(limit));
    res.set('X-Page-Skip', String(skip));
    res.json(engineers.map((engineer) => ({
      _id: engineer._id?.toString?.() || engineer._id,
      id: engineer.id,
      name: engineer.name,
      email: engineer.email,
      role: engineer.role,
      is_active: engineer.is_active,
      isActive: engineer.isActive ?? Boolean(engineer.is_active),
      user_id: engineer.user_id,
      display_name: engineer.display_name,
    })));
  } catch (error) {
    console.error('Get engineers error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/engineers', authenticateToken, async (req, res) => {
  try {
    if (!canManageEngineers(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { name, email, role, isActive, displayName } = req.body;

    const engineersCollection = db.collection('it_engineers');
    const normalizedName = String(name || '').trim();
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const normalizedRole = String(role || 'IT Engineer').trim() || 'IT Engineer';
    const lastEngineer = await engineersCollection.findOne({}, { sort: { id: -1 } });
    const nextId = (lastEngineer?.id || 0) + 1;

    const newEngineer = {
      id: nextId,
      user_id: null,
      name: normalizedName,
      email: normalizedEmail,
      role: normalizedRole,
      is_active: isActive !== undefined ? isActive : true,
      display_name: String(displayName || normalizedName).trim() || normalizedName,
      created_at: new Date(),
      updated_at: new Date()
    };

    const result = await engineersCollection.insertOne(newEngineer);
    try {
      await ensureUserForEngineer({ ...newEngineer, _id: result.insertedId });
    } catch (syncError) {
      console.warn('Engineer user sync failed after create:', syncError.message);
    }

    res.status(201).json({ message: 'Engineer added successfully', engineer: newEngineer });
  } catch (error) {
    console.error('Add engineer error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.put('/api/engineers/:id', authenticateToken, async (req, res) => {
  try {
    if (!canManageEngineers(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { id } = req.params;
    const { name, email, role, isActive, displayName } = req.body;

    const engineersCollection = db.collection('it_engineers');
    const engineer = await engineersCollection.findOne({ id: parseInt(id) });

    if (!engineer) {
      return res.status(404).json({ error: 'Engineer not found' });
    }

    const updateData = {};
    const previousEmail = engineer.email;
    if (name) updateData.name = String(name).trim();
    if (email) updateData.email = String(email).trim().toLowerCase();
    if (role) updateData.role = String(role).trim();
    if (isActive !== undefined) updateData.is_active = isActive;
    if (displayName) updateData.display_name = String(displayName).trim();
    updateData.updated_at = new Date();

    await engineersCollection.updateOne(
      { _id: engineer._id },
      { $set: updateData }
    );

    // Keep the corresponding user account in sync so ticket assignment can resolve
    // engineer emails/names reliably from either collection.
    const syncedEngineer = {
      ...engineer,
      ...updateData,
      _id: engineer._id,
      previous_email: previousEmail,
    };
    try {
      await ensureUserForEngineer(syncedEngineer);
    } catch (syncError) {
      console.warn('Engineer user sync failed after update:', syncError.message);
    }

    res.json({ message: 'Engineer updated successfully' });
  } catch (error) {
    console.error('Update engineer error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.delete('/api/engineers/:id', authenticateToken, async (req, res) => {
  try {
    if (!canManageEngineers(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { id } = req.params;

    const engineersCollection = db.collection('it_engineers');
    const engineer = await engineersCollection.findOne({ id: parseInt(id) });

    if (!engineer) {
      return res.status(404).json({ error: 'Engineer not found' });
    }

    const result = await deleteEngineerFromDatabase(engineer);
    if (!result.deleted) {
      return res.status(500).json({ error: 'Failed to delete engineer' });
    }

    res.json({ message: 'Engineer deleted successfully', deletedEngineer: { id: engineer.id, name: engineer.name, email: engineer.email } });
  } catch (error) {
    console.error('Delete engineer error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/engineers/:id/delete', authenticateToken, async (req, res) => {
  try {
    if (!canManageEngineers(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { id } = req.params;

    const engineersCollection = db.collection('it_engineers');
    const engineer = await engineersCollection.findOne({ id: parseInt(id) });

    if (!engineer) {
      return res.status(404).json({ error: 'Engineer not found' });
    }

    const result = await deleteEngineerFromDatabase(engineer);
    if (!result.deleted) {
      return res.status(500).json({ error: 'Failed to delete engineer' });
    }

    res.json({ message: 'Engineer deleted successfully', deletedEngineer: { id: engineer.id, name: engineer.name, email: engineer.email } });
  } catch (error) {
    console.error('Delete engineer fallback error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ==================== Admin Export Routes ====================

app.get('/api/admin/export/collections', authenticateToken, async (req, res) => {
  try {
    if (!canAccessAdminPortal(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    res.json({ collections: EXPORT_COLLECTIONS });
  } catch (error) {
    console.error('Get collections error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/admin/export/data', authenticateToken, async (req, res) => {
  try {
    if (!canAccessAdminPortal(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { collectionName, format = 'csv' } = req.body;

    if (!collectionName || !EXPORT_COLLECTIONS.some((collection) => collection.name === collectionName)) {
      return res.status(400).json({ error: 'Collection name is required' });
    }

    const collection = db.collection(collectionName);
    const data = (await collection.find({}).sort({ created_at: -1, updated_at: -1, _id: -1 }).toArray()).map(flattenForExport);

    if (format === 'csv') {
      const csv = Papa.unparse(data);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${collectionName}-export.csv"`);
      res.send(csv);
    } else if (format === 'excel' || format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet(collectionName);

      if (data.length > 0) {
        const headers = Object.keys(data[0]);
        worksheet.columns = headers.map(header => ({
          header,
          key: header,
          width: 20
        }));

        data.forEach(row => {
          worksheet.addRow(row);
        });
      }

      const buffer = await workbook.xlsx.writeBuffer();
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${collectionName}-export.xlsx"`);
      res.send(buffer);
    } else {
      return res.status(400).json({ error: 'Unsupported format. Use "csv" or "excel".' });
    }
  } catch (error) {
    console.error('Export data error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ==================== Dashboard Routes ====================

app.get('/api/dashboard/stats', authenticateToken, async (req, res) => {
  try {
    const ticketsCollection = db.collection('tickets');

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const ticketStats = await ticketsCollection.aggregate([
      { $match: { created_at: { $gte: thirtyDaysAgo } } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          open: { $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] } },
          inProgress: { $sum: { $cond: [{ $eq: ['$status', 'in-progress'] }, 1, 0] } },
          resolved: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } },
          closed: { $sum: { $cond: [{ $eq: ['$status', 'closed'] }, 1, 0] } },
          urgent: { $sum: { $cond: [{ $eq: ['$priority', 'urgent'] }, 1, 0] } },
          high: { $sum: { $cond: [{ $eq: ['$priority', 'high'] }, 1, 0] } }
        }
      }
    ]).toArray();

    const recentTickets = await ticketsCollection
      .find({})
      .sort({ created_at: -1 })
      .limit(10)
      .toArray();

    res.json({
      stats: ticketStats[0] || {},
      recentTickets
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ==================== Health Check ====================

app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

const frontendIndexPath = path.join(frontendDistPath, 'index.html');
app.get('*', (req, res, next) => {
  if (
    req.path.startsWith('/api') ||
    req.path.startsWith('/uploads') ||
    req.path.startsWith('/assets')
  ) {
    return next();
  }
  if (fs.existsSync(frontendIndexPath)) {
    return res.sendFile(frontendIndexPath);
  }
  res.status(404).send('Not Found');
});

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  if (!res.headersSent) {
    res.status(500).send('Server error');
  }
});

// ==================== Server Startup ====================

async function startServer() {
  try {
    await connectToDatabase();
    db = getDatabase();
    await initializeDatabase();
    const masterAccount = await ensureDefaultMasterAccount();
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
}

startServer();

module.exports = app;
