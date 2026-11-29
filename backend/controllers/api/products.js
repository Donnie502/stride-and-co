const productService = require('../../services/product.service');

const MAX_PRICE = 99999999.99;

function isValidPrice(price) {
  return (
    typeof price === 'number' &&
    Number.isFinite(price) &&
    price >= 0 &&
    price <= MAX_PRICE
  );
}

async function list(req, res, next) {
  try {
    const products = await productService.findAll({ includeVariants: true });
    const msg = req.__('products.list');
    res.json({ message: msg, data: products });
  } catch (err) {
    next(err);
  }
}

async function find(req, res, next) {
  try {
    const product = await productService.findById(req.params.id, { includeVariants: true });
    if (!product) {
      const msg = req.__('products.notFound');
      return res.status(404).json({ message: msg });
    }
    const msg = req.__('products.found', { id: req.params.id });
    res.json({ message: msg, data: product });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const { name, brand, category_id, price, description, active } = req.body;

    // 1. Validación de nombre obligatorio
    const nameStr = typeof name === 'string' ? name.trim() : '';
    if (!nameStr) {
      return res.status(400).json({
        message: req.__('products.errors.nameRequired')
      });
    }

    // 2. Validación estricta de precio numérico dentro del rango DECIMAL(10,2)
    if (
      typeof price !== 'number' ||
      !Number.isFinite(price) ||
      price < 0 ||
      price > MAX_PRICE
    ) {
      return res.status(400).json({
        message: req.__('products.priceRequired')
      });
    }

    // 3. Validación opcional de active
    if (active !== undefined && typeof active !== 'boolean') {
      return res.status(400).json({
        message: req.__('products.errors.activeInvalid')
      });
    }

    const newProduct = await productService.create({
      name: nameStr,
      brand,
      category_id,
      price,
      description,
      active: active === undefined ? true : active
    });

    const msg = req.__('products.created');
    res.status(201).json({ message: msg, data: newProduct });
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const existing = await productService.findById(req.params.id, { includeVariants: true });
    if (!existing) {
      const msg = req.__('products.notFound');
      return res.status(404).json({ message: msg });
    }

    const { name, brand, category_id, price, description, active } = req.body;
    const updateData = {};

    // Validaciones explícitas (whitelisting) para actualizaciones parciales
    if (name !== undefined) {
      const nameStr = typeof name === 'string' ? name.trim() : '';
      if (!nameStr) {
        return res.status(400).json({
          message: req.__('products.errors.nameRequired')
        });
      }
      updateData.name = nameStr;
    }

    if (brand !== undefined) {
      if (typeof brand !== 'string') {
        return res.status(400).json({
          message: req.__('products.errors.brandInvalid')
        });
      }
      updateData.brand = brand;
    }

    if (price !== undefined) {
      if (!isValidPrice(price)) {
        return res.status(400).json({
          message: req.__('products.priceInvalid')
        });
      }
      updateData.price = price;
    }

    if (description !== undefined) {
      if (typeof description !== 'string') {
        return res.status(400).json({
          message: req.__('products.errors.descriptionInvalid')
        });
      }
      updateData.description = description;
    }

    if (category_id !== undefined) {
      updateData.category_id = category_id;
    }

    if (active !== undefined) {
      if (typeof active !== 'boolean') {
        return res.status(400).json({
          message: req.__('products.errors.activeInvalid')
        });
      }
      updateData.active = active;
    }

    const updatedProduct = await productService.update(
      req.params.id,
      updateData,
      { includeVariants: true }
    );
    const finalData = updatedProduct || existing;

    const msg = req.__('products.updated', { id: req.params.id });
    res.json({ message: msg, data: finalData });
  } catch (err) {
    next(err);
  }
}

async function destroy(req, res, next) {
  try {
    const existing = await productService.findById(req.params.id, { includeVariants: true });
    if (!existing) {
      const msg = req.__('products.notFound');
      return res.status(404).json({ message: msg });
    }

    await productService.destroy(req.params.id);

    const msg = req.__('products.deleted', { id: req.params.id });
    res.json({ message: msg, data: existing });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  list,
  find,
  create,
  update,
  destroy,
  index: list,
  show: find
};