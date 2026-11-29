const productService = require('../../services/product.service');
const { Product } = require('../../models/sql');

async function list(req, res, next) {
  try {
    const products = await productService.findAll();
    const msg = 'Products list';
    res.json({ message: msg, data: products });
  } catch (err) {
    next(err);
  }
}

async function find(req, res, next) {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) {
      const msg = 'Product not found';
      return res.status(404).json({ message: msg });
    }
    res.json(product);
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const { name, price } = req.body;
    if (!name || (typeof name === 'string' && !name.trim()) || price === undefined || price === null || price === '') {
      const msg = 'Name and price are required';
      return res.status(400).json({ message: msg });
    }
    const product = await productService.create(req.body);
    const msg = 'Product created';
    res.status(201).json({ message: msg, data: product });
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) {
      const msg = 'Product not found';
      return res.status(404).json({ message: msg });
    }
    await product.update(req.body);
    const idParam = req.params ? req.params.id : '';
    const msg = `Product updated ${idParam}`;
    res.json({ message: msg, data: product });
  } catch (err) {
    next(err);
  }
}

async function destroy(req, res, next) {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) {
      const msg = 'Product not found';
      return res.status(404).json({ message: msg });
    }
    await product.destroy();
    const idParam = req.params ? req.params.id : '';
    const msg = `Product deleted ${idParam}`;
    res.json({ message: msg });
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