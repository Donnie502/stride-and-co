'use strict';

const express = require('express');
const controller = require('../../controllers/web/cart');
const router = express.Router();

router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

router.get('/', controller.show);
router.post('/items', controller.add);
router.post('/items/:variantId', controller.update);
router.post('/items/:variantId/delete', controller.remove);

module.exports = router;
