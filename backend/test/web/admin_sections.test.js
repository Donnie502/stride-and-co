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

jest.mock('../../services/adminSections.service', () => ({
  listVariants: jest.fn(),
  listInventory: jest.fn(),
  listCustomers: jest.fn(),
  listUsers: jest.fn(),
  listRoles: jest.fn()
}));

const app = require('../../app');
const { User } = require('../../models/sql');
const { checkPermission } = require('../../services/accessControl');
const service = require('../../services/adminSections.service');
const jwt = require('jsonwebtoken');
const { secret, issuer, audience } = require('../../config/jwt');

describe('Pruebas SSR — Panel: variantes, inventario, clientes, usuarios y roles', () => {
  const token = jwt.sign({ sub: '1' }, secret, {
    expiresIn: '1h',
    issuer,
    audience,
    algorithm: 'HS256'
  });
  const cookie = [`access_token=${token}`];

  const pages = [
    {
      path: '/admin/variants',
      mock: () =>
        service.listVariants.mockResolvedValue([
          { id: 11, sku: 'RUN-X-BLK-26', size: '26', color: 'Negro', product: { id: 1, name: 'Stride Runner X' } }
        ]),
      expected: ['RUN-X-BLK-26', 'Stride Runner X', 'Negro']
    },
    {
      path: '/admin/inventory',
      mock: () =>
        service.listInventory.mockResolvedValue([
          {
            id: 1,
            stock: 20,
            reserved: 2,
            product_variant: { sku: 'RUN-X-BLK-26', product: { name: 'Stride Runner X' } }
          }
        ]),
      expected: ['RUN-X-BLK-26', 'Stride Runner X', '18']
    },
    {
      path: '/admin/customers',
      mock: () =>
        service.listCustomers.mockResolvedValue([
          {
            _id: '6749a1000000000000000009',
            userId: 5,
            email: 'ana@ejemplo.com',
            phone: '6140000000',
            addresses: [{ type: 'SHIPPING' }],
            user: { first_name: 'Ana', last_name: 'García' },
            orderCount: 3
          }
        ]),
      expected: ['Ana García', 'ana@ejemplo.com', '6140000000']
    },
    {
      path: '/admin/users',
      mock: () =>
        service.listUsers.mockResolvedValue([
          { id: 1, first_name: 'Admin', last_name: 'Demo', email: 'admin@demo.stride.example', active: true, role: { name: 'admin' } }
        ]),
      expected: ['Admin Demo', 'admin@demo.stride.example', 'Activo']
    },
    {
      path: '/admin/roles',
      mock: () =>
        service.listRoles.mockResolvedValue([
          { id: 3, name: 'admin', description: 'Full system access', permissions: [{ key: 'products:read:any' }] }
        ]),
      expected: ['admin', 'Full system access', 'products:read:any']
    }
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    User.findByPk.mockResolvedValue({
      id: 1,
      name: 'Admin Demo',
      email: 'admin@demo.stride.example',
      active: true,
      role_id: 1
    });
    checkPermission.mockReturnValue({ granted: true, role: 'admin', scope: 'any', attributes: ['*'] });
  });

  describe.each(pages)('GET $path', ({ path, mock, expected }) => {
    it('redirige (302) a /login si no hay sesión', async () => {
      const res = await request(app).get(path);

      expect(res.status).toBe(302);
      expect(res.headers.location).toContain('/login');
    });

    it('responde 403 si el usuario no tiene el permiso', async () => {
      checkPermission.mockReturnValue({ granted: false, role: 'user', scope: null, attributes: [] });

      const res = await request(app).get(path).set('Cookie', cookie);

      expect(res.status).toBe(403);
      expect(res.headers['content-type']).toContain('text/html');
    });

    it('responde 200 (text/html) con los datos y sin exponer hashes', async () => {
      mock();

      const res = await request(app).get(`${path}?lang=es`).set('Cookie', cookie);

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/html');
      expected.forEach((text) => expect(res.text).toContain(text));
      expect(res.text).not.toContain('password_hash');
      expect(res.text).not.toContain('salt_key');
    });

    it('muestra "Sin registros" cuando no hay datos', async () => {
      Object.values(service).forEach((fn) => fn.mockResolvedValue([]));

      const res = await request(app).get(`${path}?lang=es`).set('Cookie', cookie);

      expect(res.status).toBe(200);
      expect(res.text).toContain('Sin registros');
    });

    it('renderiza en inglés con lang=en', async () => {
      mock();

      const res = await request(app).get(`${path}?lang=en`).set('Cookie', cookie);

      expect(res.status).toBe(200);
      expect(res.text).toContain('lang="en"');
    });
  });
});
