const dns = require('dns');
const https = require('https');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const configuredDnsServers = (process.env.MONGODB_DNS_SERVERS || '')
  .split(',')
  .map((server) => server.trim())
  .filter(Boolean);

if (configuredDnsServers.length > 0) {
  dns.setServers(configuredDnsServers);
}

if (typeof dns.setDefaultResultOrder === 'function') {
  dns.setDefaultResultOrder('ipv4first');
}

const { MongoClient, ObjectId } = require('mongodb');

let mongoClient;
let db;

function getPublicIpAddress() {
  return new Promise((resolve) => {
    const request = https.get('https://api.ipify.org?format=json', { timeout: 3000 }, (response) => {
      let body = '';

      response.on('data', (chunk) => {
        body += chunk;
      });

      response.on('end', () => {
        try {
          resolve(JSON.parse(body).ip || null);
        } catch {
          resolve(null);
        }
      });
    });

    request.on('timeout', () => {
      request.destroy();
      resolve(null);
    });

    request.on('error', () => resolve(null));
  });
}

function isTlsInternalError(error) {
  const message = `${error?.message || ''} ${error?.cause?.message || ''}`;
  return message.includes('tlsv1 alert internal error') || message.includes('SSL alert number 80');
}

async function logConnectionHelp(error) {
  if (!isTlsInternalError(error)) {
    return;
  }

  const publicIp = await getPublicIpAddress();
  const ipMessage = publicIp ? `Current public IP: ${publicIp}` : 'Could not detect current public IP.';

  console.error('\nMongoDB Atlas rejected the TLS connection before authentication.');
  console.error(ipMessage);
  console.error('Fix: open MongoDB Atlas -> Network Access -> Add IP Address, then add this IP as a /32 entry.');
  console.error('After Atlas saves the change, run npm start again.\n');
}

function buildMongoClientOptions() {
  return {
    maxPoolSize: parseInt(process.env.MONGODB_MAX_POOL_SIZE || '10', 10),
    serverSelectionTimeoutMS: parseInt(process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS || '15000', 10),
    family: 4,
  };
}

function validateEnvironment() {
  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri) {
    throw new Error('MONGODB_URI environment variable is not set');
  }

  if (!/^mongodb(\+srv)?:\/\//.test(mongoUri)) {
    throw new Error('MONGODB_URI must start with mongodb:// or mongodb+srv://');
  }

  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is not set');
  }

  return mongoUri;
}

async function connectToDatabase() {
  try {
    const mongoUri = validateEnvironment();

    if (mongoClient && db) {
      return db;
    }

    mongoClient = new MongoClient(mongoUri, buildMongoClientOptions());
    await mongoClient.connect();

    db = mongoClient.db(process.env.MONGODB_DATABASE || 'ithelpdesk');
    console.log('Connected to MongoDB Atlas');
    return db;
  } catch (error) {
    console.error('MongoDB connection failed:', error.message);
    await logConnectionHelp(error);
    throw error;
  }
}

async function ensureCollection(collectionName, indexes = []) {
  const collections = await db.listCollections({ name: collectionName }).toArray();

  if (collections.length === 0) {
    await db.createCollection(collectionName);
    console.log(`Created ${collectionName} collection`);
  }

  for (const index of indexes) {
    await db.collection(collectionName).createIndex(index.keys, index.options || {});
  }
}

async function dropIndexIfExists(collectionName, indexName) {
  const collection = db.collection(collectionName);
  const indexes = await collection.indexes();
  if (indexes.some((index) => index.name === indexName)) {
    await collection.dropIndex(indexName);
    console.log(`Dropped obsolete index ${collectionName}.${indexName}`);
  }
}

async function initializeDatabase() {
  try {
    if (!db) {
      throw new Error('MongoDB database is not connected');
    }

    console.log('Initializing MongoDB collections and indexes...');

    await ensureCollection('users', [
      { keys: { id: 1 }, options: { unique: true, sparse: true } },
      { keys: { email: 1, role: 1 }, options: { unique: true } },
      { keys: { role: 1 } },
      { keys: { is_active: 1 } },
    ]);
    await dropIndexIfExists('users', 'email_1');

    await ensureCollection('it_engineers', [
      { keys: { id: 1 }, options: { unique: true, sparse: true } },
      { keys: { user_id: 1 }, options: { unique: true, sparse: true } },
      { keys: { email: 1 }, options: { unique: true } },
      { keys: { is_active: 1 } },
    ]);

    await ensureCollection('tickets', [
      { keys: { id: 1 }, options: { unique: true } },
      { keys: { status: 1 } },
      { keys: { priority: 1 } },
      { keys: { user_email: 1 } },
      { keys: { assignee_email: 1 } },
      { keys: { created_at: -1 } },
    ]);

    await ensureCollection('ticket_comments', [
      { keys: { ticket_id: 1 } },
      { keys: { author_email: 1 } },
      { keys: { created_at: -1 } },
    ]);

    await ensureCollection('ticket_attachments', [
      { keys: { ticket_id: 1 } },
      { keys: { uploaded_by: 1 } },
    ]);

    await ensureCollection('ticket_approvals', [
      { keys: { ticket_id: 1 } },
      { keys: { approver_type: 1 } },
      { keys: { ticket_id: 1, approver_type: 1 }, options: { unique: true } },
    ]);

    await ensureCollection('admin_audit_logs', [
      { keys: { admin_email: 1 } },
      { keys: { action: 1 } },
      { keys: { created_at: -1 } },
    ]);

    await ensureCollection('user_sessions', [
      { keys: { token_hash: 1 } },
      { keys: { expires_at: 1 }, options: { expireAfterSeconds: 0 } },
    ]);

    console.log('MongoDB initialization completed');
    return db;
  } catch (error) {
    console.error('MongoDB initialization failed:', error.message);
    throw error;
  }
}

function getDatabase() {
  if (!db) {
    throw new Error('Database not initialized. Call connectToDatabase() first.');
  }

  return db;
}

async function closeDatabase() {
  if (mongoClient) {
    await mongoClient.close();
    mongoClient = null;
    db = null;
    console.log('Database connection closed');
  }
}

module.exports = {
  connectToDatabase,
  initializeDatabase,
  getDatabase,
  closeDatabase,
  ObjectId,
};
