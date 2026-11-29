const { list, find, create, update, destroy } = require('../controllers/api/products');
const { __ } = require('./helpers/i18nReq');
const productService = require('../services/product.service');

jest.mock('../services/product.service');

describe('Products Controller - Unit Tests (Mocks)', () => {
  let req, res, next;

  beforeEach(() => {
    req = { params: {}, body: {}, __ };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    next = jest.fn();
    jest.clearAllMocks();
  });

  // PRUEBAS PARA READ
  test('list() - responde 200, incluye variantes y devuelve el arreglo con mensaje original', async () => {
    const mockProducts = [
      { id: 1, name: 'Tenis Stride', price: 1000, variants: [{ id: 10, sku: 'STR-1' }] }
    ];
    productService.findAll.mockResolvedValue(mockProducts);

    await list(req, res, next);

    expect(productService.findAll).toHaveBeenCalledTimes(1);
    expect(productService.findAll).toHaveBeenCalledWith({ includeVariants: true });
    expect(res.json).toHaveBeenCalledWith({
      message: 'Product list',
      data: mockProducts
    });
  });

  test('find() - responde 404 si el id del producto no existe', async () => {
    req.params.id = '999';
    productService.findById.mockResolvedValue(null);

    await find(req, res, next);

    expect(productService.findById).toHaveBeenCalledWith('999', { includeVariants: true });
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ message: 'Product not found' });
  });

  test('find() - responde 200, incluye variantes y devuelve el mensaje original con id', async () => {
    req.params.id = '1';
    const mockProduct = { id: 1, name: 'Tenis Stride', price: 1000, variants: [{ id: 10, sku: 'STR-1' }] };
    productService.findById.mockResolvedValue(mockProduct);

    await find(req, res, next);

    expect(productService.findById).toHaveBeenCalledWith('1', { includeVariants: true });
    expect(res.json).toHaveBeenCalledWith({
      message: 'Product found 1',
      data: mockProduct
    });
  });

  // PRUEBAS PARA CREATE
  test('create() - frena la petición y responde 400 si faltan campos (Ej. name y price)', async () => {
    req.body = { brand: 'Nike' };

    await create(req, res, next);

    expect(productService.create).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
  });

  test.each([
    true,
    [],
    [500],
    '   ',
    '0x10',
    -1,
    100000000
  ])('create() - responde 400 si price es inválido (%p)', async (invalidPrice) => {
    req.body = { name: 'Tenis Pro', price: invalidPrice };

    await create(req, res, next);

    expect(productService.create).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
  });

  test('create() - responde 201 y asigna active=true por defecto cuando no se proporciona active', async () => {
    req.body = { name: 'Sudadera', price: 500 };
    const mockCreated = { id: 2, name: 'Sudadera', price: 500, active: true };
    productService.create.mockResolvedValue(mockCreated);

    await create(req, res, next);

    expect(productService.create).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Sudadera',
      price: 500,
      active: true
    }));
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Product created',
      data: mockCreated
    });
  });

  test('create() - acepta price en 0 y active=false explícito', async () => {
    req.body = { name: 'Muestra gratis', price: 0, active: false };
    const mockCreated = { id: 3, name: 'Muestra gratis', price: 0, active: false };
    productService.create.mockResolvedValue(mockCreated);

    await create(req, res, next);

    expect(productService.create).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Muestra gratis',
      price: 0,
      active: false
    }));
    expect(res.status).toHaveBeenCalledWith(201);
  });

  // PRUEBAS PARA UPDATE
  test('update() - responde 404 si se intenta actualizar un producto que no existe', async () => {
    req.params.id = '999';
    req.body = { price: 800 };
    productService.findById.mockResolvedValue(null);

    await update(req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  test.each([
    true,
    [],
    [500],
    '   ',
    '0x10',
    -10,
    100000000
  ])('update() - responde 400 si price enviado en actualización parcial es inválido (%p)', async (invalidPrice) => {
    req.params.id = '1';
    req.body = { price: invalidPrice };
    productService.findById.mockResolvedValue({ id: 1, name: 'Sudadera', price: 500 });

    await update(req, res, next);

    expect(productService.update).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
  });

  test('update() - actualiza solo campos enviados, conserva omitidos y devuelve producto con variantes', async () => {
    req.params.id = '1';
    req.body = { price: 800 };

    const existingProduct = {
      id: 1,
      name: 'Sudadera',
      brand: 'Stride-Co',
      category_id: 2,
      price: 500,
      active: true,
      variants: []
    };
    const updatedWithVariants = {
      ...existingProduct,
      price: 800,
      variants: [{ id: 20, sku: 'SUD-800' }]
    };

    productService.findById.mockResolvedValue(existingProduct);
    productService.update.mockResolvedValue(updatedWithVariants);

    await update(req, res, next);

    expect(productService.update).toHaveBeenCalledWith(
      '1',
      { price: 800 },
      { includeVariants: true }
    );
    expect(res.json).toHaveBeenCalledWith({
      message: 'Product updated 1',
      data: updatedWithVariants
    });
  });

  // PRUEBAS PARA DELETE
  test('destroy() - responde 404 si se intenta eliminar un producto que no existe', async () => {
    req.params.id = '999';
    productService.findById.mockResolvedValue(null);

    await destroy(req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  test('destroy() - elimina físicamente mediante el servicio y responde 200 con mensaje original', async () => {
    req.params.id = '1';
    const existingProduct = { id: 1, name: 'Sudadera', variants: [] };

    productService.findById.mockResolvedValue(existingProduct);
    productService.destroy.mockResolvedValue(existingProduct);

    await destroy(req, res, next);

    expect(productService.destroy).toHaveBeenCalledWith('1');
    expect(res.json).toHaveBeenCalledWith({
      message: 'Product deleted 1',
      data: existingProduct
    });
  });
});