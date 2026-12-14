// ============================================
// Tests: /api/businesses — the public directory
// ============================================

jest.mock('@prisma/client', () => require('./helpers/mockPrisma').prismaClientMock);

const request = require('supertest');
const app = require('../src/app');
const { mockPrisma, resetMockPrisma } = require('./helpers/mockPrisma');

const sampleBusiness = {
  id: 'biz_1',
  name: 'Ristorante Teranga',
  slug: 'ristorante-teranga',
  description: 'Cucina senegalese nel cuore di Milano',
  status: 'VERIFIED',
  isVerified: true,
  latitude: 45.46,
  longitude: 9.19,
  subscriptionTier: 'FREE',
  viewCount: 10,
  averageRating: 4.5,
  reviewCount: 12,
  city: { name: 'Milano', slug: 'milano' },
  category: { name: 'Ristorante', slug: 'restaurant', icon: null },
  owner: { firstName: 'Awa', lastName: 'Diop' },
};

beforeEach(() => resetMockPrisma());

describe('GET /api/businesses', () => {
  it('renvoie la liste paginée des activités (200)', async () => {
    mockPrisma.business.findMany.mockResolvedValue([sampleBusiness]);
    mockPrisma.business.count.mockResolvedValue(1);

    const res = await request(app).get('/api/businesses');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].slug).toBe('ristorante-teranga');
    expect(res.body.pagination).toMatchObject({ page: 1, total: 1, totalPages: 1 });
  });

  it('applique les filtres ville et catégorie', async () => {
    mockPrisma.business.findMany.mockResolvedValue([]);
    mockPrisma.business.count.mockResolvedValue(0);

    const res = await request(app)
      .get('/api/businesses')
      .query({ city: 'milano', category: 'restaurant' });

    expect(res.status).toBe(200);
    const whereArg = mockPrisma.business.findMany.mock.calls[0][0].where;
    expect(whereArg.city).toEqual({ slug: 'milano' });
    expect(whereArg.category).toEqual({ slug: 'restaurant' });
  });

  it('respecte la pagination (page/limit)', async () => {
    mockPrisma.business.findMany.mockResolvedValue([]);
    mockPrisma.business.count.mockResolvedValue(30);

    const res = await request(app)
      .get('/api/businesses')
      .query({ page: 2, limit: 10 });

    expect(res.status).toBe(200);
    const args = mockPrisma.business.findMany.mock.calls[0][0];
    expect(args.skip).toBe(10);
    expect(args.take).toBe(10);
    expect(res.body.pagination.totalPages).toBe(3);
  });

  it('ignore ?status : seules les fiches publiées sont listées', async () => {
    mockPrisma.business.findMany.mockResolvedValue([]);
    mockPrisma.business.count.mockResolvedValue(0);

    const res = await request(app)
      .get('/api/businesses')
      .query({ status: 'PENDING' });

    expect(res.status).toBe(200);
    const whereArg = mockPrisma.business.findMany.mock.calls[0][0].where;
    expect(whereArg.status).toBe('VERIFIED');
  });

  it('plafonne limit à 100 et corrige une page invalide', async () => {
    mockPrisma.business.findMany.mockResolvedValue([]);
    mockPrisma.business.count.mockResolvedValue(0);

    const res = await request(app)
      .get('/api/businesses')
      .query({ page: -3, limit: 100000 });

    expect(res.status).toBe(200);
    const args = mockPrisma.business.findMany.mock.calls[0][0];
    expect(args.take).toBe(100);
    expect(args.skip).toBe(0);
  });
});

describe('GET /api/businesses/:slug', () => {
  it('renvoie le détail et incrémente le compteur de vues (200)', async () => {
    mockPrisma.business.findUnique.mockResolvedValue({ ...sampleBusiness, reviews: [] });
    mockPrisma.business.update.mockResolvedValue(sampleBusiness);

    const res = await request(app).get('/api/businesses/ristorante-teranga');

    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Ristorante Teranga');
    expect(mockPrisma.business.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'biz_1' },
        data: { viewCount: { increment: 1 } },
      })
    );
  });

  it('renvoie 404 si introuvable', async () => {
    mockPrisma.business.findUnique.mockResolvedValue(null);

    const res = await request(app).get('/api/businesses/inexistant');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

describe('POST /api/businesses', () => {
  it('refuse la création sans authentification (401)', async () => {
    const res = await request(app).post('/api/businesses').send({ name: 'Test' });
    expect(res.status).toBe(401);
  });

  // Expected behaviour: a published business appears immediately in the
  // directory, including for visitors without an account.
  it('publie l\'activité immédiatement, sans badge de vérification', async () => {
    const jwt = require('jsonwebtoken');
    const user = {
      id: 'user_1', email: 'a@b.c', firstName: 'A', lastName: 'B',
      role: 'USER', avatar: null, isVerified: true,
    };
    mockPrisma.user.findUnique.mockResolvedValue(user);
    mockPrisma.city.findUnique.mockResolvedValue({ id: 'city_1', latitude: 45.4, longitude: 9.1 });
    mockPrisma.category.findUnique.mockResolvedValue({ id: 'cat_1' });
    mockPrisma.business.findUnique.mockResolvedValue(null);
    mockPrisma.business.create.mockResolvedValue({ id: 'biz_new' });

    const res = await request(app)
      .post('/api/businesses')
      .set('Authorization', `Bearer ${jwt.sign({ id: user.id }, process.env.JWT_SECRET)}`)
      .send({
        name: 'PC Repair Modena',
        description: 'Riparazione computer e assistenza informatica a Modena.',
        cityId: 'city_1',
        categoryId: 'cat_1',
        address: 'Via Emilia 10',
      });

    expect(res.status).toBe(201);
    const created = mockPrisma.business.create.mock.calls[0][0].data;
    expect(created.status).toBe('VERIFIED');   // visible in the directory
    expect(created.isVerified).toBe(false);    // but no badge yet
  });
});

describe('Visibilité publique', () => {
  // Regression: the filter required isVerified, so any freshly published
  // business stayed invisible until an admin acted.
  it('n\'exige pas le badge de vérification pour être listée', async () => {
    mockPrisma.business.findMany.mockResolvedValue([]);
    mockPrisma.business.count.mockResolvedValue(0);

    await request(app).get('/api/businesses');

    const where = mockPrisma.business.findMany.mock.calls[0][0].where;
    expect(where.status).toBe('VERIFIED');
    expect(where.isVerified).toBeUndefined();
  });

  it('n\'exige pas le badge dans la recherche', async () => {
    mockPrisma.business.findMany.mockResolvedValue([]);

    await request(app).get('/api/businesses/search').query({ q: 'repair' });

    const where = mockPrisma.business.findMany.mock.calls[0][0].where;
    expect(where.isVerified).toBeUndefined();
  });

  it('mode=prefix : uniquement les noms qui commencent par le texte, sans tenir compte de la casse', async () => {
    mockPrisma.business.findMany.mockResolvedValue([]);

    await request(app).get('/api/businesses/search').query({ q: ' A ', mode: 'prefix' });

    const args = mockPrisma.business.findMany.mock.calls[0][0];
    expect(args.where.name).toEqual({ startsWith: 'A', mode: 'insensitive' });
    expect(args.where.OR).toBeUndefined();
    expect(args.where.category).toBeUndefined();
    expect(args.orderBy).toEqual({ name: 'asc' });
  });
});

// ── Verification badge (admin) ──
// Publishing is not verifying: the badge is a separate, reversible
// decision that only an administrator can take.
describe('PATCH /api/businesses/:id/verify', () => {
  const jwt = require('jsonwebtoken');
  const tokenFor = (id) => jwt.sign({ id }, process.env.JWT_SECRET);
  const admin = { id: 'admin_1', email: 'admin@example.com', role: 'ADMIN', isVerified: true };
  const user = { id: 'user_1', email: 'user@example.com', role: 'USER', isVerified: true };
  const updated = { ...sampleBusiness, owner: { email: 'owner@example.com', firstName: 'Awa' } };

  it('un amministratore assegna il badge (200)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(admin);
    mockPrisma.business.update.mockResolvedValue(updated);

    const res = await request(app)
      .patch('/api/businesses/biz_1/verify')
      .set('Authorization', `Bearer ${tokenFor('admin_1')}`);

    expect(res.status).toBe(200);
    const { data } = mockPrisma.business.update.mock.calls[0][0];
    expect(data).toMatchObject({ status: 'VERIFIED', isVerified: true });
    expect(data.verifiedAt).toBeInstanceOf(Date);
  });

  it('un amministratore rimuove il badge senza nascondere la scheda (200)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(admin);
    mockPrisma.business.update.mockResolvedValue({ ...updated, isVerified: false });

    const res = await request(app)
      .patch('/api/businesses/biz_1/verify')
      .set('Authorization', `Bearer ${tokenFor('admin_1')}`)
      .send({ isVerified: false });

    expect(res.status).toBe(200);
    const { data } = mockPrisma.business.update.mock.calls[0][0];
    expect(data).toEqual({ isVerified: false, verifiedAt: null });
  });

  it('un utente normale non può assegnare il badge (403)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(user);

    const res = await request(app)
      .patch('/api/businesses/biz_1/verify')
      .set('Authorization', `Bearer ${tokenFor('user_1')}`);

    expect(res.status).toBe(403);
    expect(mockPrisma.business.update).not.toHaveBeenCalled();
  });
});

// ── Correcting a listing (owner or administrator) ──
describe('PUT /api/businesses/:id', () => {
  const jwt = require('jsonwebtoken');
  const tokenFor = (id) => jwt.sign({ id }, process.env.JWT_SECRET);
  const listing = { ...sampleBusiness, ownerId: 'owner_1' };
  const body = {
    name: 'Asmara', description: 'Ristorante eritreo ed etiope nel quartiere Esquilino.',
    cityId: 'city_1', categoryId: 'cat_1', address: 'Via Cernaia 36',
  };

  it('un amministratore può correggere la scheda di un altro (200)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'admin_1', role: 'ADMIN', isVerified: true });
    mockPrisma.business.findUnique.mockResolvedValue(listing);
    mockPrisma.business.update.mockResolvedValue({ ...listing, name: 'Asmara' });

    const res = await request(app)
      .put('/api/businesses/biz_1')
      .set('Authorization', `Bearer ${tokenFor('admin_1')}`)
      .send({ ...body, status: 'VERIFIED', isVerified: true, ownerId: 'admin_1' });

    expect(res.status).toBe(200);
    const { data } = mockPrisma.business.update.mock.calls[0][0];
    expect(data.name).toBe('Asmara');
    // The allow-list still applies: no status, badge or owner change this way
    expect(data.status).toBeUndefined();
    expect(data.isVerified).toBeUndefined();
    expect(data.ownerId).toBeUndefined();
  });

  it('un altro utente non può modificarla (403)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'user_9', role: 'USER', isVerified: true });
    mockPrisma.business.findUnique.mockResolvedValue(listing);

    const res = await request(app)
      .put('/api/businesses/biz_1')
      .set('Authorization', `Bearer ${tokenFor('user_9')}`)
      .send(body);

    expect(res.status).toBe(403);
    expect(mockPrisma.business.update).not.toHaveBeenCalled();
  });
});
