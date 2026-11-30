const request = require('supertest');
jest.mock('../../services/accessControl', () => ({
  ...jest.requireActual('../../services/accessControl'),
  checkPermission: jest.fn(({ roleId, resource, action, possession }) => ({
    granted: roleId === 3 &&
      action === 'read' &&
      possession === 'any' &&
      ['products', 'orders'].includes(resource)
  }))
}));

const app = require('../../app');
const productService = require('../../services/product.service');
const authService = require('../../services/auth.service');

const {
  getSafeRedirectUrl,
  withLocale,
  getSeoLinks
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

describe('Metadatos SEO', () => {
  function translations(lang) {
    return lang === 'es'
      ? require('../../locales/es.json')
      : require('../../locales/en.json');
  }

  function checkMetadata(html, title, description) {
    expect(html).toContain(
      `<title>${title} | Stride-Co</title>`
    );

    expect(html).toContain(
      `<meta name="description" content="${description}">`
    );

    expect(html).toContain(
      `<meta property="og:title" content="${title} | Stride-Co">`
    );

    expect(html).toContain(
      `<meta property="og:description" content="${description}">`
    );

    expect(
      html.match(/<title>/g)
    ).toHaveLength(1);

    expect(
      html.match(/<meta name="description"/g)
    ).toHaveLength(1);
  }

  test.each(['es', 'en'])(
    'inicio tiene metadatos propios: %s',
    async (lang) => {
      jest.spyOn(productService, 'listFeatured')
        .mockResolvedValue([]);

      const res = await request(app).get(`/?lang=${lang}`);
      const messages = translations(lang);

      expect(res.status).toBe(200);

      checkMetadata(
        res.text,
        messages.store.home.title,
        messages.store.home.metaDescription
      );

      expect(res.text).not.toContain('noindex');
    }
  );

  test.each(['es', 'en'])(
    'catalogo tiene metadatos propios: %s',
    async (lang) => {
      jest.spyOn(productService, 'listActive')
        .mockResolvedValue({
          products: [],
          pagination: {
            page: 1,
            pageSize: 12,
            total: 0,
            totalPages: 0
          }
        });

      jest.spyOn(productService, 'listCategories')
        .mockResolvedValue([]);

      const res = await request(app)
        .get(`/products?lang=${lang}`);

      const messages = translations(lang);

      expect(res.status).toBe(200);

      checkMetadata(
        res.text,
        messages.store.catalog.title,
        messages.store.catalog.metaDescription
      );

      expect(res.text).not.toContain('noindex');
    }
  );

  test.each(['es', 'en'])(
    'login tiene metadatos traducidos y noindex: %s',
    async (lang) => {
      const res = await request(app)
        .get(`/login?lang=${lang}`);

      const messages = translations(lang);

      expect(res.status).toBe(200);

      checkMetadata(
        res.text,
        messages.auth.loginTitle,
        messages.auth.loginMetaDescription
      );

      expect(res.text).toContain(
        '<meta name="robots" content="noindex, follow">'
      );
    }
  );

  test.each(['es', 'en'])(
    'login invalido conserva sus metadatos: %s',
    async (lang) => {
      const error = new Error('invalidCredentials');
      error.status = 401;

      jest.spyOn(authService, 'authenticateCredentials')
        .mockRejectedValue(error);

      const res = await request(app)
        .post(`/login?lang=${lang}`)
        .type('form')
        .send({
          email: 'test@example.com',
          password: 'invalid-test-password'
        });

      const messages = translations(lang);

      expect(res.status).toBe(400);

      checkMetadata(
        res.text,
        messages.auth.loginTitle,
        messages.auth.loginMetaDescription
      );

      expect(res.text).not.toContain('invalid-test-password');
    }
  );
});

describe('Resiliencia de navegacion', () => {
  test.each(['es', 'en'])(
    'oculta enlaces a funciones pendientes: %s',
    async (lang) => {
      jest.spyOn(productService, 'listFeatured')
        .mockResolvedValue([]);

      const res = await request(app).get(`/?lang=${lang}`);

      expect(res.status).toBe(200);

      expect(res.text).toContain(`href="/cart?lang=${lang}"`);

      expect(res.text).not.toMatch(
        /href="\/(?:my\/orders|admin)(?:[/?"]|$)/
      );

      expect(res.text).toContain(
        `href="/products?lang=${lang}"`
      );

      expect(res.text).toContain(
        `href="/login?lang=${lang}"`
      );
    }
  );

  test.each(['es', 'en'])(
    'la navegacion autenticada no tiene enlaces pendientes: %s',
    async (lang) => {
      const jwt = require('jsonwebtoken');
      const { User } = require('../../models/sql');

      const {
        secret,
        issuer,
        audience
      } = require('../../config/jwt');

      jest.spyOn(User, 'findByPk').mockResolvedValue({
        id: 1,
        active: true,
        role_id: 3,
        email: 'test@example.com'
      });

      jest.spyOn(productService, 'listFeatured')
        .mockResolvedValue([]);

      const token = jwt.sign({ sub: '1' }, secret, {
        algorithm: 'HS256',
        issuer,
        audience,
        expiresIn: '1h'
      });

      const res = await request(app)
        .get(`/?lang=${lang}`)
        .set('Cookie', [`access_token=${token}`]);

      expect(res.status).toBe(200);

      expect(res.text).toContain(
        `href="/admin?lang=${lang}"`
      );

      expect(res.text).toContain(
        `action="/logout?lang=${lang}"`
      );

      expect(res.text).toContain(`href="/cart?lang=${lang}"`);

      expect(res.text).not.toMatch(
        /href="\/(?:my\/orders)(?:[/?"]|$)/
      );
    }
  );

  test.each(['test', 'production'])(
    'la vista temporal no esta disponible en %s',
    async (env) => {
      const previousEnv = app.get('env');

      try {
        app.set('env', env);

        const res = await request(app)
          .get('/dev/store?lang=es');

        expect(res.status).toBe(404);
      } finally {
        app.set('env', previousEnv);
      }
    }
  );
});


describe('Canonical y hreflang', () => {
  const site = 'https://stride.example.com';
  let previousSite;

  beforeEach(() => {
    previousSite = process.env.PUBLIC_SITE_URL;
    process.env.PUBLIC_SITE_URL = site;
  });

  afterEach(() => {
    if (previousSite === undefined) delete process.env.PUBLIC_SITE_URL;
    else process.env.PUBLIC_SITE_URL = previousSite;
  });

  test.each(['es', 'en'])('inicio emite enlaces para %s', async (lang) => {
    jest.spyOn(productService, 'listFeatured').mockResolvedValue([]);
    const res = await request(app).get(`/?lang=${lang}`).set('Host', 'untrusted.example');
    expect(res.status).toBe(200);
    expect(res.text).toContain(`<link rel="canonical" href="${site}/?lang=${lang}">`);
    expect(res.text).toContain(`<link rel="alternate" hreflang="es" href="${site}/?lang=es">`);
    expect(res.text).toContain(`<link rel="alternate" hreflang="en" href="${site}/?lang=en">`);
    expect(res.text).toContain(`<link rel="alternate" hreflang="x-default" href="${site}/?lang=en">`);
    expect(res.text.match(/rel="canonical"/g)).toHaveLength(1);
    expect(res.text).not.toContain('untrusted.example');
  });

  test('catalogo conserva filtros y pagina sin parametros de rastreo', async () => {
    jest.spyOn(productService, 'listActive').mockResolvedValue({
      products: [], pagination: { page: 2, pageSize: 12, total: 24, totalPages: 2 }
    });
    jest.spyOn(productService, 'listCategories').mockResolvedValue([1]);
    const res = await request(app)
      .get('/products?q=Runner&category=1&page=2&lang=es&utm_source=test');
    expect(res.status).toBe(200);
    expect(res.text).toContain(`rel="canonical" href="${site}/products?lang=es&amp;q=Runner&amp;category=1&amp;page=2"`);
    expect(res.text).toContain(`hreflang="en" href="${site}/products?lang=en&amp;q=Runner&amp;category=1&amp;page=2"`);
  });

  test.each(['/login?lang=es', '/no-existe', '/products?page=0'])(
    'no publica enlaces SEO en %s', async (path) => {
      const res = await request(app).get(path);
      expect(res.text).not.toMatch(/rel="canonical"|hreflang=/);
    }
  );

  test('omite etiquetas sin origen configurado', async () => {
    delete process.env.PUBLIC_SITE_URL;
    jest.spyOn(productService, 'listFeatured').mockResolvedValue([]);
    const res = await request(app).get('/?lang=en');
    expect(res.status).toBe(200);
    expect(res.text).not.toMatch(/rel="canonical"|hreflang=/);
  });

  test.each(['javascript:alert(1)', 'https://user:pass@site.example', 'https://site.example/path'])(
    'rechaza origen no valido: %s', (origin) => {
      expect(getSeoLinks('/', 'en', origin)).toBeNull();
    }
  );

  test('normaliza pagina inicial y elimina fragmentos y parametros ajenos', () => {
    expect(getSeoLinks('/products?page=1&lang=es&ref=test#top', 'es', site)).toEqual({
      canonical: `${site}/products?lang=es`,
      es: `${site}/products?lang=es`,
      en: `${site}/products?lang=en`
    });
  });
});

describe('Correo demo por entorno', () => {
  test.each(['development', 'test', 'production'])('GET login en %s', async (env) => {
    const previousEnv = app.get('env');
    try {
      app.set('env', env);
      const res = await request(app).get('/login?lang=en');
      expect(res.status).toBe(200);
      const input = res.text.match(/<input\b[^>]*id="loginEmail"[^>]*>/);
      expect(input).not.toBeNull();
      if (env === 'development') {
        expect(input[0]).toContain('value="admin@demo.stride.example"');
      } else {
        expect(res.text).not.toContain('admin@demo.stride.example');
        expect(res.text).not.toContain('DemoAdmin2026!');
      }
    } finally {
      app.set('env', previousEnv);
    }
  });

  test('login invalido en produccion conserva el correo enviado', async () => {
    const previousEnv = app.get('env');
    try {
      app.set('env', 'production');
      const error = new Error('invalidCredentials');
      error.status = 401;
      jest.spyOn(authService, 'authenticateCredentials').mockRejectedValue(error);
      const res = await request(app).post('/login?lang=en').type('form')
        .send({ email: 'test@example.com', password: 'invalid-password' });
      expect(res.status).toBe(400);
      expect(res.text).toContain('value="test@example.com"');
      expect(res.text).not.toContain('admin@demo.stride.example');
      expect(res.text).not.toContain('invalid-password');
    } finally {
      app.set('env', previousEnv);
    }
  });
});

describe('Integracion final SSR', () => {
  const site = 'https://stride.example.com';

  test.each(['es', 'en'])(
    'SEO del detalle de producto: %s',
    (lang) => {
      expect(
        getSeoLinks('/products/12?utm_source=test', lang, site)
      ).toEqual({
        canonical: `${site}/products/12?lang=${lang}`,
        es: `${site}/products/12?lang=es`,
        en: `${site}/products/12?lang=en`
      });
    }
  );

  test.each([
    '/products/0',
    '/products/-1',
    '/products/abc',
    '/products/01',
    '/products/2147483648',
    '/admin/products/1',
    '/cart',
    '/my/orders'
  ])('no genera SEO para %s', (url) => {
    expect(getSeoLinks(url, 'es', site)).toBeNull();
  });

  test.each([
    [true, true, true],
    [true, false, false],
    [false, true, false],
    [false, false, false]
  ])(
    'navegacion administrativa: productos=%s pedidos=%s',
    (products, orders, visible) => {
      const pug = require('pug');
      const path = require('path');
      const viewLocals = require('../../middlewares/viewLocals');

      const req = {
        originalUrl: '/?lang=es',
        query: { lang: 'es' },
        getLocale: () => 'es'
      };

      const res = {
        statusCode: 200,
        locals: {
          currentUser: { id: 1 },
          can: (resource, action, possession) =>
            action === 'read' && possession === 'any' &&
            ((resource === 'products' && products) ||
             (resource === 'orders' && orders))
        }
      };

      viewLocals(req, res, () => {});

      const html = pug.renderFile(
        path.join(__dirname, '../../views/layouts/store.pug'),
        {
          ...res.locals,
          __: (key) => key
        }
      );

      expect(html.includes('href="/admin?lang=es"')).toBe(visible);
      expect(html).toContain('href="/cart?lang=es"');
      expect(html).not.toContain('href="/my/orders?');
    }
  );
});

describe('Internacionalizacion final SSR', () => {
  test.each(['es', 'en'])(
    'redireccion al login conserva idioma: %s',
    async (lang) => {
      const res = await request(app)
        .get(`/admin?lang=${lang}`);

      expect(res.status).toBe(302);

      const url = new URL(
        res.headers.location,
        'http://localhost'
      );

      expect(url.pathname).toBe('/login');
      expect(url.searchParams.get('lang')).toBe(lang);
      expect(url.searchParams.get('redirectTo'))
        .toBe(`/admin?lang=${lang}`);
    }
  );

  test.each([
    [400, '/products?page=0&lang=es', 'es'],
    [400, '/products?page=0&lang=en', 'en'],
    [404, '/pagina-inexistente?lang=es', 'es'],
    [404, '/pagina-inexistente?lang=en', 'en']
  ])(
    'error %s conserva idioma en boton de regreso: %s',
    async (status, url, lang) => {
      const res = await request(app).get(url);

      expect(res.status).toBe(status);

      const button = res.text.match(
        /<a\b[^>]*class="btn btn-dark mt-2"[^>]*>/
      );

      expect(button).not.toBeNull();
      expect(button[0])
        .toContain(`href="/?lang=${lang}"`);
    }
  );

  test.each(['es', 'en'])(
    'funciones de formato disponibles en Pug: %s',
    (lang) => {
      const viewLocals = require('../../middlewares/viewLocals');
      const format = require('../../utils/format');

      const req = {
        originalUrl: '/',
        query: {},
        getLocale: () => lang
      };

      const res = { locals: {} };
      const date = '2026-11-29T18:00:00Z';

      viewLocals(req, res, () => {});

      expect(res.locals.formatMoney('1299.99'))
        .toBe(format.formatMoney('1299.99', lang));

      expect(res.locals.formatCents(129999))
        .toBe(format.formatCents(129999, lang));

      expect(res.locals.formatDate(date))
        .toBe(format.formatDate(date, lang));

      expect(res.locals.formatDateTime(date))
        .toBe(format.formatDateTime(date, lang));
    }
  );
});
