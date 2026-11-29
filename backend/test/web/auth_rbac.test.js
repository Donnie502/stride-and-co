const request = require('supertest');
const jwt = require('jsonwebtoken');

// 1. Mocks de modelos y servicios
jest.mock('../../models/sql', () => ({
  User: {
    findByPk: jest.fn()
  }
}));

jest.mock('../../services/accessControl', () => {
  const actual = jest.requireActual('../../services/accessControl');
  return {
    ...actual,
    checkPermission: jest.fn()
  };
});

const { User } = require('../../models/sql');
const { checkPermission } = require('../../services/accessControl');

// 2. Importar middlewares e inyectar la ruta de prueba EN EL ROUTER WEB antes de cargar app
const { authenticate } = require('../../middlewares/authenticate');
const { authorize } = require('../../middlewares/authorize');
const indexWebRouter = require('../../routes/web/index');

indexWebRouter.get(
  '/test-protected-route',
  authenticate,
  authorize('products', 'read', 'any'),
  (req, res) => {
    res.send('ok');
  }
);

// 3. Cargar la aplicación Express ya configurada
const app = require('../../app');
const { secret, issuer, audience } = require('../../config/jwt');

describe('Pruebas de Autenticación Híbrida y RBAC SSR con Mocks (Apartado 4.11)', () => {
  const validToken = jwt.sign({ sub: '1' }, secret, {
    expiresIn: '1h',
    issuer,
    audience,
    algorithm: 'HS256'
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('1. Validación del encabezado Authorization', () => {
    it('debe responder 401 si el token no incluye el esquema Bearer', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', validToken);

      expect(res.status).toBe(401);
    });

    it('debe aceptar el encabezado con "Bearer" o "bearer" en minúsculas', async () => {
      User.findByPk.mockResolvedValue({ id: 1, email: 'admin@demo.stride.example', active: true, role_id: 1 });

      const resUpper = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${validToken}`);
      expect(resUpper.status).toBe(200);

      const resLower = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `bearer ${validToken}`);
      expect(resLower.status).toBe(200);
    });
  });

  describe('2. Autenticación mediante Cookie access_token', () => {
    it('debe autenticar exitosamente usando la cookie access_token', async () => {
      User.findByPk.mockResolvedValue({ id: 1, email: 'admin@demo.stride.example', active: true, role_id: 1 });

      const res = await request(app)
        .get('/api/auth/me')
        .set('Cookie', [`access_token=${validToken}`]);

      expect(res.status).toBe(200);
    });
  });

  describe('3. Redirección y vistas de error SSR', () => {
    it('debe redirigir (302) a /login al intentar acceder a rutas web sin sesión', async () => {
      const res = await request(app).get('/test-protected-route');
      expect(res.status).toBe(302);
      expect(res.headers.location).toContain('/login');
    });

    it('debe responder 400 y renderizar la alerta de error ante datos de login inválidos', async () => {
      const res = await request(app)
        .post('/login')
        .send({ email: 'email_invalido' });

      expect(res.status).toBe(400);
      expect(res.text).toContain('alert-danger');
    });

    it('debe responder 403 con la vista de error al no contar con permisos RBAC', async () => {
      User.findByPk.mockResolvedValue({ id: 2, email: 'user@stride.example', active: true, role_id: 2 });
      checkPermission.mockReturnValue({ granted: false, role: 'user' });

      const res = await request(app)
        .get('/test-protected-route')
        .set('Cookie', [`access_token=${validToken}`]);

      expect(res.status).toBe(403);
      expect(res.text).toContain('403');
    });
  });
});