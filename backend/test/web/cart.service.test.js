// Simular los modelos antes de cargar el servicio, sin base de datos.
jest.mock('../../models/sql', () => ({
  Product: {},
  Inventory: {},
  ProductVariant: {
    findAll: jest.fn()
  }
}));

const { ProductVariant } = require('../../models/sql');
const cartService = require('../../services/cart.service');

// variante de prueba con su producto e inventario
function makeVariant({
  id = 1,
  active = true,
  productActive = true,
  price = '1299.99',
  stock = 10,
  reserved = 0,
  inventory = true
} = {}) {
  return {
    id,
    sku: `SKU-${id}`,
    size: '27',
    color: 'Negro',
    active,
    product: {
      id: 100 + id,
      name: `Tenis ${id}`,
      price,
      active: productActive
    },
    inventory: inventory ? { stock, reserved } : null
  };
}

describe('F4 - Servicio de la bolsa', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    ProductVariant.findAll.mockResolvedValue([]);
  });

  describe('parseCart()', () => {
    test('regresa una bolsa vacía si la cookie no es json', () => {
      expect(cartService.parseCart('{no es json')).toEqual([]);
    });

    test('regresa una bolsa vacía si no hay cookie o no es un arreglo', () => {
      expect(cartService.parseCart(undefined)).toEqual([]);
      expect(cartService.parseCart(null)).toEqual([]);
      expect(cartService.parseCart('{"variantId":1}')).toEqual([]);
      expect(cartService.parseCart(42)).toEqual([]);
    });

    test('ignora líneas mal formadas y solo acepta enteros positivos', () => {
      const raw = JSON.stringify([
        null,
        'texto',
        [1, 2],
        { variantId: 1, quantity: 2 },
        { variantId: '2', quantity: '3' },
        { variantId: 3, quantity: 0 },
        { variantId: 4, quantity: -1 },
        { variantId: 5, quantity: 1.5 },
        { variantId: 'abc', quantity: 1 },
        { variantId: 6 },
        { variantId: 9999999999, quantity: 1 },
        { quantity: 1 }
      ]);

      expect(cartService.parseCart(raw)).toEqual([
        { variantId: 1, quantity: 2 },
        { variantId: 2, quantity: 3 }
      ]);
    });

    test('junta las variantes repetidas', () => {
      const raw = JSON.stringify([
        { variantId: 1, quantity: 2 },
        { variantId: 2, quantity: 1 },
        { variantId: 1, quantity: 3 }
      ]);

      expect(cartService.parseCart(raw)).toEqual([
        { variantId: 1, quantity: 5 },
        { variantId: 2, quantity: 1 }
      ]);
    });

    test('guarda máximo 30 líneas', () => {
      const raw = [];
      for (let i = 1; i <= 40; i++) {
        raw.push({ variantId: i, quantity: 1 });
      }

      const lines = cartService.parseCart(JSON.stringify(raw));

      expect(lines).toHaveLength(cartService.MAX_LINES);
      expect(lines[29]).toEqual({ variantId: 30, quantity: 1 });
    });

    test('quita precios y otros campos que vengan en la cookie', () => {
      const raw = JSON.stringify([
        { variantId: 1, quantity: 1, price: '0.01', name: 'Gratis' }
      ]);

      expect(cartService.parseCart(raw)).toEqual([{ variantId: 1, quantity: 1 }]);
      expect(cartService.serializeCart(raw)).toBe('[{"variantId":1,"quantity":1}]');
    });
  });

  describe('addItem()', () => {
    test('agrega una variante nueva', async () => {
      ProductVariant.findAll.mockResolvedValue([makeVariant({ id: 1 })]);

      const cart = await cartService.addItem('[]', 1, 2);

      expect(cart).toEqual([{ variantId: 1, quantity: 2 }]);
    });

    test('suma la cantidad si la variante ya estaba', async () => {
      ProductVariant.findAll.mockResolvedValue([makeVariant({ id: 1 })]);

      const raw = JSON.stringify([{ variantId: 1, quantity: 2 }]);
      const cart = await cartService.addItem(raw, '1', '3');

      expect(cart).toEqual([{ variantId: 1, quantity: 5 }]);
    });

    test('rechaza id o cantidad inválidos sin consultar la base', async () => {
      await expect(cartService.addItem('[]', 'abc', 1))
        .rejects.toMatchObject({ status: 400, messageKey: 'common.validation' });
      await expect(cartService.addItem('[]', 1, 0))
        .rejects.toMatchObject({ status: 400, messageKey: 'common.validation' });

      expect(ProductVariant.findAll).not.toHaveBeenCalled();
    });

    test('responde 404 si la variante no existe', async () => {
      ProductVariant.findAll.mockResolvedValue([]);

      await expect(cartService.addItem('[]', 99, 1))
        .rejects.toMatchObject({ status: 404, messageKey: 'variants.notFound' });
    });

    test('responde 404 si la variante está inactiva', async () => {
      ProductVariant.findAll.mockResolvedValue([makeVariant({ id: 1, active: false })]);

      await expect(cartService.addItem('[]', 1, 1))
        .rejects.toMatchObject({ status: 404, messageKey: 'variants.notFound' });
    });

    test('responde 404 si el producto está inactivo', async () => {
      ProductVariant.findAll.mockResolvedValue([makeVariant({ id: 1, productActive: false })]);

      await expect(cartService.addItem('[]', 1, 1))
        .rejects.toMatchObject({ status: 404, messageKey: 'variants.notFound' });
    });

    test('no deja pasar de lo disponible (stock - reserved)', async () => {
      ProductVariant.findAll.mockResolvedValue([makeVariant({ id: 1, stock: 5, reserved: 2 })]);

      await expect(cartService.addItem('[]', 1, 4))
        .rejects.toMatchObject({ status: 400, messageKey: 'common.validation' });

      // con 3 si alcanza
      await expect(cartService.addItem('[]', 1, 3))
        .resolves.toEqual([{ variantId: 1, quantity: 3 }]);
    });

    test('cuenta lo que ya estaba en la bolsa contra lo disponible', async () => {
      ProductVariant.findAll.mockResolvedValue([makeVariant({ id: 1, stock: 3 })]);

      const raw = JSON.stringify([{ variantId: 1, quantity: 2 }]);

      await expect(cartService.addItem(raw, 1, 2))
        .rejects.toMatchObject({ status: 400 });
    });

    test('no agrega una línea nueva si ya hay 30', async () => {
      const raw = [];
      for (let i = 1; i <= 30; i++) {
        raw.push({ variantId: i, quantity: 1 });
      }

      await expect(cartService.addItem(JSON.stringify(raw), 31, 1))
        .rejects.toMatchObject({ status: 400 });
    });
  });

  describe('updateItem()', () => {
    const raw = JSON.stringify([
      { variantId: 1, quantity: 2 },
      { variantId: 2, quantity: 1 }
    ]);

    test('cambia la cantidad de una línea', async () => {
      ProductVariant.findAll.mockResolvedValue([makeVariant({ id: 1 })]);

      const cart = await cartService.updateItem(raw, 1, '4');

      expect(cart).toEqual([
        { variantId: 1, quantity: 4 },
        { variantId: 2, quantity: 1 }
      ]);
    });

    test('con cantidad 0 quita la línea sin consultar la base', async () => {
      const cart = await cartService.updateItem(raw, 1, '0');

      expect(cart).toEqual([{ variantId: 2, quantity: 1 }]);
      expect(ProductVariant.findAll).not.toHaveBeenCalled();
    });

    test('rechaza una cantidad mayor a lo disponible', async () => {
      ProductVariant.findAll.mockResolvedValue([makeVariant({ id: 1, stock: 4, reserved: 1 })]);

      await expect(cartService.updateItem(raw, 1, 4))
        .rejects.toMatchObject({ status: 400, messageKey: 'common.validation' });
    });

    test('rechaza cantidades inválidas', async () => {
      await expect(cartService.updateItem(raw, 1, -1)).rejects.toMatchObject({ status: 400 });
      await expect(cartService.updateItem(raw, 1, 'dos')).rejects.toMatchObject({ status: 400 });
    });

    test('responde 404 si la línea no está en la bolsa', async () => {
      await expect(cartService.updateItem(raw, 7, 1))
        .rejects.toMatchObject({ status: 404, messageKey: 'common.notFound' });
    });

    test('responde 404 si la variante ya está inactiva', async () => {
      ProductVariant.findAll.mockResolvedValue([makeVariant({ id: 1, active: false })]);

      await expect(cartService.updateItem(raw, 1, 1))
        .rejects.toMatchObject({ status: 404, messageKey: 'variants.notFound' });
    });
  });

  describe('removeItem()', () => {
    test('quita la línea indicada', () => {
      const raw = JSON.stringify([
        { variantId: 1, quantity: 2 },
        { variantId: 2, quantity: 1 }
      ]);

      expect(cartService.removeItem(raw, '1')).toEqual([{ variantId: 2, quantity: 1 }]);
    });

    test('con un id inválido deja la bolsa igual', () => {
      const raw = JSON.stringify([{ variantId: 1, quantity: 2 }]);

      expect(cartService.removeItem(raw, 'abc')).toEqual([{ variantId: 1, quantity: 2 }]);
    });
  });

  describe('getCartDetail()', () => {
    test('con la bolsa vacía no consulta la base', async () => {
      const detail = await cartService.getCartDetail('basura');

      expect(ProductVariant.findAll).not.toHaveBeenCalled();
      expect(detail).toEqual({
        items: [],
        removed: [],
        subtotalCents: 0,
        shippingCents: 0,
        totalCents: 0,
        totalItems: 0,
        cart: []
      });
    });

    test('consulta todas las variantes en una sola llamada', async () => {
      ProductVariant.findAll.mockResolvedValue([
        makeVariant({ id: 1 }),
        makeVariant({ id: 2 }),
        makeVariant({ id: 3 })
      ]);

      const raw = JSON.stringify([
        { variantId: 1, quantity: 1 },
        { variantId: 2, quantity: 1 },
        { variantId: 3, quantity: 1 }
      ]);

      await cartService.getCartDetail(raw);

      expect(ProductVariant.findAll).toHaveBeenCalledTimes(1);
      expect(ProductVariant.findAll.mock.calls[0][0].where).toEqual({ id: [1, 2, 3] });
    });

    test('arma cada línea con los datos del servidor', async () => {
      ProductVariant.findAll.mockResolvedValue([makeVariant({ id: 1, stock: 8, reserved: 3 })]);

      const detail = await cartService.getCartDetail('[{"variantId":1,"quantity":2}]');

      expect(detail.items).toEqual([{
        variantId: 1,
        name: 'Tenis 1',
        sku: 'SKU-1',
        size: '27',
        color: 'Negro',
        unitPriceCents: 129999,
        quantity: 2,
        available: 5,
        lineTotalCents: 259998,
        adjusted: false
      }]);
      expect(detail.shippingCents).toBe(0);
      expect(detail.cart).toEqual([{ variantId: 1, quantity: 2 }]);
    });

    test('quita variantes que ya no existen o están inactivas', async () => {
      ProductVariant.findAll.mockResolvedValue([
        makeVariant({ id: 1 }),
        makeVariant({ id: 2, active: false }),
        makeVariant({ id: 3, productActive: false })
      ]);

      const raw = JSON.stringify([
        { variantId: 1, quantity: 1 },
        { variantId: 2, quantity: 1 },
        { variantId: 3, quantity: 1 },
        { variantId: 4, quantity: 1 }
      ]);

      const detail = await cartService.getCartDetail(raw);

      expect(detail.items.map(item => item.variantId)).toEqual([1]);
      expect(detail.removed).toEqual([2, 3, 4]);
      expect(detail.cart).toEqual([{ variantId: 1, quantity: 1 }]);
    });

    test('ajusta y marca la cantidad si supera lo disponible', async () => {
      ProductVariant.findAll.mockResolvedValue([makeVariant({ id: 1, stock: 5, reserved: 2 })]);

      const detail = await cartService.getCartDetail('[{"variantId":1,"quantity":10}]');

      expect(detail.items[0]).toMatchObject({ quantity: 3, available: 3, adjusted: true });
      expect(detail.totalItems).toBe(3);
      expect(detail.cart).toEqual([{ variantId: 1, quantity: 3 }]);
    });

    test('quita la línea si ya no hay nada disponible', async () => {
      ProductVariant.findAll.mockResolvedValue([
        makeVariant({ id: 1, stock: 2, reserved: 2 }),
        makeVariant({ id: 2, inventory: false })
      ]);

      const raw = JSON.stringify([
        { variantId: 1, quantity: 1 },
        { variantId: 2, quantity: 1 }
      ]);

      const detail = await cartService.getCartDetail(raw);

      expect(detail.items).toEqual([]);
      expect(detail.removed).toEqual([1, 2]);
      expect(detail.cart).toEqual([]);
    });

    test('calcula totales con decimales sin errores de redondeo', async () => {
      ProductVariant.findAll.mockResolvedValue([
        makeVariant({ id: 1, price: '0.10' }),
        makeVariant({ id: 2, price: '0.20' }),
        makeVariant({ id: 3, price: '19.99' })
      ]);

      const raw = JSON.stringify([
        { variantId: 1, quantity: 1 },
        { variantId: 2, quantity: 1 },
        { variantId: 3, quantity: 3 }
      ]);

      const detail = await cartService.getCartDetail(raw);

      // 0.10 + 0.20 en decimales daria 0.30000000000000004
      expect(detail.subtotalCents).toBe(10 + 20 + 5997);
      expect(detail.totalCents).toBe(6027);
      expect(cartService.formatCents(detail.totalCents)).toBe('60.27');
      expect(detail.totalItems).toBe(5);
    });

    test('ignora cualquier precio que venga en la cookie', async () => {
      ProductVariant.findAll.mockResolvedValue([makeVariant({ id: 1, price: '1299.99' })]);

      const raw = JSON.stringify([
        { variantId: 1, quantity: 1, price: 1, unitPriceCents: 1, total: 1 }
      ]);

      const detail = await cartService.getCartDetail(raw);

      expect(detail.items[0].unitPriceCents).toBe(129999);
      expect(detail.totalCents).toBe(129999);
      expect(detail.cart).toEqual([{ variantId: 1, quantity: 1 }]);
    });

    test('junta repetidos antes de calcular', async () => {
      ProductVariant.findAll.mockResolvedValue([makeVariant({ id: 1, price: '100.00' })]);

      const raw = JSON.stringify([
        { variantId: 1, quantity: 1 },
        { variantId: 1, quantity: 2 }
      ]);

      const detail = await cartService.getCartDetail(raw);

      expect(detail.items).toHaveLength(1);
      expect(detail.items[0].quantity).toBe(3);
      expect(detail.totalCents).toBe(30000);
    });
  });

  describe('toCents()', () => {
    test('convierte precios de la base a centavos', () => {
      expect(cartService.toCents('1299.99')).toBe(129999);
      expect(cartService.toCents('0.29')).toBe(29);
      expect(cartService.toCents('999.90')).toBe(99990);
    });
  });
});
