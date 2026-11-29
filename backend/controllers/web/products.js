const productService = require('../../services/product.service');
const { checkPermission } = require('../../services/accessControl');

const MAX_PRICE = 99999999.99;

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

  // 1. Nombre: Debe ser una cadena no vacía tras trim
  if (!body.name || typeof body.name !== 'string' || !body.name.trim()) {
    errors.name = req.__('admin.products.errors.nameRequired') || 'El nombre del producto es obligatorio.';
  }

  // 2. Marca: Si existe, debe ser una cadena
  if (body.brand !== undefined && typeof body.brand !== 'string') {
    errors.brand = req.__('admin.products.errors.brandInvalid') || 'La marca debe ser un texto válido.';
  }

  // 3. Descripción: Debe ser una cadena si se proporciona
  if (body.description !== undefined && typeof body.description !== 'string') {
    errors.description = req.__('admin.products.errors.descriptionInvalid') || 'La descripción debe ser un texto válido.';
  }

  // 4. Precio (SSR): Validar primero la cadena recibida para formularios HTML
  const raw = body.price;
  const trimmedPrice = typeof raw === 'string' ? raw.trim() : '';
  const validPrice =
    typeof raw === 'string' &&
    /^\d+(\.\d{1,2})?$/.test(trimmedPrice) &&
    Number.isFinite(Number(trimmedPrice)) &&
    Number(trimmedPrice) <= MAX_PRICE;

  if (!validPrice) {
    errors.price = req.__('admin.products.errors.priceInvalid');
  }

  // 5. Categoría: Si se envía, debe ser un número entero válido
  if (body.category_id !== undefined && body.category_id !== '' && body.category_id !== null) {
    const catNum = Number(body.category_id);
    if (!Number.isInteger(catNum) || catNum < 0) {
      errors.category_id = req.__('admin.products.errors.categoryInvalid') || 'Categoría no válida.';
    }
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
      currentPath: req.path,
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
    product: { brand: 'Stride-Co', active: true, category_id: null },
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

    await productService.create({
      ...req.body,
      price: Number(req.body.price.trim()),
      active: req.body.active === 'on'
    });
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

    // Validación de RBAC en servidor: Cambiar el estado activo requiere permiso 'delete'
    const targetActive = req.body.active === 'on' || req.body.active === true || req.body.active === 'true';
    const isStatusChangeAttempt = targetActive !== Boolean(product.active);
    let forbiddenStatusChange = false;

    if (isStatusChangeAttempt) {
      const userRoleId = req.user ? req.user.role_id : null;
      const permCheck = checkPermission({
        roleId: userRoleId,
        resource: 'products',
        action: 'delete',
        possession: 'any'
      });
      if (!permCheck.granted) {
        forbiddenStatusChange = true;
        errors.active =
          req.__('admin.products.errors.forbiddenStatusChange') ||
          'No tienes permiso para cambiar el estado de activación del producto.';
      }
    }

    if (Object.keys(errors).length > 0) {
      const statusCode = forbiddenStatusChange ? 403 : 400;
      return res.status(statusCode).render('admin/products/form', {
        title: `${req.__('admin.products.editTitle') || 'Editar producto'} #${product.id}`,
        metaDescription: `${req.__('admin.products.editTitle') || 'Editar producto'} ${product.name}`,
        product: { ...req.body, id: product.id },
        errors,
        isNew: false
      });
    }

    await productService.update(req.params.id, {
      ...req.body,
      price: Number(req.body.price.trim()),
      active: targetActive
    });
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