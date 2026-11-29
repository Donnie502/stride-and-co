const request = require('supertest');
const app = require('../../app');
const productService = require('../../services/product.service');
const { User } = require('../../models/sql');
const jwt = require('jsonwebtoken');
const { secret, issuer, audience } = require('../../config/jwt');

// 1. Mock de la capa de servicio de productos
jest.mock('../../services/product.service');

// 2. Mock del motor de control de acceso (simula permisos sin consultar BD)
jest.mock('../../services/accessControl', () => ({
  initAccessControl: jest.fn().mockResolvedValue(),
  checkPermission: jest.fn(({ roleId, resource, action }) => {
    // Rol 1 (Administrador): Permiso total
    if (Number(roleId) === 1) {
      return { granted: true };
    }
    // Rol 2 (Ventas): Tiene lectura y actualización, pero NO eliminación (delete)
    if (Number(roleId) === 2) {
      if (resource === 'products' && (action === 'read' || action === 'update')) {
        return { granted: true };
      }
      return { granted: false };
    }
    return { granted: false };
  })
}));

describe('Pruebas SSR — F8: Administración de Productos', () => {
  const adminToken = jwt.sign({ sub: '1' }, secret, {
    expiresIn: '1h',
    issuer,
    audience,
    algorithm: 'HS256'
  });

  const userVentasToken = jwt.sign({ sub: '2' }, secret, {
    expiresIn: '1h',
    issuer,
    audience,
    algorithm: 'HS256'
  });

  const sampleProducts = [
    { id: 1, name: 'Stride Runner X', brand: 'Stride-Co', category_id: 1, price: 1899.00, active: true }
  ];

  const mockAdminUser = {
    id: 1,
    role_id: 1,
    roleId: 1,
    email: 'admin@stride-co.mx',
    active: true
  };

  const mockVentasUser = {
    id: 2,
    role_id: 2,
    roleId: 2,
    email: 'ventas@stride-co.mx',
    active: true
  };

  beforeEach(() => {
    jest.clearAllMocks();

    // Mock de búsqueda de usuario en la base de datos
    jest.spyOn(User, 'findByPk').mockImplementation(async (id) => {
      return String(id) === '2' ? mockVentasUser : mockAdminUser;
    });
  });

  describe('GET /admin/products (Listado & Autenticación & i18n)', () => {
    it('debe redirigir (302) a /login si no existe sesión', async () => {
      const res = await request(app).get('/admin/products');
      expect(res.status).toBe(302);
      expect(res.headers.location).toContain('/login');
    });

    it('debe responder 200 y renderizar el listado en español por defecto si es administrador', async () => {
      productService.findAll.mockResolvedValue(sampleProducts);

      const res = await request(app)
        .get('/admin/products?lang=es')
        .set('Cookie', [`access_token=${adminToken}`, 'lang=es']);

      expect(res.status).toBe(200);
      expect(res.text).toContain('Stride Runner X');
    });

    it('debe responder 200 y cambiar los encabezados a inglés al enviar ?lang=en', async () => {
      productService.findAll.mockResolvedValue(sampleProducts);

      const res = await request(app)
        .get('/admin/products?lang=en')
        .set('Cookie', [`access_token=${adminToken}`]);

      expect(res.status).toBe(200);
      expect(res.text).toContain('Product Administration');
    });
  });

  describe('GET /admin/products/new (Formulario de creación)', () => {
    it('debe responder 200 y renderizar el formulario de creación', async () => {
      const res = await request(app)
        .get('/admin/products/new?lang=es')
        .set('Cookie', [`access_token=${adminToken}`, 'lang=es']);

      expect(res.status).toBe(200);
      expect(res.text).toMatch(/Nuevo producto|New product/);
    });
  });

  describe('POST /admin/products (Creación de producto & Validación PRG)', () => {
    it('debe responder 400 y conservar datos si falla la validación', async () => {
      const res = await request(app)
        .post('/admin/products')
        .set('Cookie', [`access_token=${adminToken}`])
        .send({ name: '', price: '-50', brand: 'Stride-Co' });

      expect(res.status).toBe(400);
      expect(res.text).toContain('is-invalid');
      expect(res.text).toContain('Stride-Co');
    });

    it('debe crear el producto y redirigir con 302 PRG (?success=created)', async () => {
      productService.create.mockResolvedValue({ id: 2, name: 'Velocity Pro' });

      const res = await request(app)
        .post('/admin/products')
        .set('Cookie', [`access_token=${adminToken}`])
        .send({ name: 'Velocity Pro', price: '2199.00', category_id: 2, brand: 'Stride-Co', active: 'on' });

      expect(res.status).toBe(302);
      expect(res.headers.location).toContain('/admin/products?success=created');
    });
  });

  describe('Acceso Denegado (RBAC 403)', () => {
    it('debe responder 403 al intentar acceder al formulario de creación sin permiso administrativo', async () => {
      const res = await request(app)
        .get('/admin/products/new')
        .set('Cookie', [`access_token=${userVentasToken}`]);

      expect(res.status).toBe(403);
      expect(res.text).toContain('403');
    });
  });

  describe('GET /admin/products/:id/edit (Edición & 404)', () => {
    it('debe responder 404 si el producto no existe', async () => {
      productService.findById.mockResolvedValue(null);

      const res = await request(app)
        .get('/admin/products/999/edit')
        .set('Cookie', [`access_token=${adminToken}`]);

      expect(res.status).toBe(404);
      expect(res.text).toContain('404');
    });

    it('debe responder 200 y renderizar los datos del producto a editar', async () => {
      productService.findById.mockResolvedValue(sampleProducts[0]);

      const res = await request(app)
        .get('/admin/products/1/edit')
        .set('Cookie', [`access_token=${adminToken}`]);

      expect(res.status).toBe(200);
      expect(res.text).toContain('Stride Runner X');
    });
  });

  describe('POST /admin/products/:id (Actualización de producto)', () => {
    it('debe responder 400 si se envía un nombre como arreglo o precio con solo espacios', async () => {
      productService.findById.mockResolvedValue(sampleProducts[0]);

      const res = await request(app)
        .post('/admin/products/1')
        .set('Cookie', [`access_token=${adminToken}`])
        .send({ name: ['NombreArreglo'], price: '   ', brand: 'Stride-Co' });

      expect(res.status).toBe(400);
      expect(res.text).toContain('is-invalid');
    });

    it('debe responder 400 si un usuario sin permiso delete intenta modificar el estado de activación (active)', async () => {
      productService.findById.mockResolvedValue(sampleProducts[0]); // active: true

      const res = await request(app)
        .post('/admin/products/1')
        .set('Cookie', [`access_token=${userVentasToken}`]) // Rol 2: tiene update pero NO delete
        .send({ name: 'Stride Runner X', price: '1899.00', active: 'false' });

      expect(res.status).toBe(400);
      expect(res.text).toMatch(
        /No tienes permiso para cambiar el estado|You do not have permission to change the product active status/i
      );
    });

    it('debe actualizar el producto correctamente y redirigir con 302 PRG (?success=updated)', async () => {
      productService.findById.mockResolvedValue(sampleProducts[0]);
      productService.update.mockResolvedValue({ ...sampleProducts[0], name: 'Nombre Actualizado' });

      const res = await request(app)
        .post('/admin/products/1')
        .set('Cookie', [`access_token=${adminToken}`])
        .send({ name: 'Nombre Actualizado', price: '1999.00', category_id: 2, brand: 'Stride-Co', active: 'on' });

      expect(res.status).toBe(302);
      expect(res.headers.location).toContain('/admin/products?success=updated');
      expect(productService.update).toHaveBeenCalledWith('1', expect.objectContaining({
        name: 'Nombre Actualizado'
      }));
    });
  });

  describe('POST /admin/products/:id/delete (Desactivación/Activación)', () => {
    it('debe actualizar el estado y redirigir con 302 PRG (?success=statusChanged)', async () => {
      productService.toggleActive.mockResolvedValue({ ...sampleProducts[0], active: false });

      const res = await request(app)
        .post('/admin/products/1/delete')
        .set('Cookie', [`access_token=${adminToken}`]);

      expect(res.status).toBe(302);
      expect(res.headers.location).toContain('/admin/products?success=statusChanged');
    });
  });
});