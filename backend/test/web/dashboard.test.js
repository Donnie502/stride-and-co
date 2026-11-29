const request = require('supertest');

jest.mock('../../models/sql', () => ({
  User: {
    findByPk: jest.fn()
  }
}));

jest.mock('../../services/accessControl', () => ({
  checkPermission: jest.fn().mockReturnValue({
    granted: true,
    role: 'admin',
    scope: 'any',
    attributes: ['*']
  }),
  VALID_ACTIONS: ['create', 'read', 'update', 'delete'],
  VALID_POSSESSIONS: ['any', 'own']
}));

jest.mock('../../services/dashboard.service', () => ({
  getSummary: jest.fn(),
  RECENT_ORDERS_LIMIT: 5
}));

const app = require('../../app');
const { User } = require('../../models/sql');
const { checkPermission } = require('../../services/accessControl');
const dashboardService = require('../../services/dashboard.service');
const jwt = require('jsonwebtoken');
const { secret, issuer, audience } = require('../../config/jwt');

describe('Pruebas SSR — F7: Dashboard Administrativo (Apartado 4.11)', () => {
  const adminToken = jwt.sign({ sub: '1' }, secret, {
    expiresIn: '1h',
    issuer,
    audience,
    algorithm: 'HS256'
  });

  const fakeAdminUser = {
    id: 1,
    name: 'Admin Demo',
    email: 'admin@demo.stride.example',
    active: true,
    role_id: 1
  };

  const sampleSummary = {
    totals: {
      products: 4,
      variants: 6,
      units: 113,
      orders: 2
    },
    recentOrders: [
      {
        _id: '6749a1000000000000000001',
        totals: { total: 1899.0 },
        statusHistory: [
          { status: 'PAID', changedAt: '2026-11-28T18:00:00.000Z' }
        ]
      }
    ]
  };

  beforeEach(() => {
    jest.clearAllMocks();
    User.findByPk.mockResolvedValue(fakeAdminUser);
    checkPermission.mockReturnValue({
      granted: true,
      role: 'admin',
      scope: 'any',
      attributes: ['*']
    });
  });

  it('debe redirigir (302) a /login si no existe sesión', async () => {
    const res = await request(app).get('/admin');

    expect(res.status).toBe(302);
    expect(res.headers.location).toContain('/login');
  });

  it('debe responder 403 si el usuario no tiene los permisos requeridos', async () => {
    checkPermission.mockReturnValue({
      granted: false,
      role: 'customer',
      scope: null,
      attributes: []
    });

    const res = await request(app)
      .get('/admin')
      .set('Cookie', [`access_token=${adminToken}`]);

    expect(res.status).toBe(403);
    expect(res.headers['content-type']).toContain('text/html');
  });

  it('debe responder 200 (text/html) con métricas y pedidos recientes', async () => {
    dashboardService.getSummary.mockResolvedValue(sampleSummary);

    const res = await request(app)
      .get('/admin?lang=es')
      .set('Cookie', [`access_token=${adminToken}`]);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('4');
    expect(res.text).toContain('6');
    expect(res.text).toContain('113');
    expect(res.text).toContain('#000001');
    expect(res.text).toContain('Pagado');
    expect(res.text).not.toContain('password_hash');
    expect(res.text).not.toContain('salt_key');
  });

  it('debe renderizar en inglés al solicitar lang=en', async () => {
    dashboardService.getSummary.mockResolvedValue(sampleSummary);

    const res = await request(app)
      .get('/admin?lang=en')
      .set('Cookie', [`access_token=${adminToken}`]);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('lang="en"');
  });
});