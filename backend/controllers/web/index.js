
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

module.exports = { home, catalog };
