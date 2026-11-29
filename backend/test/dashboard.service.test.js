jest.mock('../models/sql', () => ({
  Product: { count: jest.fn() },
  ProductVariant: { count: jest.fn() },
  Inventory: { sum: jest.fn() }
}));

jest.mock('../models/mongo', () => ({
  Order: { countDocuments: jest.fn(), find: jest.fn() }
}));

const { Product, ProductVariant, Inventory } = require('../models/sql');
const { Order } = require('../models/mongo');
const { getSummary, RECENT_ORDERS_LIMIT } = require('../services/dashboard.service');

// find().sort().limit().lean() como lo encadena mongoose
function mockFindChain(result) {
  const lean = jest.fn().mockResolvedValue(result);
  const limit = jest.fn().mockReturnValue({ lean });
  const sort = jest.fn().mockReturnValue({ limit });
  Order.find.mockReturnValue({ sort });
  return { sort, limit, lean };
}

describe('dashboard.service: getSummary', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    Product.count.mockResolvedValue(4);
    ProductVariant.count.mockResolvedValue(6);
    Inventory.sum.mockResolvedValue(113);
    Order.countDocuments.mockResolvedValue(9);
  });

  test('los pedidos recientes se ordenan por createdAt descendente y se limitan a 5', async () => {
    const chain = mockFindChain([]);

    await getSummary();

    expect(RECENT_ORDERS_LIMIT).toBe(5);
    expect(chain.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
    expect(chain.limit).toHaveBeenCalledWith(5);
    expect(chain.lean).toHaveBeenCalled();
  });

  test('ordena primero por createdAt y no solo por _id', async () => {
    const chain = mockFindChain([]);

    await getSummary();

    const [criteria] = chain.sort.mock.calls[0];
    expect(Object.keys(criteria)[0]).toBe('createdAt');
    expect(criteria.createdAt).toBe(-1);
  });

  test('devuelve los totales y los pedidos tal como los entrega la consulta', async () => {
    const recent = [{ _id: 'b' }, { _id: 'a' }];
    mockFindChain(recent);

    const summary = await getSummary();

    expect(summary.totals).toEqual({ products: 4, variants: 6, units: 113, orders: 9 });
    expect(summary.recentOrders).toBe(recent);
  });

  test('si no hay inventario (sum devuelve null) las unidades son 0', async () => {
    mockFindChain([]);
    Inventory.sum.mockResolvedValue(null);

    const summary = await getSummary();

    expect(summary.totals.units).toBe(0);
  });
});
