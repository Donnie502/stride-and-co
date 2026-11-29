const request = require('supertest');

// 1. Mocks de la capa de datos (SQL) y control de acceso ANTES de requerir app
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

jest.mock('../../services/product.service');

const app = require('../../app');
const { User } = require('../../models/sql');
const productService = require('../../services/product.service');
const jwt = require('jsonwebtoken');
const { secret, issuer, audience } = require('../../config/jwt');

describe('Pruebas SSR — F8: Administración de Productos (Apartado 4.11)', () => {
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

  const sampleProducts = [
    { id: 1, name: 'Stride Runner X', brand: 'Stride-Co', category_id: 1, price: 1899.00, active: true },
    { id: 2, name: 'Street Motion', brand: 'Stride-Co', category_id: 2, price: 1499.00, active: true }
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    User.findByPk.mockResolvedValue(fakeAdminUser);
  });

  describe('GET /admin/products (Listado)', () => {
    it('debe redirigir (302) a /login si no existe sesión', async () => {
      const res = await request(app).get('/admin/products');
      expect(res.status).toBe(302);
      expect(res.headers.location).toContain('/login');
    });

    it('debe responder 200 (text/html) con la lista de productos si el usuario tiene permisos', async () => {
      productService.findAll.mockResolvedValue(sampleProducts);

      const res = await request(app)
        .get('/admin/products')
        .set('Cookie', [`access_token=${adminToken}`]);

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/html');
      expect(res.text).toContain('Stride Runner X');
      expect(res.text).toContain('Street Motion');
    });
  });

  describe('GET /admin/products/new (Formulario de creación e i18n)', () => {
    it('debe responder 200 y renderizar el formulario en español', async () => {
      const res = await request(app)
        .get('/admin/products/new?lang=es')
        .set('Cookie', [`access_token=${adminToken}`]);

      expect(res.status).toBe(200);
      expect(res.text).toContain('Nuevo producto');
    });

    it('debe renderizar la misma vista en inglés al solicitar lang=en (Apartado 4.11)', async () => {
      const res = await request(app)
        .get('/admin/products/new?lang=en')
        .set('Cookie', [`access_token=${adminToken}`]);

      expect(res.status).toBe(200);
      expect(res.text).toContain('New product');
    });
  });

  describe('POST /admin/products (Creación & Validación PRG)', () => {
    it('debe responder 400 y conservar los datos enviados si las validaciones fallan', async () => {
      const res = await request(app)
        .post('/admin/products?lang=es')
        .set('Cookie', [`access_token=${adminToken}`])
        .send({ name: '', price: -50, brand: 'Stride-Co' });

      expect(res.status).toBe(400);
      expect(res.text).toContain('is-invalid');
      expect(res.text).toContain('Stride-Co');
    });

    it('debe crear el producto y redirigir (302 PRG) a /admin/products?success=created si los datos son válidos', async () => {
      productService.create.mockResolvedValue({ id: 3, name: 'Velocity Pro', price: 2199.00 });

      const res = await request(app)
        .post('/admin/products')
        .set('Cookie', [`access_token=${adminToken}`])
        .send({ name: 'Velocity Pro', price: '2199.00', brand: 'Stride-Co', active: 'on' });

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/admin/products?success=created');
      expect(productService.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('GET /admin/products/:id/edit (Edición y 404)', () => {
    it('debe responder 404 si el producto no existe', async () => {
      productService.findById.mockResolvedValue(null);

      const res = await request(app)
        .get('/admin/products/99999/edit')
        .set('Cookie', [`access_token=${adminToken}`]);

      expect(res.status).toBe(404);
      expect(res.text).toContain('404');
    });

    it('debe responder 200 con la información del producto a editar', async () => {
      productService.findById.mockResolvedValue(sampleProducts[0]);

      const res = await request(app)
        .get('/admin/products/1/edit')
        .set('Cookie', [`access_token=${adminToken}`]);

      expect(res.status).toBe(200);
      expect(res.text).toContain('Stride Runner X');
    });
  });

  describe('POST /admin/products/:id/delete (Desactivación)', () => {
    it('debe actualizar el estado del producto y redirigir (302 PRG)', async () => {
      productService.toggleActive.mockResolvedValue({ id: 1, active: false });

      const res = await request(app)
        .post('/admin/products/1/delete')
        .set('Cookie', [`access_token=${adminToken}`]);

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/admin/products?success=statusChanged');
    });
  });
});