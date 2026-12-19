// ============================================
// Tests: email confirmation after registration
// (6-digit code + link, 15 min, 5 attempts, 60 s between emails)
// ============================================

jest.mock('@prisma/client', () => require('./helpers/mockPrisma').prismaClientMock);

const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const emailService = require('../src/services/emailService');
const { hashCode, hashToken } = require('../src/services/emailVerification');
const { mockPrisma, resetMockPrisma } = require('./helpers/mockPrisma');

const EMAIL = 'nuovo@example.com';
const user = { id: 'user_new', email: EMAIL, firstName: 'Awa', isVerified: false, role: 'USER' };
const future = () => new Date(Date.now() + 10 * 60 * 1000);
const past = () => new Date(Date.now() - 1000);
const record = (over = {}) => ({
  id: 'ev_1', userId: user.id, codeHash: hashCode(user.id, '123456'),
  tokenHash: hashToken('a'.repeat(64)), attempts: 0, expiresAt: future(),
  lastSentAt: new Date(Date.now() - 5 * 60 * 1000), ...over,
});

let sendSpy;
beforeEach(() => {
  resetMockPrisma();
  sendSpy = jest.spyOn(emailService, 'sendVerificationEmail').mockResolvedValue(true);
  jest.spyOn(emailService, 'sendWelcomeEmail').mockResolvedValue(true);
});
afterEach(() => jest.restoreAllMocks());

describe('Inscription → email de confirmation', () => {
  it("envoie un code à 6 chiffres et un lien ; ne stocke que des empreintes", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.user.create.mockResolvedValue(user);
    mockPrisma.emailVerification.findUnique.mockResolvedValue(null);

    const res = await request(app).post('/api/auth/register')
      .send({ email: EMAIL, password: 'Password123', firstName: 'Awa' });

    expect(res.status).toBe(201);
    const [, code, token] = sendSpy.mock.calls[0];
    expect(code).toMatch(/^\d{6}$/);
    expect(token).toMatch(/^[0-9a-f]{64}$/);

    const stored = mockPrisma.emailVerification.upsert.mock.calls[0][0].create;
    expect(stored.codeHash).toBe(hashCode(user.id, code));
    expect(stored.tokenHash).toBe(hashToken(token));
    expect(JSON.stringify(stored)).not.toContain(code);   // never the code in clear
    expect(JSON.stringify(stored)).not.toContain(token);  // never the token in clear
    expect(stored.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(15 * 60 * 1000);
  });
});

describe('POST /api/auth/login — compte non confirmé', () => {
  it('bon mot de passe mais email non confirmé → 403, pas de token, nouveau code', async () => {
    const passwordHash = await bcrypt.hash('Password123', 10);
    mockPrisma.user.findUnique.mockResolvedValue({ ...user, passwordHash });
    mockPrisma.emailVerification.findUnique.mockResolvedValue(record()); // sent 5 min ago

    const res = await request(app).post('/api/auth/login').send({ email: EMAIL, password: 'Password123' });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('EMAIL_NOT_VERIFIED');
    expect(res.body.data.token).toBeUndefined();
    expect(sendSpy).toHaveBeenCalled();
  });

  it('mauvais mot de passe → 401 sans rien révéler ni envoyer', async () => {
    const passwordHash = await bcrypt.hash('Autre1234', 10);
    mockPrisma.user.findUnique.mockResolvedValue({ ...user, passwordHash });

    const res = await request(app).post('/api/auth/login').send({ email: EMAIL, password: 'Password123' });

    expect(res.status).toBe(401);
    expect(res.body.code).toBeUndefined();
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it('compte Google sans mot de passe → 401 (et non 500)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ...user, isVerified: true, passwordHash: null });
    const res = await request(app).post('/api/auth/login').send({ email: EMAIL, password: 'Password123' });
    expect(res.status).toBe(401);
  });
});

describe('POST /api/auth/verify-email — code', () => {
  const withRecord = (rec) =>
    mockPrisma.user.findUnique.mockResolvedValue({ ...user, emailVerification: rec });

  it('bon code → compte confirmé, session ouverte (200)', async () => {
    const rec = record();
    withRecord(rec);
    mockPrisma.emailVerification.update.mockResolvedValue({ ...rec, attempts: 1 });
    mockPrisma.user.update.mockResolvedValue({ ...user, isVerified: true, passwordHash: 'x' });

    const res = await request(app).post('/api/auth/verify-email').send({ email: EMAIL, code: '123456' });

    expect(res.status).toBe(200);
    expect(jwt.verify(res.body.data.token, process.env.JWT_SECRET).id).toBe(user.id);
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(mockPrisma.user.update).toHaveBeenCalledWith({ where: { id: user.id }, data: { isVerified: true } });
    expect(mockPrisma.emailVerification.deleteMany).toHaveBeenCalledWith({ where: { userId: user.id } });
  });

  it('mauvais code → 400 avec les essais restants, tentative comptée AVANT la comparaison', async () => {
    const rec = record();
    withRecord(rec);
    mockPrisma.emailVerification.update.mockResolvedValue({ ...rec, attempts: 1 });

    const res = await request(app).post('/api/auth/verify-email').send({ email: EMAIL, code: '000000' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_CODE');
    expect(res.body.data.remaining).toBe(4);
    expect(mockPrisma.emailVerification.update).toHaveBeenCalledWith({
      where: { id: 'ev_1' }, data: { attempts: { increment: 1 } },
    });
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it('au-delà de 5 essais, même le bon code est refusé', async () => {
    const rec = record({ attempts: 5 });
    withRecord(rec);
    mockPrisma.emailVerification.update.mockResolvedValue({ ...rec, attempts: 6 });

    const res = await request(app).post('/api/auth/verify-email').send({ email: EMAIL, code: '123456' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('TOO_MANY_ATTEMPTS');
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it('code expiré → 400 CODE_EXPIRED', async () => {
    withRecord(record({ expiresAt: past() }));
    const res = await request(app).post('/api/auth/verify-email').send({ email: EMAIL, code: '123456' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('CODE_EXPIRED');
  });

  it('adresse inconnue → même réponse que code expiré', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    const res = await request(app).post('/api/auth/verify-email').send({ email: 'x@example.com', code: '123456' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('CODE_EXPIRED');
  });

  it('code mal formé → 400 de validation, sans toucher la base', async () => {
    const res = await request(app).post('/api/auth/verify-email').send({ email: EMAIL, code: '12ab' });
    expect(res.status).toBe(400);
    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/verify-email — lien', () => {
  it('lien valide → compte confirmé (200)', async () => {
    mockPrisma.emailVerification.findUnique.mockResolvedValue(record());
    mockPrisma.user.update.mockResolvedValue({ ...user, isVerified: true });

    const res = await request(app).post('/api/auth/verify-email').send({ token: 'a'.repeat(64) });

    expect(res.status).toBe(200);
    expect(mockPrisma.emailVerification.findUnique).toHaveBeenCalledWith({
      where: { tokenHash: hashToken('a'.repeat(64)) },
    });
    expect(res.body.data.token).toBeDefined();
  });

  it('lien expiré → 400 LINK_INVALID', async () => {
    mockPrisma.emailVerification.findUnique.mockResolvedValue(record({ expiresAt: past() }));
    const res = await request(app).post('/api/auth/verify-email').send({ token: 'a'.repeat(64) });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('LINK_INVALID');
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/resend-verification', () => {
  it("même réponse que l'adresse existe ou non", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(null);
    const a = await request(app).post('/api/auth/resend-verification').send({ email: 'x@example.com' });

    mockPrisma.user.findUnique.mockResolvedValueOnce(user);
    mockPrisma.emailVerification.findUnique.mockResolvedValue(record());
    const b = await request(app).post('/api/auth/resend-verification').send({ email: EMAIL });

    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.body.message).toBe(b.body.message);
    expect(sendSpy).toHaveBeenCalledTimes(1);
  });

  it("n'envoie rien si le dernier email date de moins d'une minute", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(user);
    mockPrisma.emailVerification.findUnique.mockResolvedValue(record({ lastSentAt: new Date() }));

    const res = await request(app).post('/api/auth/resend-verification').send({ email: EMAIL });

    expect(res.status).toBe(200);
    expect(sendSpy).not.toHaveBeenCalled();
    expect(mockPrisma.emailVerification.upsert).not.toHaveBeenCalled();
  });

  it('au plus 10 codes par compte et par 24 h, quelle que soit l’IP', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(user);
    mockPrisma.emailVerification.findUnique.mockResolvedValue(
      record({ sendCount: 10, windowStart: new Date(Date.now() - 60 * 60 * 1000) })
    );

    const res = await request(app).post('/api/auth/resend-verification').send({ email: EMAIL });

    expect(res.status).toBe(200);               // same answer…
    expect(sendSpy).not.toHaveBeenCalled();     // …but nothing sent
  });

  it("un nouveau code remplace l'ancien (même ligne, essais remis à zéro)", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(user);
    mockPrisma.emailVerification.findUnique.mockResolvedValue(record({ attempts: 3 }));

    await request(app).post('/api/auth/resend-verification').send({ email: EMAIL });

    const { where, update } = mockPrisma.emailVerification.upsert.mock.calls[0][0];
    expect(where).toEqual({ userId: user.id });
    expect(update.attempts).toBe(0);
  });
});

describe('Routes protégées', () => {
  it("un token d'un compte non confirmé n'ouvre pas les routes protégées (403)", async () => {
    const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET);
    mockPrisma.user.findUnique.mockResolvedValue({ ...user, isVerified: false });

    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('EMAIL_NOT_VERIFIED');
  });
});
