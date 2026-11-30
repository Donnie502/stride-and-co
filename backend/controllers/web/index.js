
const createError = require('http-errors');
const productService = require('../../services/product.service');

// Validar parámetros del catálogo.
function parseFilters(query) {
  const {
    q = '',
    category = '',
    page = '1'
  } = query;

  if (typeof q !== 'string' || q.length > 150) {
    throw createError(400);
  }

  if (
    typeof category !== 'string' ||
    (category !== '' && !/^[1-9]\d*$/.test(category))
  ) {
    throw createError(400);
  }

  if (
    typeof page !== 'string' ||
    !/^[1-9]\d*$/.test(page)
  ) {
    throw createError(400);
  }

  const categoryId = category === '' ? null : Number(category);
  const pageNumber = Number(page);

  if (
    categoryId !== null &&
    categoryId > 2147483647
  ) {
    throw createError(400);
  }

  if (!Number.isSafeInteger(pageNumber) || pageNumber > 100000) {
    throw createError(400);
  }

  return {
    q: q.trim(),
    category: categoryId,
    page: pageNumber
  };
}

// Página de inicio.
async function home(req, res, next) {
  try {
    const products = await productService.listFeatured(4);

    res.render('store/home', {
      title: req.__('store.home.title'),
      metaDescription: req.__('store.home.metaDescription'),
      products
    });
  } catch (err) {
    next(err);
  }
}

// Catálogo público.
async function catalog(req, res, next) {
  try {
    const filters = parseFilters(req.query);

    const [result, categories] = await Promise.all([
      productService.listActive(filters),
      productService.listCategories()
    ]);

    const locale = req.getLocale();

    const query = {
      lang: locale
    };

    if (filters.q) {
      query.q = filters.q;
    }

    if (filters.category !== null) {
      query.category = filters.category;
    }

    res.render('store/catalog', {
      title: req.__('store.catalog.title'),
      metaDescription: req.__('store.catalog.metaDescription'),
      products: result.products,
      pagination: result.pagination,
      categories,
      q: filters.q,
      category: filters.category,
      query
    });
  } catch (err) {
    next(err);
  }
}

// Detalle de producto.
async function detail(req, res, next) {
  try {
    const { id } = req.params;

    // Un id invalido se trata como producto inexistente
    if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) {
      throw createError(404);
    }

    const product = await productService.getProductDetail(Number(id));

    if (!product || !product.active) {
      throw createError(404);
    }

    // Solo variantes activas y piezas disponibles (nunca menos de 0)
    const variants = (product.variants || [])
      .filter(variant => variant.active)
      .map(variant => {
        const stock = variant.inventory ? Number(variant.inventory.stock) || 0 : 0;
        const reserved = variant.inventory ? Number(variant.inventory.reserved) || 0 : 0;

        return {
          id: variant.id,
          size: variant.size,
          color: variant.color,
          available: Math.max(stock - reserved, 0)
        };
      });

    res.render('store/detail', {
      title: product.name,
      metaDescription: product.description,
      product,
      variants,
      hasStock: variants.some(variant => variant.available > 0)
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { home, catalog, detail };
