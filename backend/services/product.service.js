const { Op } = require('sequelize');
const { Product, ProductVariant } = require('../models/sql');

// ==========================================
// Métodos para la Tienda / Catálogo Público (F2)
// ==========================================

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
      { name: { [Op.iLike || Op.like]: search } },
      { brand: { [Op.iLike || Op.like]: search } },
      { description: { [Op.iLike || Op.like]: search } }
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

// Detalle público de un producto activo con sus variantes activas e inventario
async function getProductDetail(id) {
  return Product.findOne({
    where: {
      id,
      active: true
    },
    include: {
      association: 'variants',
      where: { active: true },
      // si no tiene variantes activas igual se regresa el producto
      required: false,
      include: {
        association: 'inventory'
      }
    },
    order: [['variants', 'id', 'ASC']]
  });
}

// ==========================================
// Métodos para Administración / Panel (F8) y API
// ==========================================

async function findAll(options = {}) {
  const where = {};
  if (options.activeOnly) {
    where.active = true;
  }

  const queryOptions = {
    where,
    order: [['id', 'ASC']]
  };

  if (options.includeVariants) {
    queryOptions.include = {
      model: ProductVariant,
      as: 'variants'
    };
  }

  return await Product.findAll(queryOptions);
}

async function findById(id, options = {}) {
  const queryOptions = {};
  if (options.includeVariants) {
    queryOptions.include = {
      model: ProductVariant,
      as: 'variants'
    };
  }
  return await Product.findByPk(id, queryOptions);
}

async function create(data) {
  const priceNum = Number(data.price);
  const categoryId = (data.category_id !== undefined && data.category_id !== '' && data.category_id !== null)
    ? Number(data.category_id)
    : null;

  return await Product.create({
    name: typeof data.name === 'string' ? data.name.trim() : '',
    brand: typeof data.brand === 'string' && data.brand.trim() ? data.brand.trim() : 'Stride-Co',
    category_id: Number.isInteger(categoryId) ? categoryId : null,
    price: Number.isFinite(priceNum) ? priceNum : 0,
    description: typeof data.description === 'string' ? data.description.trim() : '',
    active: data.active === 'on' || data.active === true || data.active === 'true'
  });
}

async function update(id, data, options = {}) {
  const product = await Product.findByPk(id);
  if (!product) return null;

  const updateFields = {};

  if (data.name !== undefined) {
    updateFields.name = typeof data.name === 'string' ? data.name.trim() : product.name;
  }
  if (data.brand !== undefined) {
    updateFields.brand = typeof data.brand === 'string' ? data.brand.trim() : product.brand;
  }
  if (data.category_id !== undefined) {
    if (data.category_id === '' || data.category_id === null) {
      updateFields.category_id = null;
    } else {
      const catNum = Number(data.category_id);
      if (Number.isInteger(catNum)) {
        updateFields.category_id = catNum;
      }
    }
  }
  if (data.price !== undefined) {
    const priceNum = Number(data.price);
    if (Number.isFinite(priceNum)) {
      updateFields.price = priceNum;
    }
  }
  if (data.description !== undefined) {
    updateFields.description = typeof data.description === 'string' ? data.description.trim() : product.description;
  }
  if (data.active !== undefined) {
    updateFields.active = data.active === 'on' || data.active === true || data.active === 'true';
  }

  await product.update(updateFields);

  if (options.includeVariants) {
    return await findById(id, { includeVariants: true });
  }

  return product;
}

async function toggleActive(id) {
  const product = await Product.findByPk(id);
  if (!product) return null;
  return await product.update({ active: !product.active });
}

async function destroy(id) {
  const product = await findById(id);
  if (!product) return null;
  await product.destroy();
  return product;
}

module.exports = {
  listProducts,
  listActive,
  listFeatured,
  listCategories,
  getProductDetail,
  findAll,
  findById,
  create,
  update,
  toggleActive,
  destroy
};