const productService = require('../../services/product.service');

// Helper para preservar el parámetro de idioma en las redirecciones PRG
function getLangQuery(req) {
  return req.query.lang ? `&lang=${encodeURIComponent(req.query.lang)}` : '';
}

// Helper para fijar la cookie de idioma si viene ?lang= en la URL
function setLangCookie(req, res) {
  if (req.query.lang) {
    res.cookie('lang', req.query.lang, { maxAge: 900000, httpOnly: true });
  }
}

function validateProductForm(body, req) {
  const errors = {};

  // 1. Nombre: Debe ser string no vacío tras trim
  const nameStr = typeof body.name === 'string' ? body.name.trim() : '';
  if (!nameStr) {
    errors.name = req.__('admin.products.errors.nameRequired') || 'El nombre es obligatorio.';
  }

  // 2. Marca: Si existe, debe ser string
  if (body.brand !== undefined && typeof body.brand !== 'string') {
    errors.brand = req.__('admin.products.errors.brandInvalid') || 'La marca debe ser un texto válido.';
  }

  // 3. Precio: Debe ser string o número válido, no vacío ni solo espacios, y >= 0
  const priceRaw = typeof body.price === 'string' ? body.price.trim() : (typeof body.price === 'number' ? String(body.price) : '');
  if (!priceRaw || isNaN(Number(priceRaw)) || Number(priceRaw) < 0) {
    errors.price = req.__('admin.products.errors.priceInvalid') || 'El precio debe ser un número mayor o igual a 0.';
  }

  return errors;
}

async function listProducts(req, res, next) {
  try {
    setLangCookie(req, res);
    const products = await productService.findAll();
    res.render('admin/products/index', {
      title: req.__('admin.products.title') || 'Productos',
      metaDescription: req.__('admin.products.subtitle') || 'Listado y gestión de productos de la tienda Stride-Co',
      products,
      success: req.query.success || null
    });
  } catch (err) {
    next(err);
  }
}

async function showCreateForm(req, res) {
  setLangCookie(req, res);
  res.render('admin/products/form', {
    title: req.__('admin.products.newTitle') || 'Nuevo producto',
    metaDescription: req.__('admin.products.newMeta') || 'Formulario para registrar un nuevo producto',
    product: { brand: 'Stride-Co', active: true, category_id: 1 },
    errors: {},
    isNew: true
  });
}

async function createProduct(req, res, next) {
  try {
    setLangCookie(req, res);
    const errors = validateProductForm(req.body, req);

    if (Object.keys(errors).length > 0) {
      return res.status(400).render('admin/products/form', {
        title: req.__('admin.products.newTitle') || 'Nuevo producto',
        metaDescription: req.__('admin.products.newMeta') || 'Formulario para registrar un nuevo producto',
        product: req.body,
        errors,
        isNew: true
      });
    }

    await productService.create(req.body);
    res.redirect(`/admin/products?success=created${getLangQuery(req)}`);
  } catch (err) {
    next(err);
  }
}

async function showEditForm(req, res, next) {
  try {
    setLangCookie(req, res);
    const product = await productService.findById(req.params.id);
    if (!product) {
      const err = new Error(req.__('admin.products.notFound') || 'Producto no encontrado');
      err.status = 404;
      return next(err);
    }

    res.render('admin/products/form', {
      title: `${req.__('admin.products.editTitle') || 'Editar producto'} #${product.id}`,
      metaDescription: `${req.__('admin.products.editTitle') || 'Editar producto'} ${product.name}`,
      product,
      errors: {},
      isNew: false
    });
  } catch (err) {
    next(err);
  }
}

async function updateProduct(req, res, next) {
  try {
    setLangCookie(req, res);
    const product = await productService.findById(req.params.id);
    if (!product) {
      const err = new Error(req.__('admin.products.notFound') || 'Producto no encontrado');
      err.status = 404;
      return next(err);
    }

    const errors = validateProductForm(req.body, req);

    if (Object.keys(errors).length > 0) {
      return res.status(400).render('admin/products/form', {
        title: `${req.__('admin.products.editTitle') || 'Editar producto'} #${product.id}`,
        metaDescription: `${req.__('admin.products.editTitle') || 'Editar producto'} ${product.name}`,
        product: { ...req.body, id: product.id },
        errors,
        isNew: false
      });
    }

    await productService.update(req.params.id, req.body);
    res.redirect(`/admin/products?success=updated${getLangQuery(req)}`);
  } catch (err) {
    next(err);
  }
}

async function deleteProduct(req, res, next) {
  try {
    setLangCookie(req, res);
    const updated = await productService.toggleActive(req.params.id);
    if (!updated) {
      const err = new Error(req.__('admin.products.notFound') || 'Producto no encontrado');
      err.status = 404;
      return next(err);
    }
    res.redirect(`/admin/products?success=statusChanged${getLangQuery(req)}`);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listProducts,
  showCreateForm,
  createProduct,
  showEditForm,
  updateProduct,
  deleteProduct
};