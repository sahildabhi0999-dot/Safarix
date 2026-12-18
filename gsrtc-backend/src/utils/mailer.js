// Email delivery. Uses SMTP (nodemailer) when SMTP_HOST is configured, otherwise logs a
// one-line notice and reports `sent: false` so callers can fall back safely.
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const isMailConfigured = (env = process.env) => Boolean(env.SMTP_HOST && env.MAIL_FROM);

export const buildPasswordResetEmail = ({ resetUrl }) => ({
  subject: 'Reset your Safarix password',
  text: `We received a request to reset your Safarix password.\n\nOpen this link within 30 minutes to choose a new password:\n${resetUrl}\n\nIf you did not ask for this, you can ignore this email.`,
  html: `<p>We received a request to reset your Safarix password.</p><p><a href="${escapeHtml(resetUrl)}">Choose a new password</a> (valid for 30 minutes).</p><p>If you did not ask for this, you can ignore this email.</p>`,
});

export const buildCancellationEmail = ({ pnr, refundAmount, refundStatus }) => {
  const refundLine = refundAmount > 0
    ? `A refund of Rs. ${refundAmount} is ${String(refundStatus).toLowerCase()}.`
    : 'No refund applies to this cancellation.';
  return {
    subject: `Safarix booking ${pnr} cancelled`,
    text: `Your booking ${pnr} has been cancelled and your seats were released.\n${refundLine}`,
    html: `<p>Your booking <strong>${escapeHtml(pnr)}</strong> has been cancelled and your seats were released.</p><p>${escapeHtml(refundLine)}</p>`,
  };
};

export const createMailer = ({ env = process.env, loadNodemailer = () => import('nodemailer'), log = console } = {}) => {
  let transportPromise;
  const getTransport = () => {
    transportPromise ||= loadNodemailer().then((mod) => (mod.default || mod).createTransport({
      host: env.SMTP_HOST,
      port: Number(env.SMTP_PORT) || 587,
      secure: env.SMTP_SECURE === 'true',
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    }));
    return transportPromise;
  };
  return {
    configured: () => isMailConfigured(env),
    async send({ to, subject, text, html }) {
      if (!isMailConfigured(env)) { log.warn?.('[mail] SMTP not configured; email not sent.'); return { sent: false, reason: 'NOT_CONFIGURED' }; }
      try {
        await (await getTransport()).sendMail({ from: env.MAIL_FROM, to, subject, text, html });
        return { sent: true };
      } catch {
        log.error?.('[mail] sending failed.');
        return { sent: false, reason: 'SEND_FAILED' };
      }
    },
  };
};

export const mailer = createMailer();
