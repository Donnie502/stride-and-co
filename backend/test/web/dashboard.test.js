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

const GRANTED = { granted: true, role: 'admin', scope: 'any', attributes: ['*'] };
const DENIED = { granted: false, role: 'customer', scope: null, attributes: [] };

// concede solo los recursos indicados (todos con read/any) y niega el resto
function grantOnly(...resources) {
  checkPermission.mockImplementation(({ resource }) => (resources.includes(resource) ? GRANTED : DENIED));
}

describe('Pruebas SSR — F7: Dashboard Administrativo (Apartado 4.11)', () => {
  const adminToken = jwt.sign({ sub: '1' }, secret, {
    expiresIn: '1h',
    issuer,
    audience,
    algorithm: 'HS256'
  });
  const cookie = [`access_token=${adminToken}`];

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
    checkPermission.mockReturnValue(GRANTED);
    dashboardService.getSummary.mockResolvedValue(sampleSummary);
  });

  it('debe redirigir (302) a /login si no existe sesión', async () => {
    const res = await request(app).get('/admin');

    expect(res.status).toBe(302);
    expect(res.headers.location).toContain('/login');
  });

  it('debe responder 403 si el usuario no tiene los permisos requeridos', async () => {
    checkPermission.mockReturnValue(DENIED);

    const res = await request(app).get('/admin').set('Cookie', cookie);

    expect(res.status).toBe(403);
    expect(res.headers['content-type']).toContain('text/html');
  });

  it('debe responder 200 (text/html) con métricas y pedidos recientes', async () => {
    const res = await request(app).get('/admin?lang=es').set('Cookie', cookie);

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
    const res = await request(app).get('/admin?lang=en').set('Cookie', cookie);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('lang="en"');
  });

  describe('permisos: el dashboard exige products:read:any y orders:read:any', () => {
    it('responde 200 si el usuario tiene ambos permisos', async () => {
      grantOnly('products', 'orders');

      const res = await request(app).get('/admin?lang=es').set('Cookie', cookie);

      expect(res.status).toBe(200);
      expect(dashboardService.getSummary).toHaveBeenCalledTimes(1);
    });

    it('responde 403 si solo tiene permiso de productos', async () => {
      grantOnly('products');

      const res = await request(app).get('/admin?lang=es').set('Cookie', cookie);

      expect(res.status).toBe(403);
      expect(res.headers['content-type']).toContain('text/html');
      expect(dashboardService.getSummary).not.toHaveBeenCalled();
    });

    it('responde 403 si solo tiene permiso de pedidos', async () => {
      grantOnly('orders');

      const res = await request(app).get('/admin?lang=es').set('Cookie', cookie);

      expect(res.status).toBe(403);
      expect(res.headers['content-type']).toContain('text/html');
      expect(dashboardService.getSummary).not.toHaveBeenCalled();
    });

    it('responde 403 si no tiene ninguno de los dos permisos', async () => {
      grantOnly();

      const res = await request(app).get('/admin?lang=es').set('Cookie', cookie);

      expect(res.status).toBe(403);
      expect(dashboardService.getSummary).not.toHaveBeenCalled();
    });

    it('consulta los dos permisos con alcance any', async () => {
      await request(app).get('/admin?lang=es').set('Cookie', cookie);

      const calls = checkPermission.mock.calls.map(([arg]) => arg);
      expect(calls).toEqual(expect.arrayContaining([
        expect.objectContaining({ resource: 'products', action: 'read', possession: 'any' }),
        expect.objectContaining({ resource: 'orders', action: 'read', possession: 'any' })
      ]));
    });
  });

  describe('textos traducidos (no solo el atributo lang)', () => {
    it('muestra el dashboard en español', async () => {
      const res = await request(app).get('/admin?lang=es').set('Cookie', cookie);

      expect(res.text).toContain('lang="es"');
      [
        'Dashboard',
        'Unidades en stock',
        'Pedidos recientes',
        'Acciones rápidas',
        'Pedido',
        'Estado',
        'Pagado',
        'Gestionar productos',
        'Revisar inventario',
        'Gestionar pedidos'
      ].forEach((text) => expect(res.text).toContain(text));
      expect(res.text).toContain('/admin/orders?lang=');
    });

    it('muestra el dashboard en inglés', async () => {
      const res = await request(app).get('/admin?lang=en').set('Cookie', cookie);

      expect(res.text).toContain('lang="en"');
      [
        'Dashboard',
        'Units in stock',
        'Recent orders',
        'Quick actions',
        'Order',
        'Status',
        'Paid',
        'Manage products',
        'Check inventory',
        'Manage orders'
      ].forEach((text) => expect(res.text).toContain(text));
      expect(res.text).toContain('/admin/orders?lang=');
      expect(res.text).not.toContain('Pagado');
      expect(res.text).not.toContain('Pedidos recientes');
    });

    it.each(['es', 'en'])('no deja claves sin traducir a la vista (%s)', async (lang) => {
      const res = await request(app).get(`/admin?lang=${lang}`).set('Cookie', cookie);

      // cuando falta una clave, i18n escribe la clave tal cual en el HTML
      expect(res.text).not.toContain('admin.dashboard.');
      expect(res.text).not.toContain('layout.admin.');
    });

    it('el menú lateral traduce variantes e inventario', async () => {
      const es = await request(app).get('/admin?lang=es').set('Cookie', cookie);
      const en = await request(app).get('/admin?lang=en').set('Cookie', cookie);

      expect(es.text).toContain('Variantes');
      expect(es.text).toContain('Inventario');
      expect(en.text).toContain('Variants');
      expect(en.text).toContain('Inventory');
    });

    it('traduce el título de la página y la meta description', async () => {
      const es = await request(app).get('/admin?lang=es').set('Cookie', cookie);
      const en = await request(app).get('/admin?lang=en').set('Cookie', cookie);

      expect(es.text).toContain('Resumen del panel administrativo');
      expect(en.text).toContain('Stride-Co admin overview');
    });

    it.each([
      ['es', 'Aún no hay pedidos.'],
      ['en', 'No orders yet.']
    ])('sin pedidos muestra el mensaje vacío traducido (%s)', async (lang, expected) => {
      dashboardService.getSummary.mockResolvedValue({ ...sampleSummary, recentOrders: [] });

      const res = await request(app).get(`/admin?lang=${lang}`).set('Cookie', cookie);

      expect(res.status).toBe(200);
      expect(res.text).toContain(expected);
    });
  });

  describe('pedidos recientes', () => {
    it('muestra los pedidos en el mismo orden en que los entrega el servicio', async () => {
      dashboardService.getSummary.mockResolvedValue({
        ...sampleSummary,
        recentOrders: [
          { _id: '6749a10000000000000000bb', totals: { total: 100 }, statusHistory: [{ status: 'PENDING', changedAt: '2026-11-28T10:00:00.000Z' }] },
          { _id: '6749a10000000000000000aa', totals: { total: 200 }, statusHistory: [{ status: 'SHIPPED', changedAt: '2026-11-27T10:00:00.000Z' }] }
        ]
      });

      const res = await request(app).get('/admin?lang=es').set('Cookie', cookie);

      expect(res.text.indexOf('#0000BB')).toBeGreaterThan(-1);
      expect(res.text.indexOf('#0000BB')).toBeLessThan(res.text.indexOf('#0000AA'));
    });
  });
});