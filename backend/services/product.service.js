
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

  // Mostrar unicamente productos activos en la tienda
  if (activeOnly) {
    where.active = true;
  }

  // Busqueda por nombre, marca o descripcion
  if (q) {
    const escaped = q.replace(/[\\%_]/g, '\\$&');
    const search = `%${escaped}%`;

    where[Op.or] = [
      { name: { [Op.iLike]: search } },
      { brand: { [Op.iLike]: search } },
      { description: { [Op.iLike]: search } }
    ];
  }

  // Filtrar por categoria
  if (category !== null) {
    where.category_id = category;
  }

  if (Reflect.ownKeys(where).length > 0) {
    options.where = where;
  }

  // Conservar las variantes en las consultas de la API
  if (includeVariants) {
    options.include = {
      model: ProductVariant,
      as: 'variants'
    };
  }

  // Mantener el comportamiento anterior de la API
  if (page === null) {
    return Product.findAll(options);
  }

  // Paginacion del catalogo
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

// Catalogo publico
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

// Productos destacados de la pagina de inicio
async function listFeatured(limit = 4) {
  const result = await listActive({
    page: 1,
    pageSize: limit
  });

  return result.products;
}

// Categorias que tienen productos activos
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

// Detalle publico de un producto activo con sus variantes activas e inventario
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

module.exports = {
  listProducts,
  listActive,
  listFeatured,
  listCategories,
  getProductDetail
};
