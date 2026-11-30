
const express = require('express');
const request = require('supertest');
const path = require('path');
const createError = require('http-errors');

// Simular el servicio antes de cargar el router.
jest.mock('../../services/product.service', () => ({
  listFeatured: jest.fn(),
  listActive: jest.fn(),
  listCategories: jest.fn(),
  getProductDetail: jest.fn()
}));

const productService = require('../../services/product.service');
const i18n = require('../../config/i18n');
const viewLocals = require('../../middlewares/viewLocals');
const router = require('../../routes/web/index');
const { errorHandler } = require('../../middlewares/errorHandler');

// Valor de webSections para cada prueba (undefined = no existe)
let webSections;

// Aplicación aislada para probar las rutas SSR.
const app = express();

app.set('views', path.join(__dirname, '../../views'));
app.set('view engine', 'pug');

app.use(i18n.init);
app.use(viewLocals);

app.use((req, res, next) => {
  if (webSections !== undefined) {
    res.locals.webSections = webSections;
  }
  next();
});

app.use('/', router);

app.use((req, res, next) => {
  next(createError(404));
});

app.use(errorHandler);

// Producto de prueba con variantes e inventario
function buildProduct(overrides = {}) {
  return {
    id: 1,
    name: 'Stride Runner',
    brand: 'Stride',
    description: 'Tenis deportivos ligeros',
    category_id: 1,
    price: '1299.99',
    active: true,
    variants: [
      {
        id: 10,
        size: '26',
        color: 'Negro',
        active: true,
        inventory: { stock: 5, reserved: 2 }
      },
      {
        id: 11,
        size: '27',
        color: 'Blanco',
        active: true,
        inventory: { stock: 1, reserved: 3 }
      }
    ],
    ...overrides
  };
}

describe('F3 - Detalle de producto SSR', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    webSections = undefined;

    productService.getProductDetail.mockResolvedValue(buildProduct());
  });

  test('responde 200 con los datos del producto sin sesión', async () => {
    const res = await request(app).get('/products/1?lang=es');

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);

    expect(productService.getProductDetail).toHaveBeenCalledWith(1);

    expect(res.text).toContain('Stride Runner');
    expect(res.text).toContain('Stride');
    expect(res.text).toContain('Tenis deportivos ligeros');
    expect(res.text).toContain('Running');
    expect(res.text).toContain('$1,299.99');
  });

  test('usa el nombre y la descripción en title y meta description', async () => {
    const res = await request(app).get('/products/1?lang=es');

    expect(res.text).toContain('<title>Stride Runner | Stride-Co</title>');
    expect(res.text).toContain(
      '<meta name="description" content="Tenis deportivos ligeros">'
    );
  });

  test('muestra el detalle en español', async () => {
    const res = await request(app).get('/products/1?lang=es');

    expect(res.text).toContain('<html lang="es">');
    expect(res.text).toContain('Volver al catálogo');
    expect(res.text).toContain('href="/products?lang=es"');
    expect(res.text).toContain('Seleccionar variante (talla y color)');
    expect(res.text).toContain('Envío nacional · Compra de demostración');
  });

  test('muestra el detalle en inglés', async () => {
    const res = await request(app).get('/products/1?lang=en');

    expect(res.text).toContain('<html lang="en">');
    expect(res.text).toContain('Back to catalog');
    expect(res.text).toContain('href="/products?lang=en"');
    expect(res.text).toContain('Select variant (size and color)');
    expect(res.text).toContain('Size 26 · Negro — 3 available');
    expect(res.text).toContain('MX$1,299.99');
  });

  test('calcula las piezas disponibles y nunca menos de 0', async () => {
    const res = await request(app).get('/products/1?lang=es');

    // 5 - 2 = 3
    expect(res.text).toContain('Talla 26 · Negro — 3 disponibles');

    // 1 - 3 se muestra como 0 y la opción queda deshabilitada
    expect(res.text).toContain('Talla 27 · Blanco — 0 disponibles');
    expect(res.text).not.toContain('-2 disponibles');
    expect(res.text).toMatch(/<option value="11" disabled/);
    expect(res.text).toMatch(/<option value="10">/);
  });

  test('una variante sin inventario tiene 0 disponibles', async () => {
    productService.getProductDetail.mockResolvedValue(buildProduct({
      variants: [
        { id: 12, size: '28', color: 'Rojo', active: true, inventory: null }
      ]
    }));

    const res = await request(app).get('/products/1?lang=es');

    expect(res.statusCode).toBe(200);
    expect(res.text).toContain('Talla 28 · Rojo — 0 disponibles');
  });

  test('no muestra las variantes inactivas', async () => {
    productService.getProductDetail.mockResolvedValue(buildProduct({
      variants: [
        ...buildProduct().variants,
        {
          id: 13,
          size: '29',
          color: 'Verde',
          active: false,
          inventory: { stock: 10, reserved: 0 }
        }
      ]
    }));

    const res = await request(app).get('/products/1?lang=es');

    expect(res.statusCode).toBe(200);
    expect(res.text).toContain('Talla 26 · Negro');
    expect(res.text).not.toContain('Verde');
    expect(res.text).not.toContain('value="13"');
  });

  test('responde 404 si el producto no existe', async () => {
    productService.getProductDetail.mockResolvedValue(null);

    const res = await request(app).get('/products/999?lang=es');

    expect(res.statusCode).toBe(404);
    expect(res.text).not.toContain('Stride Runner');
  });

  test('responde 404 si el producto está inactivo', async () => {
    productService.getProductDetail.mockResolvedValue(
      buildProduct({ active: false })
    );

    const res = await request(app).get('/products/1?lang=es');

    expect(res.statusCode).toBe(404);
    expect(res.text).not.toContain('Stride Runner');
  });

  test.each([
    'abc',
    '0',
    '-1',
    '1.5',
    '01',
    '99999999999'
  ])('responde 404 con un id inválido: %s', async (id) => {
    const res = await request(app).get(`/products/${id}?lang=es`);

    expect(res.statusCode).toBe(404);
    expect(productService.getProductDetail).not.toHaveBeenCalled();
  });

  test('muestra el carrito habilitado por defecto', async () => {
    const res = await request(app).get('/products/1?lang=es');

    expect(res.status).toBe(200);
    expect(res.text).toContain('Agregar a la bolsa');
    expect(res.text).toContain('action="/cart/items?lang=es"');

    // el select se sigue mostrando
    expect(res.text).toContain('name="variantId"');
  });

  test('oculta el botón si webSections.cart es falso', async () => {
    webSections = { cart: false };

    const res = await request(app).get('/products/1?lang=es');

    expect(res.text).not.toContain('Agregar a la bolsa');
    expect(res.text).not.toContain('action="/cart/items');
  });

  test('muestra el formulario de la bolsa si webSections.cart es verdadero', async () => {
    webSections = { cart: true };

    const res = await request(app).get('/products/1?lang=es');

    expect(res.text).toContain('<form method="post" action="/cart/items?lang=es">');
    expect(res.text).toContain('name="variantId"');
    expect(res.text).toContain('<input type="hidden" name="quantity" value="1">');
    expect(res.text).toContain('Agregar a la bolsa');
    expect(res.text).toMatch(/<button[^>]*type="submit">/);
    expect(res.text).not.toMatch(/<button[^>]*disabled/);
  });

  test('deshabilita el botón si ninguna variante tiene existencias', async () => {
    webSections = { cart: true };

    productService.getProductDetail.mockResolvedValue(buildProduct({
      variants: [
        { id: 10, size: '26', color: 'Negro', active: true, inventory: { stock: 2, reserved: 2 } },
        { id: 11, size: '27', color: 'Blanco', active: true, inventory: { stock: 0, reserved: 0 } }
      ]
    }));

    const res = await request(app).get('/products/1?lang=en');

    expect(res.text).toContain('Add to bag');
    expect(res.text).toMatch(/<button[^>]*disabled/);
  });

  test('escapa el contenido HTML del producto', async () => {
    productService.getProductDetail.mockResolvedValue(buildProduct({
      name: '<script>alert(1)</script>',
      description: '<b>"hola"</b>'
    }));

    const res = await request(app).get('/products/1?lang=es');

    expect(res.statusCode).toBe(200);
    expect(res.text).not.toContain('<script>alert(1)</script>');
    expect(res.text).not.toContain('<b>');
    expect(res.text).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  describe('Enlace Ver detalle en las tarjetas', () => {
    beforeEach(() => {
      productService.listFeatured.mockResolvedValue([buildProduct()]);
      productService.listCategories.mockResolvedValue([1]);
      productService.listActive.mockResolvedValue({
        products: [buildProduct()],
        pagination: { page: 1, pageSize: 12, total: 1, totalPages: 1 }
      });
    });

    test('el catálogo enlaza al detalle conservando el idioma', async () => {
      const res = await request(app).get('/products?lang=en');

      expect(res.text).toContain('href="/products/1?lang=en"');
      expect(res.text).toContain('View details');
    });

    test('el inicio enlaza al detalle conservando el idioma', async () => {
      const res = await request(app).get('/?lang=es');

      expect(res.text).toContain('href="/products/1?lang=es"');
      expect(res.text).toContain('Ver detalle');
    });
  });
});
