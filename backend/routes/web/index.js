const express = require('express');
const router = express.Router();

const controller = require('../../controllers/web/index');

/* GET home page. */
router.get('/', controller.home);

// Catalogo publico de productos
router.get('/products', controller.catalog);

// Detalle publico de un producto
router.get('/products/:id', controller.detail);

module.exports = router;
