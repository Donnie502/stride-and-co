const request = require('supertest');
const app = require('../../app');
const productService = require('../../services/product.service');
const { User } = require('../../models/sql');
const jwt = require('jsonwebtoken');
const { secret, issuer, audience } = require('../../config/jwt');

// 1. Mock de la capa de servicio de productos
jest.mock('../../services/product.service');

// 2. Mock del motor de control de acceso (evita consultas a BD en initAccessControl)
jest.mock('../../services/accessControl', () => ({
  initAccessControl: jest.fn().mockResolvedValue(),
  checkPermission: jest.fn(({ roleId, resource, action }) => {
    // Rol 1 (Administrador): Permiso total
    if (Number(roleId) === 1) {
      return { granted: true };
    }
    // Rol 2 (Ventas): Solo lectura de productos
    if (Number(roleId) === 2) {
      if (resource === 'products' && action === 'read') {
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

  describe('GET /admin/products (Listado)', () => {
    it('debe redirigir (302) a /login si no existe sesión', async () => {
      const res = await request(app).get('/admin/products');
      expect(res.status).toBe(302);
      expect(res.headers.location).toContain('/login');
    });

    it('debe responder 200 y renderizar el listado si es administrador', async () => {
      productService.findAll.mockResolvedValue(sampleProducts);

      const res = await request(app)
        .get('/admin/products')
        .set('Cookie', [`access_token=${adminToken}`]);

      expect(res.status).toBe(200);
      expect(res.text).toContain('Stride Runner X');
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

    it('debe actualizar el producto correctamente y redirigir con 302 PRG (?success=updated)', async () => {
      productService.findById.mockResolvedValue(sampleProducts[0]);
      productService.update.mockResolvedValue({ ...sampleProducts[0], name: 'Nombre Actualizado' });

      const res = await request(app)
        .post('/admin/products/1')
        .set('Cookie', [`access_token=${adminToken}`])
        .send({ name: 'Nombre Actualizado', price: '1999.00', category_id: 2, brand: 'Stride-Co', active: 'on' });

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/admin/products?success=updated');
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
      expect(res.headers.location).toBe('/admin/products?success=statusChanged');
    });
  });
});