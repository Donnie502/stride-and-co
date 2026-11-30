const createError = require('http-errors');
const { Order } = require('../models/mongo');
const { User, Product } = require('../models/sql');
const { checkObjectId } = require('../utils/validation');

// estados permitidos, se toman del enum del modelo para no repetirlos
const STATUSES = Order.schema.path('statusHistory').schema.path('status').enumValues;

// error 404 cuando no existe la orden
const notFound = () => createError(404, { messageKey: 'orders.notFound' });

// error 400 cuando el estado no esta en el enum
const invalidStatus = () => createError(400, { messageKey: 'common.validation' });

// ---- consultas que usa la API ----

// todas las ordenes con los datos del cliente
function listOrders() {
  return Order.find().populate('customerId');
}

// una orden con los datos del cliente
function findOrder(id) {
  return Order.findById(id).populate('customerId');
}

function createOrder(data) {
  return Order.create(data);
}

// regresa null si la orden no existe
async function updateOrder(id, changes) {
  const order = await Order.findById(id);
  if (!order) return null;

  // runValidators para que tambien se validen los datos al actualizar
  return Order.findByIdAndUpdate(id, changes, { new: true, runValidators: true });
}

// regresa null si la orden no existe
async function deleteOrder(id) {
  const order = await Order.findById(id);
  if (!order) return null;

  await Order.findByIdAndDelete(id);
  return order;
}

// ---- administracion de pedidos ----

// el estado actual es el ultimo del historial
function currentStatus(order) {
  const history = order.statusHistory || [];
  if (history.length === 0) return null;
  return history[history.length - 1].status;
}

// solo se copian estos tres campos, nunca password_hash ni salt_key
function toCustomer(user) {
  return {
    first_name: user.first_name,
    last_name: user.last_name,
    email: user.email
  };
}

// lista de pedidos, los mas recientes primero
// si viene status solo regresa los que tienen ese estado actual
async function listForAdmin({ status = null } = {}) {
  const filter = {};

  if (status) {
    if (!STATUSES.includes(status)) throw invalidStatus();

    // compara el ultimo elemento de statusHistory
    filter.$expr = { $eq: [{ $arrayElemAt: ['$statusHistory.status', -1] }, status] };
  }

  const orders = await Order.find(filter).sort({ createdAt: -1 }).populate('customerId');

  // ids de usuario de los clientes, sin repetir
  const userIds = [];
  for (const order of orders) {
    const userId = order.customerId && order.customerId.userId;
    if (userId && !userIds.includes(userId)) userIds.push(userId);
  }

  // una sola consulta a users para todos los pedidos
  const customersByUserId = {};
  if (userIds.length > 0) {
    const users = await User.findAll({
      where: { id: userIds },
      attributes: ['id', 'first_name', 'last_name', 'email']
    });

    for (const user of users) {
      customersByUserId[user.id] = toCustomer(user);
    }
  }

  return orders.map(order => {
    const userId = order.customerId && order.customerId.userId;
    return {
      order,
      customer: customersByUserId[userId] || null,
      status: currentStatus(order)
    };
  });
}

// detalle de un pedido con nombre y correo del cliente y nombre de cada producto
async function getOrderDetail(id) {
  const idError = checkObjectId(id);
  if (idError) throw idError;

  const order = await Order.findById(id).populate('customerId');
  if (!order) throw notFound();

  // el cliente esta en mongo pero su nombre y correo estan en users (postgres)
  let customer = null;
  if (order.customerId && order.customerId.userId) {
    const user = await User.findByPk(order.customerId.userId, {
      attributes: ['first_name', 'last_name', 'email']
    });

    if (user) customer = toCustomer(user);
  }

  // los items solo traen productId, buscamos los nombres en una sola consulta
  const productIds = order.items.map(item => item.productId);
  const products = await Product.findAll({
    where: { id: productIds },
    attributes: ['id', 'name']
  });

  const names = {};
  for (const product of products) {
    names[product.id] = product.name;
  }

  const items = order.items.map(item => ({
    productId: item.productId,
    productName: names[item.productId] || null,
    quantity: item.quantity,
    unitPrice: item.unitPrice
  }));

  return {
    order,
    customer,
    items,
    status: currentStatus(order)
  };
}

// agrega un nuevo estado al historial sin borrar los anteriores
async function changeStatus(id, { status, changedById, note }) {
  const idError = checkObjectId(id);
  if (idError) throw idError;

  if (!STATUSES.includes(status)) throw invalidStatus();

  const order = await Order.findById(id);
  if (!order) throw notFound();

  const entry = { status, changedById, changedAt: new Date() };
  if (note) entry.note = note;

  order.statusHistory.push(entry);

  // save valida con el schema, si changedById no es valido lanza ValidationError
  return order.save();
}

module.exports = {
  STATUSES,
  listOrders,
  findOrder,
  createOrder,
  updateOrder,
  deleteOrder,
  currentStatus,
  listForAdmin,
  getOrderDetail,
  changeStatus
};
