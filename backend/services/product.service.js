const Product = require('../models/sql/Product');

async function findAll(options = {}) {
  const where = {};
  if (options.activeOnly) {
    where.active = true;
  }
  return await Product.findAll({
    where,
    order: [['id', 'ASC']]
  });
}

async function findById(id) {
  return await Product.findByPk(id);
}

async function create(data) {
  return await Product.create({
    name: data.name.trim(),
    brand: data.brand ? data.brand.trim() : 'Stride-Co',
    category_id: data.category_id ? Number(data.category_id) : null,
    price: parseFloat(data.price),
    description: data.description ? data.description.trim() : '',
    active: data.active === 'on' || data.active === true || data.active === 'true'
  });
}

async function update(id, data) {
  const product = await Product.findByPk(id);
  if (!product) return null;

  return await product.update({
    name: data.name.trim(),
    brand: data.brand ? data.brand.trim() : 'Stride-Co',
    category_id: data.category_id ? Number(data.category_id) : null,
    price: parseFloat(data.price),
    description: data.description ? data.description.trim() : '',
    active: data.active === 'on' || data.active === true || data.active === 'true'
  });
}

async function toggleActive(id) {
  const product = await Product.findByPk(id);
  if (!product) return null;
  return await product.update({ active: !product.active });
}

module.exports = {
  findAll,
  findById,
  create,
  update,
  toggleActive
};