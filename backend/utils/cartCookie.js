'use strict';

const cartService = require('../services/cart.service');

const COOKIE_NAME = 'cart';
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function readCart(req) {
  return req.cookies && req.cookies[COOKIE_NAME];
}

function cookieOptions(req) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.app.get('env') === 'production',
    path: '/'
  };
}

function writeCart(req, res, lines) {
  const serialized = cartService.serializeCart(lines);
  const options = cookieOptions(req);

  if (serialized === '[]') {
    if (readCart(req) !== undefined) res.clearCookie(COOKIE_NAME, options);
  } else {
    res.cookie(COOKIE_NAME, serialized, { ...options, maxAge: MAX_AGE });
  }
}

// El contador no consulta la BD. La bolsa se revalida al abrir /cart.
function cartLocals(req, res, next) {
  res.locals.cartCount = cartService.parseCart(readCart(req))
    .reduce((total, line) => total + line.quantity, 0);
  next();
}

module.exports = { readCart, writeCart, cartLocals };
