// ============================================
// Tests: "forgot password" — /api/auth/forgot-password and /reset-password
// ============================================

jest.mock('@prisma/client', () => require('./helpers/mockPrisma').prismaClientMock);
jest.mock('../src/services/emailService', () => ({
  isConfigured: false,
  sendWelcomeEmail: jest.fn().mockResolvedValue(false),
  sendBusinessStatusEmail: jest.fn().mockResolvedValue(false),
  sendPasswordResetEmail: jest.fn().mockResolvedValue(false),
}));

const crypto = require('crypto');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const emailService = require('../src/services/emailService');
const { mockPrisma, resetMockPrisma } = require('./helpers/mockPrisma');

const user = { id: 'user_1', email: 'mario@example.com', passwordHash: 'old-hash' };
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const TOKEN = 'a'.repeat(64);

beforeEach(() => {
  resetMockPrisma();
  emailService.sendPasswordResetEmail.mockClear();
});

describe('POST /api/auth/forgot-password', () => {
  it('stessa risposta per un indirizzo sconosciuto, nessuna email (200)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    const res = await request(app).post('/api/auth/forgot-password').send({ email: 'nobody@example.com' });

    expect(res.status).toBe(200);
    expect(mockPrisma.passwordResetToken.create).not.toHaveBeenCalled();
    expect(emailService.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it('per un utente esistente salva solo l\'impronta del token e invia il link (200)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(user);
    mockPrisma.passwordResetToken.deleteMany.mockResolvedValue({ count: 0 });
    mockPrisma.passwordResetToken.create.mockResolvedValue({});

    const res = await request(app).post('/api/auth/forgot-password').send({ email: user.email });

    expect(res.status).toBe(200);
    const { data } = mockPrisma.passwordResetToken.create.mock.calls[0][0];
    const sentToken = emailService.sendPasswordResetEmail.mock.calls[0][1];
    expect(sentToken).toMatch(/^[a-f0-9]{64}$/);
    expect(data.tokenHash).toBe(sha256(sentToken));      // the raw token is never stored
    expect(data.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(mockPrisma.passwordResetToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user_1' } });
  });

  it('rifiuta un indirizzo non valido (400)', async () => {
    const res = await request(app).post('/api/auth/forgot-password').send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/reset-password', () => {
  it('con un link valido aggiorna la password e invalida i link (200)', async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValue({
      userId: 'user_1', usedAt: null, expiresAt: new Date(Date.now() + 60000),
    });
    mockPrisma.user.update.mockResolvedValue({});
    mockPrisma.passwordResetToken.deleteMany.mockResolvedValue({ count: 1 });

    const res = await request(app).post('/api/auth/reset-password').send({ token: TOKEN, password: 'NuovaPass123' });

    expect(res.status).toBe(200);
    expect(mockPrisma.passwordResetToken.findUnique).toHaveBeenCalledWith({ where: { tokenHash: sha256(TOKEN) } });
    const { data } = mockPrisma.user.update.mock.calls[0][0];
    expect(await bcrypt.compare('NuovaPass123', data.passwordHash)).toBe(true);
    expect(mockPrisma.passwordResetToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user_1' } });
  });

  it('rifiuta un link scaduto (400)', async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValue({
      userId: 'user_1', usedAt: null, expiresAt: new Date(Date.now() - 1000),
    });

    const res = await request(app).post('/api/auth/reset-password').send({ token: TOKEN, password: 'NuovaPass123' });

    expect(res.status).toBe(400);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it('rifiuta un link sconosciuto (400)', async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValue(null);
    const res = await request(app).post('/api/auth/reset-password').send({ token: TOKEN, password: 'NuovaPass123' });
    expect(res.status).toBe(400);
  });

  it('rifiuta una password troppo debole (400)', async () => {
    const res = await request(app).post('/api/auth/reset-password').send({ token: TOKEN, password: 'corta' });
    expect(res.status).toBe(400);
    expect(mockPrisma.passwordResetToken.findUnique).not.toHaveBeenCalled();
  });
});
