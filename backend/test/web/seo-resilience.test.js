const request = require('supertest');
const app = require('../../app');
const productService = require('../../services/product.service');
const authService = require('../../services/auth.service');

const {
  getSafeRedirectUrl,
  withLocale
} = require('../../utils/webUrls');

afterEach(() => jest.restoreAllMocks());

describe('URLs SSR seguras', () => {
  test.each([
    'https://example.com',
    '//example.com',
    '/\\example.com',
    '/a/..//example.com',
    'javascript:alert(1)',
    null
  ])('rechaza una redireccion no segura: %s', (url) => {
    expect(getSafeRedirectUrl(url)).toBe('/');
  });

  test('permite rutas internas con parametros', () => {
    expect(
      getSafeRedirectUrl('/products?q=Runner')
    ).toBe('/products?q=Runner');
  });

  test('cambia idioma conservando filtros y pagina', () => {
    expect(
      withLocale('/products?q=Runner&category=1&page=2&lang=es', 'en')
    ).toBe('/products?q=Runner&category=1&page=2&lang=en');
  });
});

describe('Internacionalizacion SSR', () => {
  test.each(['es', 'en'])(
    'conserva el idioma en la navegacion: %s',
    async (lang) => {
      jest.spyOn(productService, 'listFeatured')
        .mockResolvedValue([]);

      const res = await request(app).get(`/?lang=${lang}`);

      expect(res.status).toBe(200);
      expect(res.text).toContain(`href="/products?lang=${lang}"`);
      expect(res.text).toContain(`href="/login?lang=${lang}"`);
      expect(res.text).not.toContain('auth.login</');
      expect(res.text).not.toContain('nav.admin</');
    }
  );

  test('cambiar idioma conserva los filtros del catalogo', async () => {
    jest.spyOn(productService, 'listActive').mockResolvedValue({
      products: [],
      pagination: {
        page: 2,
        pageSize: 12,
        total: 24,
        totalPages: 2
      }
    });

    jest.spyOn(productService, 'listCategories')
      .mockResolvedValue([1]);

    const res = await request(app)
      .get('/products?q=Runner&category=1&page=2&lang=es');

    expect(res.status).toBe(200);

    expect(res.text).toContain(
      'href="/products?q=Runner&amp;category=1&amp;page=2&amp;lang=en"'
    );
  });

  test('el formulario de login conserva el idioma', async () => {
    const res = await request(app).get('/login?lang=en');

    expect(res.status).toBe(200);
    expect(res.text).toContain('action="/login?lang=en"');
    expect(res.text).toContain('Back to store');
  });

  test('login conserva el idioma y la ruta de destino', async () => {
    jest.spyOn(authService, 'authenticateCredentials')
      .mockResolvedValue({ token: 'test-token' });

    const res = await request(app)
      .post('/login?lang=es')
      .type('form')
      .send({
        email: 'test@example.com',
        password: 'test-password',
        redirectTo: '/products?q=Runner'
      });

    expect(res.status).toBe(302);
    expect(res.headers.location)
      .toBe('/products?q=Runner&lang=es');
  });

  test('login rechaza redireccion externa', async () => {
    jest.spyOn(authService, 'authenticateCredentials')
      .mockResolvedValue({ token: 'test-token' });

    const res = await request(app)
      .post('/login?lang=es')
      .type('form')
      .send({
        email: 'test@example.com',
        password: 'test-password',
        redirectTo: '/\\example.com'
      });

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/?lang=es');
  });

  test.each(['es', 'en'])(
    'logout conserva el idioma: %s',
    async (lang) => {
      const res = await request(app)
        .post(`/logout?lang=${lang}`);

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe(`/?lang=${lang}`);
    }
  );
});

describe('Navegacion sin JavaScript', () => {
  test.each(['es', 'en'])(
    'el menu permanece disponible: %s',
    async (lang) => {
      jest.spyOn(productService, 'listFeatured')
        .mockResolvedValue([]);

      const res = await request(app).get(`/?lang=${lang}`);

      expect(res.status).toBe(200);
      expect(res.text).toContain('id="storeNav"');
      expect(res.text).not.toContain('data-bs-target="#storeNav"');

      const menu = res.text.match(/<div\b[^>]*id="storeNav"[^>]*>/);

      expect(menu).not.toBeNull();

      const classes = menu[0].match(/class="([^"]*)"/);

      expect(classes).not.toBeNull();
      expect(classes[1].split(/\s+/)).not.toContain('collapse');

      expect(res.text).toContain(`href="/products?lang=${lang}"`);
      expect(res.text).toContain(`href="/login?lang=${lang}"`);
    }
  );
});
