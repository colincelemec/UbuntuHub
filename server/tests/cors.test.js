// ============================================
// Tests: CORS — which sites may call the API from a browser
// ============================================

jest.mock('@prisma/client', () => require('./helpers/mockPrisma').prismaClientMock);

const request = require('supertest');
const app = require('../src/app');
const { mockPrisma, resetMockPrisma } = require('./helpers/mockPrisma');

beforeEach(() => {
  resetMockPrisma();
  mockPrisma.business.findMany.mockResolvedValue([]);
  mockPrisma.business.count.mockResolvedValue(0);
});

describe('CORS', () => {
  it('accetta il sito autorizzato (CLIENT_URL)', async () => {
    const res = await request(app).get('/api/businesses').set('Origin', 'http://localhost:3000');
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3000');
  });

  it('rifiuta un sito sconosciuto con 403, prima di qualsiasi route', async () => {
    const res = await request(app).get('/api/businesses').set('Origin', 'https://evil.example');
    expect(res.status).toBe(403);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    expect(mockPrisma.business.findMany).not.toHaveBeenCalled();
  });

  it('accetta le richieste senza Origin (server, curl)', async () => {
    const res = await request(app).get('/api/businesses');
    expect(res.status).toBe(200);
  });
});

describe('Corpo della richiesta non valido', () => {
  it('un JSON malformato riceve un 400 con un messaggio in italiano', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{bad json');
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/JSON/);
    expect(res.body.message).not.toMatch(/Expected property name/);
  });
});

describe('Parametri di ricerca manipolati', () => {
  it('"?city[$ne]=x" non arriva a Prisma come oggetto (niente 500)', async () => {
    mockPrisma.business.findMany.mockResolvedValue([]);
    mockPrisma.business.count.mockResolvedValue(0);

    const res = await request(app).get('/api/businesses?city[$ne]=x&category[gt]=');

    expect(res.status).toBe(200);
    const where = mockPrisma.business.findMany.mock.calls[0][0].where;
    // Either a plain string or nothing at all — never an object with operators
    expect(typeof (where.city?.slug ?? '')).toBe('string');
    expect(typeof (where.category?.slug ?? '')).toBe('string');
  });

  it('un parametro ripetuto vale come stringa singola', async () => {
    mockPrisma.business.findMany.mockResolvedValue([]);
    mockPrisma.business.count.mockResolvedValue(0);

    const res = await request(app).get('/api/businesses?city=milano&city=roma');

    expect(res.status).toBe(200);
    expect(mockPrisma.business.findMany.mock.calls[0][0].where.city).toEqual({ slug: 'milano' });
  });
});
