// pruebas del servicio de pedidos (F11) con mocks, sin MongoDB ni PostgreSQL
const mongoose = require('mongoose');
const { Order } = require('../../models/mongo');
const { User, Product } = require('../../models/sql');
const orderService = require('../../services/order.service');
const { query, newId } = require('../helpers/apiMocks');

const ADMIN_ID = 1;
const ORDER_ID = newId();
const MISSING_ID = newId();
const CUSTOMER_ID = newId();

// usuario como vendria de postgres, con los campos que nunca deben salir
const DB_USER = {
  id: 7,
  first_name: 'Ana',
  last_name: 'López',
  email: 'ana@example.com',
  active: true,
  password_hash: 'hash-secreto',
  salt_key: 'salt-secreto'
};

const PRODUCTS = [
  { id: 20, name: 'Stride Runner' },
  { id: 21, name: 'Stride Urban' }
];

// orden con el cliente ya populado
function populatedOrder() {
  return {
    _id: ORDER_ID,
    customerId: { _id: CUSTOMER_ID, userId: DB_USER.id, email: 'otro@example.com' },
    items: [
      { productId: 20, quantity: 2, unitPrice: 500 },
      { productId: 21, quantity: 1, unitPrice: 300 }
    ],
    statusHistory: [
      { status: 'PENDING', changedById: DB_USER.id },
      { status: 'PAID', changedById: ADMIN_ID }
    ]
  };
}

// documento real de mongoose para que se valide con el schema
function orderDoc() {
  return new Order({
    _id: ORDER_ID,
    customerId: CUSTOMER_ID,
    items: [{ productId: 20, quantity: 1, unitPrice: 500 }],
    totals: { subtotal: 500, total: 500 },
    statusHistory: [{ status: 'PENDING', changedById: DB_USER.id }]
  });
}

// Order.find(...).sort(...).populate(...) regresa la lista
function mockFind(list = []) {
  const populate = jest.fn().mockResolvedValue(list);
  const sort = jest.fn().mockReturnValue({ populate });
  const find = jest.spyOn(Order, 'find').mockReturnValue({ sort });
  return { find, sort, populate };
}

// orden de la lista con su cliente populado (o null si no tiene)
function listOrder(userId, statuses) {
  return {
    _id: newId(),
    customerId: userId === null ? null : { _id: newId(), userId },
    statusHistory: statuses.map(status => ({ status, changedById: ADMIN_ID }))
  };
}

afterEach(() => jest.restoreAllMocks());

describe('STATUSES', () => {
  test('son los mismos del enum del modelo', () => {
    expect(orderService.STATUSES).toEqual(['PENDING', 'PAID', 'SHIPPED', 'DELIVERED', 'CANCELLED']);
  });
});

describe('currentStatus', () => {
  test('regresa el último estado del historial', () => {
    expect(orderService.currentStatus(populatedOrder())).toBe('PAID');
  });

  test('regresa null si no hay historial', () => {
    expect(orderService.currentStatus({ statusHistory: [] })).toBeNull();
  });
});

describe('listForAdmin', () => {
  beforeEach(() => {
    jest.spyOn(User, 'findAll').mockResolvedValue([DB_USER]);
  });

  test('sin filtro trae todas, las más recientes primero', async () => {
    const { find, sort, populate } = mockFind([listOrder(DB_USER.id, ['PENDING'])]);

    const orders = await orderService.listForAdmin();

    expect(orders).toHaveLength(1);
    expect(find).toHaveBeenCalledWith({});
    expect(sort).toHaveBeenCalledWith({ createdAt: -1 });
    expect(populate).toHaveBeenCalledWith('customerId');
  });

  test('cada pedido trae { order, customer, status } como en el detalle', async () => {
    const order = listOrder(DB_USER.id, ['PENDING', 'PAID']);
    mockFind([order]);

    const [item] = await orderService.listForAdmin();

    expect(item).toEqual({
      order,
      customer: { first_name: 'Ana', last_name: 'López', email: 'ana@example.com' },
      status: 'PAID'
    });
  });

  test('una sola consulta a users para todos, sin repetir ids y solo con los campos necesarios', async () => {
    const other = { ...DB_USER, id: 8, first_name: 'Luis', email: 'luis@example.com' };
    User.findAll.mockResolvedValue([DB_USER, other]);
    mockFind([
      listOrder(DB_USER.id, ['PENDING']),
      listOrder(other.id, ['PAID']),
      listOrder(DB_USER.id, ['SHIPPED'])
    ]);

    const orders = await orderService.listForAdmin();

    expect(User.findAll).toHaveBeenCalledTimes(1);
    expect(User.findAll).toHaveBeenCalledWith({
      where: { id: [DB_USER.id, other.id] },
      attributes: ['id', 'first_name', 'last_name', 'email']
    });
    expect(orders.map(item => item.customer.first_name)).toEqual(['Ana', 'Luis', 'Ana']);
  });

  test('nunca regresa password_hash ni salt_key', async () => {
    mockFind([listOrder(DB_USER.id, ['PENDING'])]);

    const json = JSON.stringify(await orderService.listForAdmin());

    expect(json).not.toContain('password_hash');
    expect(json).not.toContain('salt_key');
    expect(json).not.toContain('hash-secreto');
    expect(json).not.toContain('salt-secreto');
  });

  test('customer es null si el pedido no tiene cliente o el usuario no existe', async () => {
    mockFind([listOrder(null, ['PENDING']), listOrder(55, ['PAID'])]);

    const orders = await orderService.listForAdmin();

    expect(orders.map(item => item.customer)).toEqual([null, null]);
    expect(User.findAll).toHaveBeenCalledWith(expect.objectContaining({ where: { id: [55] } }));
  });

  test('si no hay pedidos no consulta users', async () => {
    mockFind([]);

    const orders = await orderService.listForAdmin();

    expect(orders).toEqual([]);
    expect(User.findAll).not.toHaveBeenCalled();
  });

  test('con status filtra por el último elemento de statusHistory', async () => {
    const { find, sort } = mockFind();

    await orderService.listForAdmin({ status: 'SHIPPED' });

    expect(find).toHaveBeenCalledWith({
      $expr: { $eq: [{ $arrayElemAt: ['$statusHistory.status', -1] }, 'SHIPPED'] }
    });
    expect(sort).toHaveBeenCalledWith({ createdAt: -1 });
  });

  test('status vacío es lo mismo que sin filtro', async () => {
    const { find } = mockFind();

    await orderService.listForAdmin({ status: '' });

    expect(find).toHaveBeenCalledWith({});
  });

  test.each([
    ['un estado que no existe', 'LOST'],
    ['minúsculas', 'paid'],
    ['un objeto (operador de mongo)', { $ne: 'PAID' }]
  ])('400 con %s y no consulta la BD', async (label, status) => {
    const find = jest.spyOn(Order, 'find');

    await expect(orderService.listForAdmin({ status })).rejects.toMatchObject({
      status: 400,
      messageKey: 'common.validation'
    });
    expect(find).not.toHaveBeenCalled();
  });
});

describe('getOrderDetail', () => {
  beforeEach(() => {
    jest.spyOn(Order, 'findById').mockImplementation((id) => {
      const order = id === ORDER_ID ? populatedOrder() : null;
      return query(order, order);
    });
    jest.spyOn(User, 'findByPk').mockResolvedValue(DB_USER);
    jest.spyOn(Product, 'findAll').mockResolvedValue(PRODUCTS);
  });

  test('regresa nombre y correo del cliente desde users', async () => {
    const detail = await orderService.getOrderDetail(ORDER_ID);

    expect(detail.customer).toEqual({ first_name: 'Ana', last_name: 'López', email: 'ana@example.com' });
    expect(User.findByPk).toHaveBeenCalledWith(DB_USER.id, {
      attributes: ['first_name', 'last_name', 'email']
    });
    // el populate trae el cliente para saber su userId
    const findQuery = Order.findById.mock.results.at(-1).value;
    expect(findQuery.populate).toHaveBeenCalledWith('customerId');
  });

  test('nunca regresa password_hash ni salt_key', async () => {
    const detail = await orderService.getOrderDetail(ORDER_ID);
    const json = JSON.stringify(detail);

    expect(json).not.toContain('password_hash');
    expect(json).not.toContain('salt_key');
    expect(json).not.toContain('hash-secreto');
    expect(json).not.toContain('salt-secreto');
  });

  test('agrega el nombre de cada producto con una sola consulta', async () => {
    const detail = await orderService.getOrderDetail(ORDER_ID);

    expect(Product.findAll).toHaveBeenCalledTimes(1);
    expect(Product.findAll).toHaveBeenCalledWith({ where: { id: [20, 21] }, attributes: ['id', 'name'] });
    expect(detail.items).toEqual([
      { productId: 20, productName: 'Stride Runner', quantity: 2, unitPrice: 500 },
      { productId: 21, productName: 'Stride Urban', quantity: 1, unitPrice: 300 }
    ]);
    expect(detail.status).toBe('PAID');
  });

  test('si el producto ya no existe el nombre queda en null', async () => {
    Product.findAll.mockResolvedValue([PRODUCTS[0]]);

    const detail = await orderService.getOrderDetail(ORDER_ID);

    expect(detail.items[1]).toMatchObject({ productId: 21, productName: null });
  });

  test('si el usuario no existe customer queda en null', async () => {
    User.findByPk.mockResolvedValue(null);

    const detail = await orderService.getOrderDetail(ORDER_ID);

    expect(detail.customer).toBeNull();
  });

  test('404 si el pedido no existe', async () => {
    await expect(orderService.getOrderDetail(MISSING_ID)).rejects.toMatchObject({
      status: 404,
      messageKey: 'orders.notFound'
    });
    expect(User.findByPk).not.toHaveBeenCalled();
    expect(Product.findAll).not.toHaveBeenCalled();
  });

  test('400 con id mal formado', async () => {
    await expect(orderService.getOrderDetail('abc')).rejects.toMatchObject({
      status: 400,
      messageKey: 'common.invalidId'
    });
    expect(Order.findById).not.toHaveBeenCalled();
  });
});

describe('changeStatus', () => {
  let doc;

  beforeEach(() => {
    doc = orderDoc();
    jest.spyOn(Order, 'findById').mockImplementation(async (id) => (id === ORDER_ID ? doc : null));
    // save valida con el schema real pero no guarda en la BD
    jest.spyOn(Order.prototype, 'save').mockImplementation(async function () {
      await this.validate();
      return this;
    });
  });

  test('agrega la entrada con status, changedById, changedAt y note', async () => {
    const before = Date.now();

    const order = await orderService.changeStatus(ORDER_ID, {
      status: 'PAID',
      changedById: ADMIN_ID,
      note: 'pago confirmado'
    });

    const last = order.statusHistory.at(-1);
    expect(last).toMatchObject({ status: 'PAID', changedById: ADMIN_ID, note: 'pago confirmado' });
    expect(last.changedAt).toBeInstanceOf(Date);
    expect(last.changedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(Order.prototype.save).toHaveBeenCalledTimes(1);
  });

  test('el historial se acumula y no se pierden los estados anteriores', async () => {
    await orderService.changeStatus(ORDER_ID, { status: 'PAID', changedById: ADMIN_ID });
    const order = await orderService.changeStatus(ORDER_ID, { status: 'SHIPPED', changedById: ADMIN_ID, note: 'guía 123' });

    expect(order.statusHistory.map(entry => entry.status)).toEqual(['PENDING', 'PAID', 'SHIPPED']);
    expect(order.statusHistory[0]).toMatchObject({ status: 'PENDING', changedById: DB_USER.id });
    expect(orderService.currentStatus(order)).toBe('SHIPPED');
  });

  test('sin note no se guarda la nota', async () => {
    const order = await orderService.changeStatus(ORDER_ID, { status: 'CANCELLED', changedById: ADMIN_ID });

    expect(order.statusHistory.at(-1).note).toBeUndefined();
  });

  test.each([
    ['un estado que no existe', 'LOST'],
    ['minúsculas', 'paid'],
    ['sin estado', undefined]
  ])('400 con %s y no toca la orden', async (label, status) => {
    await expect(orderService.changeStatus(ORDER_ID, { status, changedById: ADMIN_ID })).rejects.toMatchObject({
      status: 400,
      messageKey: 'common.validation'
    });
    expect(Order.findById).not.toHaveBeenCalled();
    expect(doc.statusHistory).toHaveLength(1);
  });

  test('404 si el pedido no existe', async () => {
    await expect(orderService.changeStatus(MISSING_ID, { status: 'PAID', changedById: ADMIN_ID })).rejects.toMatchObject({
      status: 404,
      messageKey: 'orders.notFound'
    });
    expect(Order.prototype.save).not.toHaveBeenCalled();
  });

  test('400 con id mal formado', async () => {
    await expect(orderService.changeStatus('abc', { status: 'PAID', changedById: ADMIN_ID })).rejects.toMatchObject({
      status: 400,
      messageKey: 'common.invalidId'
    });
    expect(Order.findById).not.toHaveBeenCalled();
  });

  test('sin changedById el schema lo rechaza', async () => {
    await expect(orderService.changeStatus(ORDER_ID, { status: 'PAID' }))
      .rejects.toBeInstanceOf(mongoose.Error.ValidationError);
  });
});

// si alguien conecta por accidente esta prueba falla
test('las pruebas no abren conexión a MongoDB', () => {
  expect(mongoose.connection.readyState).toBe(0);
});
