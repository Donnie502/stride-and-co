const request = require('supertest');
const app = require('../../app');
const indexWebRouter = require('../../routes/web/index');
const jwt = require('jsonwebtoken');
const createError = require('http-errors');
const { secret, issuer, audience } = require('../../config/jwt');
const { authenticate } = require('../../middlewares/authenticate');
const { authorize } = require('../../middlewares/authorize');
const { initAccessControl } = require('../../services/accessControl');

// Registrar rutas sintéticas en indexWebRouter para evaluarse antes del middleware 404 de app.js
indexWebRouter.get(
  '/test-protected',
  authenticate,
  authorize('products', 'read', 'any'),
  (req, res) => res.status(200).send('OK')
);

indexWebRouter.get('/test-400', (req, res, next) => {
  next(createError(400, 'Datos de prueba inválidos'));
});

indexWebRouter.get(
  '/test-403',
  authenticate,
  authorize('unauthorized_resource', 'delete', 'any'),
  (req, res) => res.status(200).send('OK')
);

describe('Pruebas de Autenticación Híbrida y RBAC SSR (Apartado 4.11)', () => {
  beforeAll(async () => {
    await initAccessControl();
  });

  const validToken = jwt.sign({ sub: '1' }, secret, {
    expiresIn: '1h',
    issuer,
    audience,
    algorithm: 'HS256'
  });

  describe('1. Validación estricta de encabezado Authorization', () => {
    it('debe responder 401 si el token no incluye el prefijo Bearer', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', validToken);

      expect(res.status).toBe(401);
    });

    it('debe responder 200 si incluye el prefijo correcto Bearer <token>', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${validToken}`);

      expect(res.status).toBe(200);
    });
  });

  describe('2. Autenticación mediante Cookie access_token', () => {
    it('debe autenticar exitosamente la petición usando la cookie access_token', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Cookie', [`access_token=${validToken}`]);

      expect(res.status).toBe(200);
    });
  });

  describe('3. Redirección y vistas de error SSR (400, 401, 403)', () => {
    it('debe redirigir (302) a /login al intentar acceder a rutas sin sesión', async () => {
      const res = await request(app).get('/test-protected');
      expect(res.status).toBe(302);
      expect(res.headers.location).toContain('/login');
    });

    it('debe responder 400 con la alerta de error al fallar la validación del formulario de login', async () => {
      const res = await request(app)
        .post('/login')
        .send({ email: 'email_invalido' });

      expect(res.status).toBe(400);
      expect(res.text).toContain('alert-danger');
    });

    it('debe responder 400 y renderizar la plantilla errors/400 ante un error 400 en rutas web', async () => {
      const res = await request(app).get('/test-400');
      expect(res.status).toBe(400);
      expect(res.text).toContain('400');
    });

    it('debe responder 403 y renderizar la plantilla errors/403 si el usuario no tiene permisos', async () => {
      const res = await request(app)
        .get('/test-403')
        .set('Cookie', [`access_token=${validToken}`]);

      expect(res.status).toBe(403);
      expect(res.text).toContain('403');
    });
  });
});