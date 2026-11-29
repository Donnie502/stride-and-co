const productService = require('../../services/product.service');

function validateProductForm(body, req) {
  const errors = {};
  if (!body.name || !body.name.trim()) {
    errors.name = req.__('admin.products.errors.nameRequired') || 'El nombre es obligatorio.';
  }
  if (body.price === undefined || body.price === '' || isNaN(Number(body.price)) || Number(body.price) < 0) {
    errors.price = req.__('admin.products.errors.priceInvalid') || 'El precio debe ser un número mayor o igual a 0.';
  }
  return errors;
}

async function listProducts(req, res, next) {
  try {
    const products = await productService.findAll();
    res.render('admin/products/index', {
      title: 'Productos',
      metaDescription: 'Listado y gestión de productos de la tienda Stride-Co',
      products,
      currentPath: req.path
    });
  } catch (err) {
    next(err);
  }
}

async function showCreateForm(req, res) {
  res.render('admin/products/form', {
    title: req.__('admin.products.newTitle') || 'Nuevo producto',
    metaDescription: req.__('admin.products.newMeta') || 'Formulario para registrar un nuevo producto',
    product: { brand: 'Stride-Co', active: true },
    errors: {},
    isNew: true
  });
}

async function createProduct(req, res, next) {
  try {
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
    res.redirect('/admin/products?success=created');
  } catch (err) {
    next(err);
  }
}

async function showEditForm(req, res, next) {
  try {
    const product = await productService.findById(req.params.id);
    if (!product) {
      const err = new Error(req.__('admin.products.notFound') || 'Producto no encontrado');
      err.status = 404;
      return next(err);
    }

    res.render('admin/products/form', {
      title: `${req.__('admin.products.editTitle') || 'Editar producto'} #${product.id}`,
      metaDescription: `Editar producto ${product.name}`,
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
        metaDescription: `Editar producto ${product.name}`,
        product: { ...req.body, id: product.id },
        errors,
        isNew: false
      });
    }

    await productService.update(req.params.id, req.body);
    res.redirect('/admin/products?success=updated');
  } catch (err) {
    next(err);
  }
}

async function deleteProduct(req, res, next) {
  try {
    const updated = await productService.toggleActive(req.params.id);
    if (!updated) {
      const err = new Error(req.__('admin.products.notFound') || 'Producto no encontrado');
      err.status = 404;
      return next(err);
    }
    res.redirect('/admin/products?success=statusChanged');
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