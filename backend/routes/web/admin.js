'use strict';

const express = require('express');
const authenticateModule = require('../../middlewares/authenticate');
const authorizeModule = require('../../middlewares/authorize');
const adminController = require('../../controllers/web/admin');
const sections = require('../../controllers/web/adminSections');
const productsWebController = require('../../controllers/web/products');

// Acepta tanto `module.exports = fn` como `module.exports = { fn }`.
const authenticate = authenticateModule.authenticate || authenticateModule;
const authorize = authorizeModule.authorize || authorizeModule;

const router = express.Router();

// F7 Dashboard: lectura de productos y pedidos
router.get(
  '/',
  authenticate,
  authorize('products', 'read', 'any'),
  authorize('orders', 'read', 'any'),
  adminController.dashboard
);

// F8: Administración de productos (SSR)
router.get(
  ['/products', '/admin/products'],
  authenticate,
  authorize('products', 'read', 'any'),
  productsWebController.listProducts
);

router.get(
  ['/products/new', '/admin/products/new'],
  authenticate,
  authorize('products', 'create', 'any'),
  productsWebController.showCreateForm
);

router.post(
  ['/products', '/admin/products'],
  authenticate,
  authorize('products', 'create', 'any'),
  productsWebController.createProduct
);

router.get(
  ['/products/:id/edit', '/admin/products/:id/edit'],
  authenticate,
  authorize('products', 'update', 'any'),
  productsWebController.showEditForm
);

router.post(
  ['/products/:id', '/admin/products/:id'],
  authenticate,
  authorize('products', 'update', 'any'),
  productsWebController.updateProduct
);

router.post(
  ['/products/:id/delete', '/admin/products/:id/delete'],
  authenticate,
  authorize('products', 'delete', 'any'),
  productsWebController.deleteProduct
);

// Pantallas de lectura secundarias del panel
router.get(['/variants', '/admin/variants'], authenticate, authorize('variants', 'read', 'any'), sections.variants);
router.get(['/inventory', '/admin/inventory'], authenticate, authorize('inventory', 'read', 'any'), sections.inventory);
router.get(['/customers', '/admin/customers'], authenticate, authorize('customers', 'read', 'any'), sections.customers);
router.get(['/users', '/admin/users'], authenticate, authorize('users', 'read', 'any'), sections.users);
router.get(['/roles', '/admin/roles'], authenticate, authorize('roles', 'read', 'any'), sections.roles);

module.exports = router;