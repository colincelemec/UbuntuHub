// ============================================
// Email confirmation after registration
//
// One email carries both a 6-digit code (to type on the site) and a
// one-click link. What is stored:
//   - the code as an HMAC keyed with a server secret: a database leak
//     alone is not enough to try the 1,000,000 possible codes offline;
//   - the link token (256 random bits) as a SHA-256 hash.
// Rules: one pending record per user, valid 15 minutes, at most 5 wrong
// codes (counted atomically, before the comparison), a new email at
// most every 60 seconds and at most 10 per account and per 24 hours.
// Asking for a new email replaces the old code.
// ============================================

const crypto = require('crypto');
const emailService = require('./emailService');

const CODE_TTL_MS = 15 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_SENDS = 10;                      // codes per account…
const SEND_WINDOW_MS = 24 * 60 * 60 * 1000; // …per 24 hours

const secret = () => process.env.EMAIL_CODE_SECRET || process.env.JWT_SECRET || 'dev-only-secret';

const hashCode = (userId, code) =>
  crypto.createHmac('sha256', secret()).update(`${userId}:${code}`).digest('hex');

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

// Uniform 000000–999999 from the OS's secure generator
const newCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');

/** Constant-time comparison of two hex digests */
const sameHash = (a, b) => {
  const ba = Buffer.from(String(a), 'hex');
  const bb = Buffer.from(String(b), 'hex');
  return ba.length === bb.length && ba.length > 0 && crypto.timingSafeEqual(ba, bb);
};

/**
 * Creates (or replaces) the pending code and emails it.
 * Within the 60-second cooldown nothing is sent, unless `force` is set.
 * Returns { sent, retryAfter } (retryAfter in seconds).
 */
async function issueVerification(prisma, user, lang = 'it', { force = false } = {}) {
  const existing = await prisma.emailVerification.findUnique({ where: { userId: user.id } });

  const now = Date.now();
  const inWindow = existing && now - new Date(existing.windowStart || existing.createdAt).getTime() < SEND_WINDOW_MS;

  if (existing && !force) {
    const elapsed = now - new Date(existing.lastSentAt).getTime();
    if (elapsed < RESEND_COOLDOWN_MS) {
      return { sent: false, retryAfter: Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000) };
    }
  }

  // At most MAX_SENDS codes per account and per 24 h, whatever the IP:
  // with 5 guesses per code, at most 50 guesses a day out of 1,000,000.
  if (existing && inWindow && (existing.sendCount || 0) >= MAX_SENDS) {
    return { sent: false, retryAfter: Math.ceil((SEND_WINDOW_MS - (now - new Date(existing.windowStart).getTime())) / 1000) };
  }

  const code = newCode();
  const token = crypto.randomBytes(32).toString('hex');
  const data = {
    codeHash: hashCode(user.id, code),
    tokenHash: hashToken(token),
    attempts: 0,
    expiresAt: new Date(now + CODE_TTL_MS),
    lastSentAt: new Date(now),
    sendCount: inWindow ? (existing.sendCount || 0) + 1 : 1,
    windowStart: inWindow ? existing.windowStart : new Date(now),
  };

  await prisma.emailVerification.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...data },
    update: data,
  });

  // Not awaited: the answer must not depend on the mail provider.
  // A failure is logged; the user can ask for a new email.
  emailService
    .sendVerificationEmail(user, code, token, lang)
    .catch((err) => console.error('Email di conferma non inviata:', err.message));

  return { sent: true, retryAfter: RESEND_COOLDOWN_MS / 1000 };
}

module.exports = {
  CODE_TTL_MS,
  RESEND_COOLDOWN_MS,
  MAX_ATTEMPTS,
  hashCode,
  hashToken,
  sameHash,
  issueVerification,
};
