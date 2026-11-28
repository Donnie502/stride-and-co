'use strict';
function viewLocals(req, res, next) {
  res.locals.currentPath = req.originalUrl.split('?')[0];
  res.locals.currentQuery = req.query || {};
  res.locals.locale = typeof req.getLocale === 'function' ? req.getLocale() : 'es';

  if (res.locals.currentUser === undefined) res.locals.currentUser = null;
  if (res.locals.cartCount === undefined) res.locals.cartCount = 0;
  if (res.locals.flash === undefined) res.locals.flash = null;
  if (typeof res.locals.can !== 'function') res.locals.can = () => false;

  next();
}

module.exports = viewLocals;
