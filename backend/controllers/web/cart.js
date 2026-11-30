'use strict';

const createError = require('http-errors');
const cartService = require('../../services/cart.service');
const { readCart, writeCart } = require('../../utils/cartCookie');

const notices = new Set(['added', 'updated', 'removed']);

function captured(value) {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

function renderCart(req, res, detail, options = {}) {
  const notice = req.query.notice;
  res.locals.cartCount = detail.totalItems;
  return res.status(options.status || 200).render('store/cart', {
    title: req.__('store.cart.title'),
    metaDescription: req.__('store.cart.metaDescription'),
    detail,
    notice: !options.status && notices.has(notice) ? notice : null,
    formError: options.formError || null,
    attempt: options.attempt || null
  });
}

async function show(req, res, next) {
  try {
    const raw = readCart(req);
    const detail = await cartService.getCartDetail(raw);
    if (raw !== undefined && raw !== cartService.serializeCart(detail.cart)) {
      writeCart(req, res, detail.cart);
    }
    return renderCart(req, res, detail);
  } catch (err) {
    return next(err);
  }
}

async function validationError(req, res, next, err, attempt) {
  if (err.status !== 400) return next(err);
  try {
    const detail = await cartService.getCartDetail(readCart(req));
    return renderCart(req, res, detail, {
      status: 400,
      formError: req.__('store.cart.invalidQuantity'),
      attempt
    });
  } catch (renderError) {
    return next(renderError);
  }
}

function redirect(req, res, lines, notice) {
  writeCart(req, res, lines);
  return res.redirect(302, res.locals.withLang(`/cart?notice=${notice}`));
}

async function add(req, res, next) {
  const { variantId, quantity = '1' } = req.body || {};
  try {
    const lines = await cartService.addItem(readCart(req), variantId, quantity);
    return redirect(req, res, lines, 'added');
  } catch (err) {
    return validationError(req, res, next, err, {
      kind: 'add', variantId: captured(variantId), quantity: captured(quantity)
    });
  }
}

async function update(req, res, next) {
  const { variantId } = req.params;
  const { quantity } = req.body || {};
  try {
    const lines = await cartService.updateItem(readCart(req), variantId, quantity);
    return redirect(req, res, lines, String(quantity) === '0' ? 'removed' : 'updated');
  } catch (err) {
    return validationError(req, res, next, err, {
      kind: 'update', variantId: captured(variantId), quantity: captured(quantity)
    });
  }
}

function remove(req, res, next) {
  try {
    const { variantId } = req.params;
    if (!/^\d+$/.test(variantId) || Number(variantId) < 1 || Number(variantId) > 2147483647) {
      throw createError(400, { messageKey: 'common.validation' });
    }
    const raw = readCart(req);
    if (!cartService.parseCart(raw).some(line => line.variantId === Number(variantId))) {
      throw createError(404, { messageKey: 'common.notFound' });
    }
    return redirect(req, res, cartService.removeItem(raw, variantId), 'removed');
  } catch (err) {
    return next(err);
  }
}

module.exports = { show, add, update, remove };
