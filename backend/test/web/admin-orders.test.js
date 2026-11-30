const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.mock('../../services/accessControl', () => ({
  initAccessControl: jest.fn().mockResolvedValue(),
  checkPermission: jest.fn()
}));

const app = require('../../app');
const { User } = require('../../models/sql');
const { checkPermission } = require('../../services/accessControl');
const orderService = require('../../services/order.service');
const { secret, issuer, audience } = require('../../config/jwt');

const id = '6749a1000000000000000001';
const url = `/admin/orders/${id}`;
const token = jwt.sign({ sub: '1' }, secret, {
  expiresIn: '1h', issuer, audience, algorithm: 'HS256'
});
const cookie = [`access_token=${token}`];

const sample = {
  order: {
    _id: id,
    createdAt: '2026-11-28T18:00:00.000Z',
    customerId: { phone: '6140000000' },
    paymentMethod: 'CASH',
    shippingAddress: { street: 'Calle Demo', number: '100', city: 'Chihuahua', postalCode: '31000' },
    totals: { subtotal: '500.00', shipping: '0', discount: '0', total: '500.00' },
    statusHistory: [{ status: 'PENDING', changedById: 1, changedAt: '2026-11-28T18:00:00.000Z', note: '<script>alert(1)</script>' }]
  },
  customer: { first_name: 'Ana', last_name: 'Demo', email: 'ana@example.com' },
  items: [{ productId: 20, productName: 'Stride Runner', quantity: 2, unitPrice: '250.00' }],
  status: 'PENDING'
};

function grant(read, update) {
  checkPermission.mockImplementation(({ resource, action, possession }) => ({
    granted: resource === 'orders' && possession === 'any' &&
      ((action === 'read' && read) || (action === 'update' && update)),
    attributes: ['*']
  }));
}

function get(path) {
  return request(app).get(path).set('Cookie', cookie);
}

function post(body) {
  return request(app).post(`${url}/status?lang=es`).set('Cookie', cookie).type('form').send(body);
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(User, 'findByPk').mockResolvedValue({
    id: 1, role_id: 3, active: true, email: 'admin@example.com',
    password_hash: 'hash-secreto', salt_key: 'salt-secreto'
  });
  grant(true, true);
  jest.spyOn(orderService, 'listForAdmin').mockResolvedValue([sample]);
  jest.spyOn(orderService, 'getOrderDetail').mockResolvedValue(sample);
  jest.spyOn(orderService, 'changeStatus').mockResolvedValue(sample.order);
});

afterEach(() => jest.restoreAllMocks());

test.each(['/admin/orders', url])('sin sesión redirige: %s', async (path) => {
  const res = await request(app).get(`${path}?lang=en`);
  expect(res.status).toBe(302);
  expect(res.headers.location).toContain('/login');
  expect(orderService.listForAdmin).not.toHaveBeenCalled();
  expect(orderService.getOrderDetail).not.toHaveBeenCalled();
});

test('POST sin sesión no cambia el estado', async () => {
  const res = await request(app).post(`${url}/status`).type('form').send({ status: 'PAID' });
  expect(res.status).toBe(302);
  expect(orderService.changeStatus).not.toHaveBeenCalled();
});

test.each(['/admin/orders', url])('sin permiso de lectura responde 403: %s', async (path) => {
  grant(false, false);
  const res = await get(path);
  expect(res.status).toBe(403);
  expect(orderService.listForAdmin).not.toHaveBeenCalled();
  expect(orderService.getOrderDetail).not.toHaveBeenCalled();
});

test.each([['es', 'Administración de pedidos', 'Pendiente'], ['en', 'Order Administration', 'Pending']])(
  'listado traducido y SSR: %s', async (lang, title, status) => {
    const res = await get(`/admin/orders?lang=${lang}&status=PENDING`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain(title);
    expect(res.text).toContain(status);
    expect(res.text).toContain('Ana Demo');
    expect(res.text).toContain(`href="${url}?lang=${lang}"`);
    expect(res.text).toContain('noindex, follow');
    expect(res.text).not.toContain('admin.orders.');
    expect(orderService.listForAdmin).toHaveBeenCalledWith({ status: 'PENDING' });
  }
);

test.each(['status=LOST', 'status=PAID&status=PENDING', 'status%5B%24ne%5D=PAID'])(
  'filtro inválido: %s', async (query) => {
    expect((await get(`/admin/orders?${query}`)).status).toBe(400);
    expect(orderService.listForAdmin).not.toHaveBeenCalled();
  }
);

test('lista vacía', async () => {
  orderService.listForAdmin.mockResolvedValue([]);
  const res = await get('/admin/orders?lang=es');
  expect(res.status).toBe(200);
  expect(res.text).toContain('No hay pedidos para mostrar.');
});

test.each([['es', 'Detalle del pedido'], ['en', 'Order details']])(
  'detalle, dirección, totales, historial y salida escapada: %s', async (lang, title) => {
    const res = await get(`${url}?lang=${lang}`);
    expect(res.status).toBe(200);
    for (const value of [title, 'Stride Runner', 'Calle Demo', '31000', 'ana@example.com', '500.00']) {
      expect(res.text).toContain(value);
    }
    expect(res.text).toContain(`action="${url}/status?lang=${lang}"`);
    expect(res.text).toContain('&lt;script&gt;');
    expect(res.text).not.toContain('<script>alert(1)</script>');
    expect(res.text).not.toContain('hash-secreto');
    expect(res.text).not.toContain('salt-secreto');
    expect(res.text).not.toContain('admin.orders.');
  }
);

test('lector puede consultar pero no modificar', async () => {
  grant(true, false);
  const res = await get(url);
  expect(res.status).toBe(200);
  expect(res.text).not.toContain(`action="${url}/status`);
  expect((await post({ status: 'PAID' })).status).toBe(403);
  expect(orderService.changeStatus).not.toHaveBeenCalled();
});

test('sin lectura no puede modificar ni ver los datos en caso de error', async () => {
  grant(false, true);
  expect((await post({ status: 'LOST' })).status).toBe(403);
  expect(orderService.getOrderDetail).not.toHaveBeenCalled();
  expect(orderService.changeStatus).not.toHaveBeenCalled();
});

test('POST válido usa actor autenticado y redirige (PRG)', async () => {
  const res = await post({ status: 'PAID', note: ' Pago confirmado ', changedById: 99 });
  expect(res.status).toBe(302);
  expect(res.headers.location).toBe(`${url}?success=statusChanged&lang=es`);
  expect(orderService.changeStatus).toHaveBeenCalledWith(id, {
    status: 'PAID', changedById: 1, note: 'Pago confirmado'
  });
  expect((await get(res.headers.location)).text).toContain('Estado del pedido actualizado correctamente.');
});

test('400 conserva el estado inválido y nota sin cambiar datos', async () => {
  const res = await post({ status: 'LOST', note: 'Nota de prueba' });
  expect(res.status).toBe(400);
  expect(res.text).toContain('LOST');
  expect(res.text).toContain('Nota de prueba');
  expect(res.text).toContain('Selecciona un estado válido');
  expect(orderService.changeStatus).not.toHaveBeenCalled();
});

test('nota demasiado larga da 400', async () => {
  expect((await post({ status: 'PAID', note: 'x'.repeat(501) })).status).toBe(400);
  expect(orderService.changeStatus).not.toHaveBeenCalled();
});

test('pedido inexistente da 404', async () => {
  orderService.getOrderDetail.mockRejectedValue(Object.assign(new Error('missing'), { status: 404 }));
  expect((await get(url)).status).toBe(404);
  orderService.changeStatus.mockRejectedValue(Object.assign(new Error('missing'), { status: 404 }));
  expect((await post({ status: 'PAID' })).status).toBe(404);
});

test('id inválido devuelve 400', async () => {
  orderService.getOrderDetail.mockRejectedValue(Object.assign(new Error('bad id'), { status: 400 }));
  expect((await get('/admin/orders/abc')).status).toBe(400);
});
