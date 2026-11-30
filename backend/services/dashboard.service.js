'use strict';

const { Product, ProductVariant, Inventory } = require('../models/sql');
const { Order } = require('../models/mongo');

const RECENT_ORDERS_LIMIT = 5;

async function getSummary() {
  const [products, variants, units, orders, recentOrders] = await Promise.all([
    Product.count(),
    ProductVariant.count(),
    Inventory.sum('stock'),
    Order.countDocuments(),
    // los más recientes por fecha de creación; _id desempata si dos pedidos comparten createdAt
    Order.find().sort({ createdAt: -1, _id: -1 }).limit(RECENT_ORDERS_LIMIT).lean()
  ]);

  return {
    totals: { products, variants, units: Number(units) || 0, orders },
    recentOrders
  };
}

module.exports = { getSummary, RECENT_ORDERS_LIMIT };
