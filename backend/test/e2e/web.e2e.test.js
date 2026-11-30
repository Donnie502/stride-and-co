const request = require('supertest');
const config = require('config');

const baseUrl = config.get('e2e.baseUrl');

describe('Flujo de autenticación web SSR (E2E)', () => {
  test('inicia sesión, accede al panel, cierra sesión y protege la ruta', async () => {
    const agent = request.agent(baseUrl);

    // Comprobar acceso sin sesión
    const unauthorized = await agent
      .get('/admin?lang=es')
      .expect(302);

    expect(unauthorized.headers.location).toMatch(/^\/login/);

    // Iniciar sesión y conservar la cookie
    const login = await agent
      .post('/login?lang=es')
      .type('form')
      .send({
        email: 'admin@demo.stride.example',
        password: 'DemoAdmin2026!',
        redirectTo: '/admin'
      })
      .expect(302);

    expect(login.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^access_token=.*HttpOnly/i)
      ])
    );

    // Acceder a una página protegida
    const dashboard = await agent
      .get('/admin?lang=es')
      .expect('Content-Type', /html/)
      .expect(200);

    expect(dashboard.text).toContain('Dashboard');
    expect(dashboard.text).toContain('Pedidos recientes');
    expect(dashboard.text).not.toContain('password_hash');
    expect(dashboard.text).not.toContain('salt_key');

    // Cerrar sesión
    await agent
      .post('/logout?lang=es')
      .expect(302);

    // Comprobar que la sesión ya no permite acceder
    const protectedPage = await agent
      .get('/admin?lang=es')
      .expect(302);

    expect(protectedPage.headers.location).toMatch(/^\/login/);
  });
});
