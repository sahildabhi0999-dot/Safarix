import dotenv from 'dotenv';
import { open, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import bcrypt from 'bcryptjs';
import {
  AdminBootstrapError,
  assertIdentityAvailable,
  assertAtlasConnection,
  assertNoExistingAdmin,
  normalizeAdminEmail,
  normalizeAdminMobile,
  readHiddenLine,
  validateAdminEmail,
  validateAdminMobile,
  validateAdminPassword,
} from '../utils/adminBootstrap.js';
import { DATABASE_NAME, resolveMongoConfig } from '../config/dbConfig.js';

const confirmationPhrase = 'CREATE FIRST ATLAS ADMIN';
const lockPath = join(tmpdir(), 'gsrtc-tracker-first-admin-bootstrap.lock');
const envPath = fileURLToPath(new URL('../../.env', import.meta.url));

const ask = async (question) => {
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    return await rl.question(question);
  } finally {
    rl.close();
  }
};

const requireAtlasConfiguration = (env) => {
  let config;
  try { config = resolveMongoConfig(env); }
  catch { throw new AdminBootstrapError('Configure the private Atlas URI before first-Admin provisioning.'); }
  if (config.mode !== 'ATLAS' || config.databaseName !== DATABASE_NAME) {
    throw new AdminBootstrapError('First-Admin provisioning requires the configured Atlas database.');
  }
  return config.uri;
};

const requireUniqueIdentityIndexes = async (User) => {
  const indexes = await User.collection.indexes();
  for (const key of ['email', 'mobile']) {
    if (!indexes.some((index) => index.unique === true && index.key?.[key] === 1)) {
      throw new AdminBootstrapError(`Required unique ${key} index is missing; no account was created.`);
    }
  }
};

const lookupIdentity = (User, email, mobile) => User.findOne({ $or: [{ email }, { mobile }] }).select('_id').lean();

const run = async () => {
  dotenv.config({ path: envPath, quiet: true });
  const uri = requireAtlasConfiguration(process.env);

  let lockHandle;
  let mongoose;
  let lockAcquired = false;
  let password = '';
  let confirmation = '';
  try {
    try {
      lockHandle = await open(lockPath, 'wx', 0o600);
      lockAcquired = true;
      await lockHandle.writeFile(JSON.stringify({ pid: process.pid, createdAt: new Date().toISOString() }));
    } catch (error) {
      if (error?.code === 'EEXIST') {
        throw new AdminBootstrapError('Another first-Admin bootstrap is running or left a lock file. Verify no bootstrap process is active before removing a stale lock.');
      }
      throw new AdminBootstrapError('Unable to acquire the first-Admin bootstrap lock.');
    }

    const mongo = await import('mongoose');
    mongoose = mongo.default;
    const connection = await mongoose.connect(uri, {
      dbName: 'gsrtc_tracker',
      autoIndex: false,
      autoCreate: false,
      serverSelectionTimeoutMS: 5000,
    });
    assertAtlasConnection(connection.connection);

    const { User } = await import('../models/User.js');
    await requireUniqueIdentityIndexes(User);
    assertNoExistingAdmin(await User.countDocuments({ role: 'ADMIN' }));

    const email = normalizeAdminEmail(await ask('Admin email: '));
    if (!validateAdminEmail(email)) throw new AdminBootstrapError('Enter a valid email address.');

    const mobile = normalizeAdminMobile(await ask('Admin mobile (10 digits, optional +91): '));
    if (!validateAdminMobile(mobile)) throw new AdminBootstrapError('Enter a valid Indian mobile number.');

    assertIdentityAvailable(await lookupIdentity(User, email, mobile));

    password = await readHiddenLine({ prompt: 'Admin password (hidden): ' });
    confirmation = await readHiddenLine({ prompt: 'Re-enter password (hidden): ' });
    if (!validateAdminPassword(password)) {
      password = '';
      confirmation = '';
      throw new AdminBootstrapError('Password must be 14 to 72 printable ASCII characters with lowercase, uppercase, a digit, and a symbol.');
    }
    if (password !== confirmation) {
      password = '';
      confirmation = '';
      throw new AdminBootstrapError('The passwords did not match.');
    }
    confirmation = '';

    const typedConfirmation = await ask(`Type ${confirmationPhrase} to create one account: `);
    if (typedConfirmation !== confirmationPhrase) {
      password = '';
      throw new AdminBootstrapError('Confirmation did not match; no account was created.');
    }

    // Recheck immediately before the single insert. The OS lock prevents two copies
    // of this CLI from racing; unique email/mobile indexes protect identity fields.
    assertNoExistingAdmin(await User.countDocuments({ role: 'ADMIN' }));
    assertIdentityAvailable(await lookupIdentity(User, email, mobile));

    const passwordHash = await bcrypt.hash(password, await bcrypt.genSalt(10));
    password = '';
    await User.create({ email, mobile, passwordHash, role: 'ADMIN', status: 'ACTIVE' });
    console.log('First Atlas Admin account created. No password or token was displayed.');
  } finally {
    password = '';
    confirmation = '';
    if (mongoose?.connection?.readyState) await mongoose.disconnect().catch(() => {});
    if (lockHandle) await lockHandle.close().catch(() => {});
    if (lockAcquired) await unlink(lockPath).catch(() => {});
  }
};

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  run().catch((error) => {
    const message = error instanceof AdminBootstrapError
      ? error.message
      : 'Bootstrap failed safely. Review the private Atlas configuration and database availability; sensitive values were not logged.';
    console.error(`[First Admin bootstrap] ${message}`);
    process.exitCode = 1;
  });
}

