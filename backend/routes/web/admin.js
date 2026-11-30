'use strict';

const express = require('express');
const authenticateModule = require('../../middlewares/authenticate');
const authorizeModule = require('../../middlewares/authorize');
const adminController = require('../../controllers/web/admin');
const sections = require('../../controllers/web/adminSections');
const productsWebController = require('../../controllers/web/products');
const ordersWebController = require('../../controllers/web/orders');

// Acepta tanto `module.exports = fn` como `module.exports = { fn }`.
const authenticate = authenticateModule.authenticate || authenticateModule;
const authorize = authorizeModule.authorize || authorizeModule;

const router = express.Router();

// F7 Dashboard: GET /admin
router.get(
  '/',
  authenticate,
  authorize('products', 'read', 'any'),
  authorize('orders', 'read', 'any'),
  adminController.dashboard
);

// F8: Administración de productos (SSR) -> /admin/products...
router.get(
  '/products',
  authenticate,
  authorize('products', 'read', 'any'),
  productsWebController.listProducts
);

router.get(
  '/products/new',
  authenticate,
  authorize('products', 'create', 'any'),
  productsWebController.showCreateForm
);

router.post(
  '/products',
  authenticate,
  authorize('products', 'create', 'any'),
  productsWebController.createProduct
);

router.get(
  '/products/:id/edit',
  authenticate,
  authorize('products', 'update', 'any'),
  productsWebController.showEditForm
);

router.post(
  '/products/:id',
  authenticate,
  authorize('products', 'update', 'any'),
  productsWebController.updateProduct
);

router.post(
  '/products/:id/delete',
  authenticate,
  authorize('products', 'delete', 'any'),
  productsWebController.deleteProduct
);

// F11: Administración de pedidos.
router.get('/orders', authenticate, authorize('orders', 'read', 'any'), ordersWebController.list);
router.get('/orders/:id', authenticate, authorize('orders', 'read', 'any'), ordersWebController.detail);
router.post(
  '/orders/:id/status',
  authenticate,
  authorize('orders', 'read', 'any'),
  authorize('orders', 'update', 'any'),
  ordersWebController.changeStatus
);

// Pantallas de lectura secundarias del panel -> /admin/...
router.get('/variants', authenticate, authorize('variants', 'read', 'any'), sections.variants);
router.get('/inventory', authenticate, authorize('inventory', 'read', 'any'), sections.inventory);
router.get('/customers', authenticate, authorize('customers', 'read', 'any'), sections.customers);
router.get('/users', authenticate, authorize('users', 'read', 'any'), sections.users);
router.get('/roles', authenticate, authorize('roles', 'read', 'any'), sections.roles);

module.exports = router;