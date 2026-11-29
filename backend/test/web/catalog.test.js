
const express = require('express');
const request = require('supertest');
const path = require('path');
const createError = require('http-errors');

// Simular el servicio antes de cargar el router.
jest.mock('../../services/product.service', () => ({
  listFeatured: jest.fn(),
  listActive: jest.fn(),
  listCategories: jest.fn()
}));

const productService = require('../../services/product.service');
const i18n = require('../../config/i18n');
const viewLocals = require('../../middlewares/viewLocals');
const router = require('../../routes/web/index');
const { errorHandler } = require('../../middlewares/errorHandler');

// Aplicación aislada para probar las rutas SSR.
const app = express();

app.set('views', path.join(__dirname, '../../views'));
app.set('view engine', 'pug');

app.use(i18n.init);
app.use(viewLocals);
app.use('/', router);

app.use((req, res, next) => {
  next(createError(404));
});

app.use(errorHandler);

const products = [
  {
    id: 1,
    name: 'Stride Runner',
    brand: 'Stride',
    description: 'Tenis deportivos',
    category_id: 1,
    price: '1299.99',
    active: true
  },
  {
    id: 2,
    name: 'Stride Urban',
    brand: 'Stride',
    description: 'Tenis urbanos',
    category_id: 2,
    price: '999.90',
    active: true
  }
];

describe('F2 - Inicio y catálogo SSR', () => {
  beforeEach(() => {
    jest.resetAllMocks();

    productService.listFeatured.mockResolvedValue(products);

    productService.listCategories.mockResolvedValue([1, 2]);

    productService.listActive.mockResolvedValue({
      products,
      pagination: {
        page: 1,
        pageSize: 12,
        total: 2,
        totalPages: 1
      }
    });
  });

  describe('Página de inicio', () => {
    test('responde 200 con contenido HTML', async () => {
      const res = await request(app).get('/?lang=es');

      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/html/);
    });

    test('renderiza los productos destacados', async () => {
      const res = await request(app).get('/?lang=es');

      expect(res.text).toContain('Stride Runner');
      expect(res.text).toContain('Stride Urban');

      expect(productService.listFeatured)
        .toHaveBeenCalledWith(4);
    });

    test('muestra el inicio en español', async () => {
      const res = await request(app).get('/?lang=es');

      expect(res.text).toContain('<html lang="es">');
      expect(res.text).toContain('Productos destacados');
    });

    test('muestra el inicio en inglés', async () => {
      const res = await request(app).get('/?lang=en');

      expect(res.text).toContain('<html lang="en">');
      expect(res.text).toContain('Featured products');
    });

    test('incluye título y meta description', async () => {
      const res = await request(app).get('/?lang=es');

      expect(res.text).toContain(
        '<title>Inicio | Stride-Co</title>'
      );

      expect(res.text).toContain(
        'name="description"'
      );

      expect(res.text).toContain(
        'Descubre los tenis destacados'
      );
    });

    test('maneja una lista vacía de destacados', async () => {
      productService.listFeatured.mockResolvedValue([]);

      const res = await request(app).get('/?lang=es');

      expect(res.statusCode).toBe(200);
      expect(res.text).toContain(
        'No se encontraron productos'
      );
    });
  });

  describe('Catálogo de productos', () => {
    test('responde 200 con contenido HTML y sin sesión', async () => {
      const res = await request(app).get('/products?lang=es');

      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/html/);
      expect(res.text).toContain('Stride Runner');
      expect(res.text).toContain('Stride Urban');
    });

    test('utiliza los filtros predeterminados', async () => {
      await request(app).get('/products');

      expect(productService.listActive)
        .toHaveBeenCalledWith({
          q: '',
          category: null,
          page: 1
        });
    });

    test('envía la búsqueda al servicio', async () => {
      const res = await request(app)
        .get('/products?q=Runner&lang=es');

      expect(res.statusCode).toBe(200);

      expect(productService.listActive)
        .toHaveBeenCalledWith({
          q: 'Runner',
          category: null,
          page: 1
        });

      expect(res.text).toContain('value="Runner"');
    });

    test('envía la categoría al servicio', async () => {
      const res = await request(app)
        .get('/products?category=2&lang=es');

      expect(res.statusCode).toBe(200);

      expect(productService.listActive)
        .toHaveBeenCalledWith({
          q: '',
          category: 2,
          page: 1
        });
    });

    test('conserva filtros e idioma en la paginación', async () => {
      productService.listActive.mockResolvedValue({
        products,
        pagination: {
          page: 2,
          pageSize: 12,
          total: 30,
          totalPages: 3
        }
      });

      const res = await request(app)
        .get('/products?q=Stride&category=1&page=2&lang=es');

      expect(res.statusCode).toBe(200);

      expect(productService.listActive)
        .toHaveBeenCalledWith({
          q: 'Stride',
          category: 1,
          page: 2
        });

      expect(res.text).toContain(
        'lang=es&amp;q=Stride&amp;category=1&amp;page=3'
      );
    });

    test('muestra el estado sin resultados', async () => {
      productService.listActive.mockResolvedValue({
        products: [],
        pagination: {
          page: 1,
          pageSize: 12,
          total: 0,
          totalPages: 0
        }
      });

      const res = await request(app)
        .get('/products?q=inexistente&lang=es');

      expect(res.statusCode).toBe(200);
      expect(res.text).toContain(
        'No se encontraron productos'
      );
    });

    test('muestra el catálogo en inglés', async () => {
      const res = await request(app)
        .get('/products?lang=en');

      expect(res.text).toContain('All categories');
      expect(res.text).toContain('Apply filters');
      expect(res.text).toContain('Clear filters');
    });

    test('incluye título y descripción SEO propios', async () => {
      const res = await request(app)
        .get('/products?lang=es');

      expect(res.text).toContain(
        '<title>Catálogo | Stride-Co</title>'
      );

      expect(res.text).toContain(
        'Explora el catálogo de Stride-Co'
      );
    });

    test.each([
      'page=0',
      'page=-1',
      'page=abc',
      'page=1.5',
      'page=999999999999',
      'category=abc',
      'category=-1',
      'q[]=Stride'
    ])('rechaza parámetros inválidos: %s', async (query) => {
      const res = await request(app)
        .get(`/products?${query}`);

      expect(res.statusCode).toBe(400);

      expect(productService.listActive)
        .not.toHaveBeenCalled();
    });

    test('escapa contenido HTML de los productos', async () => {
      productService.listActive.mockResolvedValue({
        products: [{
          ...products[0],
          name: '<script>alert(1)</script>'
        }],
        pagination: {
          page: 1,
          pageSize: 12,
          total: 1,
          totalPages: 1
        }
      });

      const res = await request(app)
        .get('/products?lang=es');

      expect(res.statusCode).toBe(200);

      expect(res.text).not.toContain(
        '<script>alert(1)</script>'
      );

      expect(res.text).toContain(
        '&lt;script&gt;'
      );
    });
  });
});
