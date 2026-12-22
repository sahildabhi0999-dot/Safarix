import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { Bus, BusType, Booking, Conductor, Driver, Route, RouteStop, Schedule, Seat, User } from '../models/index.js';
import { seedDemoFleet } from './demoFleetSeedService.js';
import { openDemoFleetSeedJournal } from './demoFleetSeedJournal.js';
import { resolveDemoFleetSeedTarget } from './demoFleetSeedTarget.js';
import { readHiddenLine, validateAdminPassword } from '../utils/adminBootstrap.js';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
// This operator command writes demo data only after an explicit development-only opt-in.
const config = resolveDemoFleetSeedTarget(process.env);

let connected = false;
let journalHandle = null;
try {
  await mongoose.connect(config.uri, {
    dbName: config.databaseName,
    autoIndex: false,
    autoCreate: false,
    serverSelectionTimeoutMS: 5000,
  });
  connected = true;
  if (mongoose.connection.name !== config.databaseName || mongoose.connection.host === 'localhost' || String(mongoose.connection.host || '').startsWith('127.')) {
    throw new Error('Connected MongoDB identity does not match the configured remote Atlas target.');
  }
  journalHandle = await openDemoFleetSeedJournal({ databaseName: config.databaseName });
  const enteredPasswords = new Set();
  const result = await seedDemoFleet({ Bus, BusType, Booking, Conductor, Driver, Route, RouteStop, Schedule, Seat, User }, {
    journal: journalHandle.journal,
    sessionFactory: () => mongoose.startSession(),
    passwordProvider: async ({ employeeId }) => {
      const password = await readHiddenLine({ prompt: `Set a unique password for new conductor ${employeeId}: ` });
      const confirmation = await readHiddenLine({ prompt: `Confirm password for ${employeeId}: ` });
      if (password !== confirmation) throw new Error(`Password confirmation did not match for ${employeeId}.`);
      if (enteredPasswords.has(password)) throw new Error('Each demo conductor must have a distinct initial password.');
      if (!validateAdminPassword(password)) throw new Error('Use at least 14 printable characters with upper, lower, number, and symbol characters.');
      enteredPasswords.add(password);
      return password;
    },
  });
  console.log(`DEMO FLEET SEED COMPLETE: run=${journalHandle.journal.runId}; mode=${config.mode}; database=${config.databaseName}; ${Object.entries(result.databaseRecords).map(([name, count]) => `${name}=${count}`).join(' ')}.`);
  console.log('New conductor passwords were entered individually without echo and stored only as bcrypt hashes; no plaintext credentials were printed. No bookings were created.');
} finally {
  if (journalHandle) await journalHandle.close();
  if (connected) await mongoose.disconnect();
}
