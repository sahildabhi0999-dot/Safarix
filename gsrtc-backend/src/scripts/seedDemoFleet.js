import mongoose from 'mongoose';
import { Bus, BusType, Booking, Conductor, Driver, Route, RouteStop, Schedule, Seat, User } from '../models/index.js';
import { seedDemoFleet } from './demoFleetSeedService.js';
import { openDemoFleetSeedJournal } from './demoFleetSeedJournal.js';
import { resolveDemoFleetSeedTarget } from './demoFleetSeedTarget.js';
import { readHiddenLine, validateAdminPassword } from '../utils/adminBootstrap.js';

// This script never loads dotenv. Its caller must explicitly provide a verified scratch target
// or the separate development-only main-database seed opt-in after review.
const config = resolveDemoFleetSeedTarget(process.env);

let connected = false;
let journalHandle = null;
try {
  await mongoose.connect(config.uri, {
    dbName: config.databaseName,
    directConnection: true,
    autoIndex: false,
    serverSelectionTimeoutMS: 5000,
  });
  connected = true;
  if (mongoose.connection.host !== '127.0.0.1'
    || Number(mongoose.connection.port) !== 27017
    || mongoose.connection.name !== config.databaseName
    || mongoose.connection.client?.options?.directConnection !== true) {
    throw new Error('Connected MongoDB identity does not match the approved loopback scratch target.');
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
