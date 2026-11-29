const productService = require('../../services/product.service');

async function list(req, res, next) {
  try {
    const products = await productService.findAll({ includeVariants: true });
    const msg = req.__('products.listSuccess');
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
    const msg = req.__('products.detailSuccess');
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

    // 2. Validación de precio numérico no negativo
    const priceNum = Number(price);
    if (price === undefined || price === null || price === '' || !Number.isFinite(priceNum) || priceNum < 0) {
      return res.status(400).json({
        message: req.__('products.errors.priceInvalid')
      });
    }

    const newProduct = await productService.create({
      name: nameStr,
      brand,
      category_id,
      price: priceNum,
      description,
      active
    });

    const msg = req.__('products.createSuccess');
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
      const priceNum = Number(price);
      if (price === null || price === '' || !Number.isFinite(priceNum) || priceNum < 0) {
        return res.status(400).json({
          message: req.__('products.errors.priceInvalid')
        });
      }
      updateData.price = priceNum;
    }

    if (description !== undefined) {
      if (typeof description !== 'string') {
        return res.status(400).json({
          message: req.__('products.errors.descriptionInvalid')
        });
      }
      updateData.description = description;
    }

    if (category_id !== undefined) updateData.category_id = category_id;
    if (active !== undefined) updateData.active = active;

    if (typeof existing.update === 'function') {
      await existing.update(updateData);
    } else {
      await productService.update(req.params.id, updateData);
    }

    const updatedProduct = await productService.findById(req.params.id, { includeVariants: true });
    const finalData = updatedProduct || existing;

    const msg = req.__('products.updateSuccess');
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

    if (typeof existing.destroy === 'function') {
      await existing.destroy();
    } else {
      await productService.toggleActive(req.params.id);
    }

    const updatedProduct = await productService.findById(req.params.id, { includeVariants: true });
    const finalData = updatedProduct || existing;

    const msg = req.__('products.deleteSuccess');
    res.json({ message: msg, data: finalData });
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