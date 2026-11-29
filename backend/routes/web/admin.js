'use strict';

const express = require('express');
const authenticateModule = require('../../middlewares/authenticate');
const authorizeModule = require('../../middlewares/authorize');
const adminController = require('../../controllers/web/admin');
const sections = require('../../controllers/web/adminSections');

// Acepta tanto `module.exports = fn` como `module.exports = { fn }`.
const authenticate = authenticateModule.authenticate || authenticateModule;
const authorize = authorizeModule.authorize || authorizeModule;

const router = express.Router();

// Se monta en app.js con:  app.use('/admin', adminWebRouter)
// Las demás pantallas del panel (productos, pedidos...) agregan aquí sus rutas.

// F7 Dashboard: necesita leer productos y pedidos (alcance "any").
router.get(
  '/',
  authenticate,
  authorize('products', 'read', 'any'),
  authorize('orders', 'read', 'any'),
  adminController.dashboard
);

// Pantallas de lectura del panel (variantes, inventario, clientes, usuarios, roles).
router.get('/variants', authenticate, authorize('variants', 'read', 'any'), sections.variants);
router.get('/inventory', authenticate, authorize('inventory', 'read', 'any'), sections.inventory);
router.get('/customers', authenticate, authorize('customers', 'read', 'any'), sections.customers);
router.get('/users', authenticate, authorize('users', 'read', 'any'), sections.users);
router.get('/roles', authenticate, authorize('roles', 'read', 'any'), sections.roles);

module.exports = router;
