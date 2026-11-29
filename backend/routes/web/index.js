const express = require('express');
const router = express.Router();

const controller = require('../../controllers/web/index');

/* GET home page. */
router.get('/', controller.home);

// Catalogo publico de productos
router.get('/products', controller.catalog);

module.exports = router;
