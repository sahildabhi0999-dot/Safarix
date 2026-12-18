import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';

const jsonReplacer = (_key, value) => value && typeof value === 'object' && typeof value.toHexString === 'function'
  ? value.toHexString()
  : value instanceof Date ? value.toISOString() : value;
const sameId = (left, right) => String(left?._id ?? left) === String(right?._id ?? right);
const sameKey = (left, right) => JSON.stringify(left, jsonReplacer) === JSON.stringify(right, jsonReplacer);
const clone = (value) => {
  if (value && typeof value.toHexString === 'function') return new mongoose.Types.ObjectId(value.toHexString());
  if (value instanceof Date) return new Date(value.getTime());
  if (Array.isArray(value)) return value.map(clone);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clone(item)]));
  return value;
};
const safeExpected = (expected) => Object.fromEntries(Object.entries(expected || {}).filter(([key]) => key !== 'passwordHash'));

export class DemoFleetSeedJournal {
  constructor(state, persist) {
    this.state = state;
    this.persist = persist;
  }

  async flush() { await this.persist(this.state); }

  async begin() {
    if (['running', 'rollback-incomplete'].includes(this.state.status)) {
      throw new Error(`DEMO2 journal ${this.state.runId} requires recovery before another run.`);
    }
    this.state.status = 'running';
    this.state.currentAttempt = { id: `${this.state.runId}-${this.state.events.length + 1}`, inserts: [], assignments: [] };
    this.state.events.push({ type: 'run-started', at: new Date().toISOString() });
    await this.flush();
  }

  async recordInsertIntent(entry) {
    const normalized = { ...clone(entry), expected: safeExpected(entry.expected), type: 'insert-intent' };
    if (!this.state.inserts.some((row) => row.collection === entry.collection && sameKey(row.fixtureKey, entry.fixtureKey))) {
      this.state.inserts.push({ ...normalized, inserted: false });
    }
    this.state.events.push(normalized);
    await this.flush();
  }

  async recordInserted(entry) {
    const row = this.state.inserts.find((item) => item.collection === entry.collection && sameKey(item.fixtureKey, entry.fixtureKey));
    if (!row || !sameId(row._id, entry._id)) throw new Error('DEMO2 inserted record does not match its write-ahead intent.');
    row.inserted = true;
    this.state.currentAttempt.inserts.push({ collection: entry.collection, fixtureKey: clone(entry.fixtureKey), _id: String(entry._id) });
    this.state.events.push({ type: 'inserted', collection: entry.collection, fixtureKey: clone(entry.fixtureKey), _id: String(entry._id), at: new Date().toISOString() });
    await this.flush();
  }

  async recordAssignmentIntent(entry) {
    const normalized = { ...clone(entry), type: 'assignment-intent', applied: false };
    const existing = this.state.assignments.find((row) => row.collection === entry.collection && sameKey(row.fixtureKey, entry.fixtureKey));
    if (existing && (!sameId(existing.busId, entry.busId) || !sameKey(existing.prior, entry.prior) || !sameKey(existing.expected, entry.expected))) {
      throw new Error('DEMO2 assignment write-ahead entry conflicts with the existing run journal.');
    }
    if (!existing) this.state.assignments.push(normalized);
    this.state.events.push(normalized);
    await this.flush();
  }

  async recordAssignmentApplied(entry) {
    const row = this.state.assignments.find((item) => item.collection === entry.collection && sameKey(item.fixtureKey, entry.fixtureKey));
    if (!row || !sameId(row.busId, entry.busId) || !sameKey(row.expected, entry.expected)) throw new Error('DEMO2 assignment update does not match its write-ahead intent.');
    row.applied = true;
    this.state.currentAttempt.assignments.push({ collection: entry.collection, fixtureKey: clone(entry.fixtureKey), busId: String(entry.busId) });
    this.state.events.push({ type: 'assignment-applied', collection: entry.collection, fixtureKey: clone(entry.fixtureKey), busId: String(entry.busId), at: new Date().toISOString() });
    await this.flush();
  }

  async markState(status) {
    this.state.status = status;
    if (status === 'committed') this.state.lastCommitted = true;
    this.state.events.push({ type: 'run-state', status, at: new Date().toISOString() });
    await this.flush();
  }

  findInsert(collection, fixtureKey) {
    return this.state.inserts.find((row) => row.collection === collection && sameKey(row.fixtureKey, fixtureKey)) || null;
  }

  ownsInsert(collection, fixtureKey, id) {
    const row = this.findInsert(collection, fixtureKey);
    return this.state.lastCommitted === true && Boolean(row?.inserted && sameId(row._id, id));
  }

  ownsAssignment(collection, fixtureKey, busId, prior, expected) {
    const row = this.state.assignments.find((item) => item.collection === collection && sameKey(item.fixtureKey, fixtureKey));
    return this.state.lastCommitted === true && Boolean(row?.applied && sameId(row.busId, busId) && sameKey(row.prior, prior) && sameKey(row.expected, expected));
  }

  getInsertedEntries() {
    const current = this.state.currentAttempt?.inserts || [];
    return current.map((item) => this.findInsert(item.collection, item.fixtureKey)).filter(Boolean)
      .map(({ collection, fixtureKey, _id, expected }) => ({ collection, fixtureKey, _id, expected }));
  }

  getAssignmentEntries() {
    const current = this.state.currentAttempt?.assignments || [];
    return current.map((item) => this.state.assignments.find((row) => row.collection === item.collection && sameKey(row.fixtureKey, item.fixtureKey)))
      .filter(Boolean).map(({ collection, fixtureKey, busId, prior, expected }) => ({ collection, fixtureKey, busId, prior, expected }));
  }

  get runId() { return this.state.runId; }
  get status() { return this.state.status; }
}

export const openDemoFleetSeedJournal = async ({ databaseName, directory = path.join(homedir(), '.gsrtc-tracker', 'demo-fleet-journals') }) => {
  if (!/^(gsrtc_tracker|gsrtc_scratch_[a-f0-9]{32})$/.test(databaseName || '')) throw new Error('DEMO2 journal requires a validated local database name.');
  await mkdir(directory, { recursive: true });
  const suffix = createHash('sha256').update(databaseName).digest('hex').slice(0, 20);
  const journalPath = path.join(directory, `demo2-${suffix}.json`);
  const lockPath = `${journalPath}.lock`;
  let lock;
  try {
    lock = await open(lockPath, 'wx', 0o600);
  } catch {
    throw new Error('DEMO2 seed journal is locked by another run; refusing concurrent seeding.');
  }

  let state;
  try {
    const raw = await readFile(journalPath, 'utf8').catch((error) => (error.code === 'ENOENT' ? null : Promise.reject(error)));
    if (raw) {
      state = JSON.parse(raw, (_key, value) => {
        if (typeof value !== 'string') return value;
        if (/^[a-f\d]{24}$/.test(value)) return new mongoose.Types.ObjectId(value);
        if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return new Date(value);
        return value;
      });
      if (state.version !== 1 || state.databaseName !== databaseName || !state.runId || !Array.isArray(state.inserts) || !Array.isArray(state.assignments)) {
        throw new Error('DEMO2 seed journal is malformed or belongs to another database.');
      }
    } else {
      state = { version: 1, databaseName, runId: `DEMO2-${suffix}`, status: 'new', lastCommitted: false, inserts: [], assignments: [], events: [] };
    }
  } catch (error) {
    await lock.close();
    await rm(lockPath, { force: true });
    throw error;
  }

  const persist = async (nextState) => {
    const temporary = `${journalPath}.${process.pid}.${randomUUID()}.tmp`;
    const handle = await open(temporary, 'wx', 0o600);
    try {
      await handle.writeFile(JSON.stringify(nextState, jsonReplacer, 2), 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temporary, journalPath);
  };
  const journal = new DemoFleetSeedJournal(state, persist);
  return {
    journal,
    path: journalPath,
    close: async () => {
      await lock.close();
      await rm(lockPath, { force: true });
    },
  };
};
