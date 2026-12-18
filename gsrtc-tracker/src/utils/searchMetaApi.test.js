import assert from 'node:assert/strict';
import { formatDuration } from './durationUtils.js';

assert.equal(formatDuration(45), '45m');
assert.equal(formatDuration(120), '2h');
assert.equal(formatDuration(135), '2h 15m');
assert.equal(formatDuration(undefined), '0m');
process.stdout.write('Search meta API checks: passed.\n');
