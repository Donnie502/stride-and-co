'use strict';

const { withLocale, getSeoLinks } = require('../utils/webUrls');
const format = require('../utils/format');

function viewLocals(req, res, next) {
  res.locals.currentPath = req.originalUrl.split('?')[0];
  res.locals.currentQuery = req.query || {};

  // Habilitar cada enlace cuando su funcionalidad se integre.
  res.locals.webSections = {
    cart: false,
    orders: false,
    admin: true
  };
  res.locals.locale =
    typeof req.getLocale === 'function' ? req.getLocale() : 'es';

  res.locals.formatMoney = (value) =>
    format.formatMoney(value, res.locals.locale);

  res.locals.formatCents = (value) =>
    format.formatCents(value, res.locals.locale);

  res.locals.formatDate = (value) =>
    format.formatDate(value, res.locals.locale);

  res.locals.formatDateTime = (value) =>
    format.formatDateTime(value, res.locals.locale);

  res.locals.withLang = (url, lang = res.locals.locale) =>
    withLocale(url, lang);

  res.locals.switchLang = (lang) =>
    withLocale(req.originalUrl, lang);

  // Se evalua al renderizar, cuando ya se conoce el estado HTTP.
  res.locals.getSeoMetadata = () => res.statusCode === 200
    ? getSeoLinks(req.originalUrl, res.locals.locale)
    : null;

  if (res.locals.currentUser === undefined) res.locals.currentUser = null;
  if (res.locals.cartCount === undefined) res.locals.cartCount = 0;
  if (res.locals.flash === undefined) res.locals.flash = null;
  if (typeof res.locals.can !== 'function') res.locals.can = () => false;

  next();
}

module.exports = viewLocals;
