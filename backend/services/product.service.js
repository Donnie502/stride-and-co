const { Op } = require('sequelize');
const { Product, ProductVariant } = require('../models/sql');


async function listProducts({
  activeOnly = false,
  q = '',
  category = null,
  page = null,
  pageSize = 12,
  includeVariants = true
} = {}) {
  const where = {};
  const options = {};

  if (activeOnly) {
    where.active = true;
  }

  if (q) {
    const escaped = q.replace(/[\\%_]/g, '\\$&');
    const search = `%${escaped}%`;

    where[Op.or] = [
      { name: { [Op.iLike]: search } },
      { brand: { [Op.iLike]: search } },
      { description: { [Op.iLike]: search } }
    ];
  }

  if (category !== null) {
    where.category_id = category;
  }

  if (Reflect.ownKeys(where).length > 0) {
    options.where = where;
  }

  if (includeVariants) {
    options.include = {
      model: ProductVariant,
      as: 'variants'
    };
  }

  if (page === null) {
    return Product.findAll(options);
  }

  const { count, rows } = await Product.findAndCountAll({
    ...options,
    distinct: true,
    limit: pageSize,
    offset: (page - 1) * pageSize,
    order: [['id', 'DESC']]
  });

  return {
    products: rows,
    pagination: {
      page,
      pageSize,
      total: count,
      totalPages: Math.ceil(count / pageSize)
    }
  };
}

async function listActive({
  q = '',
  category = null,
  page = 1,
  pageSize = 12
} = {}) {
  return listProducts({
    activeOnly: true,
    q,
    category,
    page,
    pageSize,
    includeVariants: false
  });
}

async function listFeatured(limit = 4) {
  const result = await listActive({
    page: 1,
    pageSize: limit
  });

  return result.products;
}

async function listCategories() {
  const categories = await Product.findAll({
    attributes: ['category_id'],
    where: {
      active: true,
      category_id: {
        [Op.ne]: null
      }
    },
    group: ['category_id'],
    order: [['category_id', 'ASC']],
    raw: true
  });

  return categories.map(item => item.category_id);
}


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
  listProducts,
  listActive,
  listFeatured,
  listCategories,
  findAll,
  findById,
  create,
  update,
  toggleActive
};