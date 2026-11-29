const mongoose = require('mongoose');
const { ValidationError: SequelizeValidationError, UniqueConstraintError, DatabaseError } = require('sequelize');
const { t } = require('../utils/translate');

const KEYS_BY_STATUS = {
  400: 'common.badRequest',
  401: 'auth.unauthorized',
  403: 'auth.forbidden',
  404: 'common.notFound',
  500: 'common.internal'
};

const PG_INVALID_INPUT = ['22P02', '22003'];

function pgCode(err) {
  return (err.parent && err.parent.code) || (err.original && err.original.code);
}

function resolveError(err) {
  if (err instanceof mongoose.Error.ValidationError) return { status: 400, key: 'common.validation' };
  if (err instanceof mongoose.Error.CastError) {
    return { status: 400, key: err.kind === 'ObjectId' ? 'common.invalidId' : 'common.validation' };
  }
  if (err && err.code === 11000) return { status: 400, key: 'common.duplicate' };

  if (err instanceof UniqueConstraintError) return { status: 400, key: 'common.duplicate' };
  if (err instanceof SequelizeValidationError) return { status: 400, key: 'common.validation' };
  if (err instanceof DatabaseError && PG_INVALID_INPUT.includes(pgCode(err))) {
    return { status: 400, key: 'common.invalidId' };
  }

  if (err && err.name === 'UnauthorizedError') return { status: 401, key: 'auth.unauthorized' };

  const status = err && (err.status || err.statusCode);
  if (status >= 400 && status < 500) {
    return { status, key: err.messageKey || KEYS_BY_STATUS[status] || 'common.badRequest' };
  }

  return { status: 500, key: 'common.internal' };
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  const { status, key } = resolveError(err);
  const message = t(req, key);

  if (status >= 500) console.error(err);

  if (/^\/api(\/|\?|$)/.test(req.originalUrl)) {
    return res.status(status).json({ message });
  }

  if (status === 401) {
    return res.redirect(`/login?redirectTo=${encodeURIComponent(req.originalUrl)}`);
  }

  if (status === 403) {
    return res.status(403).render('errors/403', {
      title: `403 - ${t(req, 'auth.forbidden')}`,
      message
    });
  }

  if (status === 404) {
    return res.status(404).render('errors/404', {
      title: `404 - ${t(req, 'common.notFound')}`,
      message
    });
  }

  if (status >= 400 && status < 500) {
    return res.status(status).render('errors/400', {
      title: `${status} - ${message}`,
      message
    });
  }

  const isDev = req.app.get('env') === 'development' || process.env.NODE_ENV !== 'production';

  return res.status(status).render('errors/500', {
    title: `${status} - ${t(req, 'common.internal')}`,
    message,
    error: isDev ? err : {}
  });
}

module.exports = { errorHandler, resolveError };