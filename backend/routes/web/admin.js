const express = require('express');
const router = express.Router();
const { authenticate } = require('../../middlewares/authenticate');
const { authorize } = require('../../middlewares/authorize');
const productsWebController = require('../../controllers/web/products');

// F8: Administración de productos
router.get(
  '/admin/products',
  authenticate,
  authorize('products', 'read', 'any'),
  productsWebController.listProducts
);

router.get(
  '/admin/products/new',
  authenticate,
  authorize('products', 'create', 'any'),
  productsWebController.showCreateForm
);

router.post(
  '/admin/products',
  authenticate,
  authorize('products', 'create', 'any'),
  productsWebController.createProduct
);

router.get(
  '/admin/products/:id/edit',
  authenticate,
  authorize('products', 'update', 'any'),
  productsWebController.showEditForm
);

router.post(
  '/admin/products/:id',
  authenticate,
  authorize('products', 'update', 'any'),
  productsWebController.updateProduct
);

router.post(
  '/admin/products/:id/delete',
  authenticate,
  authorize('products', 'delete', 'any'),
  productsWebController.deleteProduct
);

module.exports = router;