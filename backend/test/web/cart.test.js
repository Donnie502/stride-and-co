const request = require('supertest');
const app = require('../../app');
const { ProductVariant } = require('../../models/sql');
const productService = require('../../services/product.service');

function variant({ stock = 8, reserved = 1, active = true, name = 'Stride Test' } = {}) {
  return {
    id: 10, sku: 'SKU-10', size: '27', color: 'Black', active,
    product: { id: 1, name, price: '1299.99', active: true },
    inventory: { stock, reserved }
  };
}

function cookie(lines) {
  return 'cart=' + encodeURIComponent(JSON.stringify(lines));
}

function cartCookie(res) {
  return (res.headers['set-cookie'] || []).find(value => value.startsWith('cart='));
}

function expectRedirect(res, notice, lang) {
  expect(res.status).toBe(302);
  const url = new URL(res.headers.location, 'http://localhost');
  expect(url.pathname).toBe('/cart');
  expect(url.searchParams.get('notice')).toBe(notice);
  expect(url.searchParams.get('lang')).toBe(lang);
}

function post(agent, path, body = {}) {
  return agent.post(path).type('form').send(body);
}

describe('F4 - Bolsa SSR', () => {
  beforeEach(() => {
    jest.spyOn(ProductVariant, 'findAll').mockResolvedValue([variant()]);
    jest.spyOn(productService, 'listFeatured').mockResolvedValue([]);
  });

  afterEach(() => jest.restoreAllMocks());

  test.each([['es', 'Tu bolsa está vacía'], ['en', 'Your bag is empty']])(
    'bolsa publica, vacia y traducida: %s', async (lang, message) => {
      const res = await request(app).get(`/cart?lang=${lang}`);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/html/);
      expect(res.headers['cache-control']).toContain('no-store');
      expect(res.text).toContain(message);
      expect(res.text).toContain(`href="/cart?lang=${lang}"`);
      expect(res.text).toContain('name="robots" content="noindex, follow"');
      expect(res.text).not.toContain('rel="canonical"');
      expect(ProductVariant.findAll).not.toHaveBeenCalled();
    }
  );

  test.each(['es', 'en'])('agrega, persiste cookie y muestra datos SSR: %s', async lang => {
    const agent = request.agent(app);
    const res = await post(agent, `/cart/items?lang=${lang}`, { variantId: 10, quantity: 2, price: 1 });
    expectRedirect(res, 'added', lang);
    const setCookie = cartCookie(res);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Path=/');
    expect(setCookie).toContain('Max-Age=604800');
    expect(JSON.parse(decodeURIComponent(setCookie.split(';')[0].slice(5))))
      .toEqual([{ variantId: 10, quantity: 2 }]);
    const bag = await agent.get(res.headers.location);
    expect(bag.status).toBe(200);
    expect(bag.text).toContain('Stride Test');
    expect(bag.text).toContain('SKU-10');
    expect(bag.text).toContain('2,599.98');
    expect(bag.text).toContain(`action="/cart/items/10?lang=${lang}"`);
    expect(bag.text).toContain(`action="/cart/items/10/delete?lang=${lang}"`);
    const home = await agent.get(`/?lang=${lang}`);
    expect(home.status).toBe(200);
    expect(home.text).toContain('<span class="badge text-bg-dark ms-1">2</span>');
  });

  test('actualiza, agrega repetido y elimina con PRG', async () => {
    const agent = request.agent(app);
    expectRedirect(await post(agent, '/cart/items?lang=es', { variantId: 10, quantity: 1 }), 'added', 'es');
    expectRedirect(await post(agent, '/cart/items?lang=es', { variantId: 10, quantity: 1 }), 'added', 'es');
    expect((await agent.get('/cart?lang=es')).text).toContain('2,599.98');
    expectRedirect(await post(agent, '/cart/items/10?lang=es', { quantity: 3 }), 'updated', 'es');
    expect((await agent.get('/cart?lang=es')).text).toContain('3,899.97');
    expectRedirect(await post(agent, '/cart/items/10/delete?lang=es'), 'removed', 'es');
    expect((await agent.get('/cart?lang=es')).text).toContain('Tu bolsa está vacía');
  });

  test('cantidad cero elimina una linea', async () => {
    const res = await request(app).post('/cart/items/10?lang=es')
      .set('Cookie', cookie([{ variantId: 10, quantity: 1 }]))
      .type('form').send({ quantity: 0 });
    expectRedirect(res, 'removed', 'es');
    expect(cartCookie(res)).toMatch(/^cart=;/);
  });

  test.each(['0', '-1', '1.5', '99', 'abc'])('add invalido conserva cantidad: %s', async quantity => {
    const res = await post(request(app), '/cart/items?lang=es', { variantId: 10, quantity });
    expect(res.status).toBe(400);
    expect(res.text).toContain('Revisa la variante y la cantidad');
    expect(res.text).toContain(`value="${quantity}"`);
    expect(cartCookie(res)).toBeUndefined();
  });

  test('actualizacion sin stock conserva valores y no modifica cookie', async () => {
    const res = await request(app).post('/cart/items/10?lang=en')
      .set('Cookie', cookie([{ variantId: 10, quantity: 1 }]))
      .type('form').send({ quantity: 99 });
    expect(res.status).toBe(400);
    expect(res.text).toContain('Check the variant and quantity');
    expect(res.text).toContain('value="99"');
    expect(cartCookie(res)).toBeUndefined();
  });

  test('variante inexistente responde 404', async () => {
    ProductVariant.findAll.mockResolvedValue([]);
    const res = await post(request(app), '/cart/items?lang=es', { variantId: 99, quantity: 1 });
    expect(res.status).toBe(404);
    expect(cartCookie(res)).toBeUndefined();
  });

  test('actualizar o eliminar linea ausente responde 404', async () => {
    expect((await post(request(app), '/cart/items/10?lang=es', { quantity: 2 })).status).toBe(404);
    expect((await post(request(app), '/cart/items/10/delete?lang=es')).status).toBe(404);
  });

  test('cookie manipulada no cambia precio ni HTML escapado', async () => {
    ProductVariant.findAll.mockResolvedValue([variant({ name: '<script>alert(1)</script>' })]);
    const res = await request(app).get('/cart?lang=es')
      .set('Cookie', cookie([{ variantId: 10, quantity: 2, price: 1 }]));
    expect(res.status).toBe(200);
    expect(res.text).toContain('2,599.98');
    expect(res.text).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(res.text).not.toContain('<script>alert(1)</script>');
    expect(JSON.parse(decodeURIComponent(cartCookie(res).split(';')[0].slice(5))))
      .toEqual([{ variantId: 10, quantity: 2 }]);
  });

  test('limpia cookie malformada', async () => {
    const res = await request(app).get('/cart?lang=es').set('Cookie', 'cart=not-json');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Tu bolsa está vacía');
    expect(cartCookie(res)).toMatch(/^cart=;/);
  });

  test('revalida stock y corrige cookie', async () => {
    ProductVariant.findAll.mockResolvedValue([variant({ stock: 3, reserved: 1 })]);
    const res = await request(app).get('/cart?lang=es')
      .set('Cookie', cookie([{ variantId: 10, quantity: 7 }]));
    expect(res.status).toBe(200);
    expect(res.text).toContain('La cantidad se ajustó');
    expect(JSON.parse(decodeURIComponent(cartCookie(res).split(';')[0].slice(5))))
      .toEqual([{ variantId: 10, quantity: 2 }]);
  });

  test('elimina variantes inactivas al consultar la bolsa', async () => {
    ProductVariant.findAll.mockResolvedValue([variant({ active: false })]);
    const res = await request(app).get('/cart?lang=en')
      .set('Cookie', cookie([{ variantId: 10, quantity: 2 }]));
    expect(res.status).toBe(200);
    expect(res.text).toContain('Products that are no longer available were removed');
    expect(cartCookie(res)).toMatch(/^cart=;/);
  });

  test('cookie Secure en produccion', async () => {
    const previous = app.get('env');
    try {
      app.set('env', 'production');
      const res = await post(request(app), '/cart/items?lang=es', { variantId: 10, quantity: 1 });
      expect(res.status).toBe(302);
      expect(cartCookie(res)).toContain('Secure');
    } finally {
      app.set('env', previous);
    }
  });
});
