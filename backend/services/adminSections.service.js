'use strict';

const { Product, ProductVariant, Inventory, User, Role, Permission } = require('../models/sql');
const { Customer, Order } = require('../models/mongo');

const plain = (rows) => rows.map((r) => r.get({ plain: true }));

async function listVariants() {
  const rows = await ProductVariant.findAll({
    include: [{ model: Product, as: 'product', attributes: ['id', 'name'] }],
    order: [['id', 'ASC']]
  });
  return plain(rows);
}

async function listInventory() {
  const rows = await Inventory.findAll({
    include: [
      {
        model: ProductVariant,
        as: 'product_variant',
        attributes: ['id', 'sku'],
        include: [{ model: Product, as: 'product', attributes: ['id', 'name'] }]
      }
    ],
    order: [['id', 'ASC']]
  });
  return plain(rows);
}

// Clientes (MongoDB) + nombre del usuario SQL (userId) + total de pedidos por cliente.
async function listCustomers() {
  const customers = await Customer.find().sort({ _id: 1 }).lean();
  const userIds = [...new Set(customers.map((c) => c.userId).filter((id) => id !== null && id !== undefined))];

  const [users, counts] = await Promise.all([
    userIds.length
      ? User.findAll({ where: { id: userIds }, attributes: ['id', 'first_name', 'last_name'] })
      : [],
    Order.aggregate([{ $group: { _id: '$customerId', total: { $sum: 1 } } }])
  ]);

  const userById = new Map(users.map((u) => [u.id, u]));
  const orderCount = new Map(counts.map((c) => [String(c._id), c.total]));

  return customers.map((c) => ({
    ...c,
    user: userById.get(c.userId) || null,
    orderCount: orderCount.get(String(c._id)) || 0
  }));
}

// Solo columnas seguras: nunca password_hash ni salt_key.
async function listUsers() {
  const rows = await User.findAll({
    attributes: ['id', 'first_name', 'last_name', 'email', 'active', 'role_id'],
    include: [{ model: Role, as: 'role', attributes: ['id', 'name'] }],
    order: [['id', 'ASC']]
  });
  return plain(rows);
}

async function listRoles() {
  const rows = await Role.findAll({
    include: [{ model: Permission, as: 'permissions', attributes: ['key'], through: { attributes: [] } }],
    order: [['id', 'ASC']]
  });
  return plain(rows);
}

module.exports = { listVariants, listInventory, listCustomers, listUsers, listRoles };
