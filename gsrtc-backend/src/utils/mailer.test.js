import assert from 'node:assert/strict';
import { buildCancellationEmail, buildPasswordResetEmail, createMailer } from './mailer.js';

let n = 0; const ok = async (name, fn) => { await fn(); n += 1; console.log(`ok - ${name}`); };
const quiet = { warn() {}, error() {} };

await ok('unconfigured mailer does not send and does not load nodemailer', async () => {
  let loaded = false;
  const mailer = createMailer({ env: {}, loadNodemailer: async () => { loaded = true; }, log: quiet });
  assert.deepEqual(await mailer.send({ to: 'a@b.com', subject: 's', text: 't' }), { sent: false, reason: 'NOT_CONFIGURED' });
  assert.equal(loaded, false);
});
await ok('configured mailer sends through the transport once created', async () => {
  const sent = [];
  const fake = { createTransport: (options) => ({ sendMail: async (mail) => sent.push({ options, mail }) }) };
  const mailer = createMailer({ env: { SMTP_HOST: 'smtp.test', SMTP_PORT: '2525', SMTP_USER: 'u', SMTP_PASS: 'p', MAIL_FROM: 'Safarix <no-reply@test>' }, loadNodemailer: async () => fake, log: quiet });
  assert.equal((await mailer.send({ to: 'a@b.com', subject: 'Hi', text: 'x' })).sent, true);
  await mailer.send({ to: 'c@d.com', subject: 'Hi2', text: 'y' });
  assert.equal(sent[0].options.port, 2525);
  assert.equal(sent[0].mail.from, 'Safarix <no-reply@test>');
  assert.equal(sent.length, 2);
});
await ok('transport failure is reported, not thrown', async () => {
  const fake = { createTransport: () => ({ sendMail: async () => { throw new Error('boom'); } }) };
  const mailer = createMailer({ env: { SMTP_HOST: 'h', MAIL_FROM: 'f@x' }, loadNodemailer: async () => fake, log: quiet });
  assert.deepEqual(await mailer.send({ to: 'a@b.com', subject: 's', text: 't' }), { sent: false, reason: 'SEND_FAILED' });
});
await ok('email templates escape html and describe refunds', () => {
  assert.ok(buildPasswordResetEmail({ resetUrl: 'http://x/?a=1&b="2"' }).html.includes('&amp;b=&quot;2&quot;'));
  assert.ok(buildCancellationEmail({ pnr: 'PNR1', refundAmount: 450, refundStatus: 'PENDING' }).text.includes('Rs. 450 is pending'));
  assert.ok(buildCancellationEmail({ pnr: 'PNR1', refundAmount: 0, refundStatus: 'PROCESSED' }).text.includes('No refund'));
});
console.log(`${n}/4 passed`);
