const mongoose = require('mongoose');
const { ValidationError: SequelizeValidationError, UniqueConstraintError, DatabaseError } = require('sequelize');
const { t } = require('../utils/translate');

// mensaje por defecto para cada codigo
const KEYS_BY_STATUS = {
    400: 'common.badRequest',
    401: 'auth.unauthorized',
    403: 'auth.forbidden',
    404: 'common.notFound',
    500: 'common.internal'
};

// codigos de postgres que vienen de un dato mal escrito, por ejemplo /api/users/abc
// 22P02: texto invalido para el tipo (abc en un id numerico)
// 22003: numero fuera de rango (99999999999 en un integer)
const PG_INVALID_INPUT = ['22P02', '22003'];

// sequelize guarda el error original de postgres en parent (y el mismo en original)
function pgCode(err) {
    return (err.parent && err.parent.code) || (err.original && err.original.code);
}

// decide el codigo http y la clave del mensaje segun el tipo de error
function resolveError(err) {
    // errores de mongoose
    if (err instanceof mongoose.Error.ValidationError) return { status: 400, key: 'common.validation' };
    if (err instanceof mongoose.Error.CastError) {
        return { status: 400, key: err.kind === 'ObjectId' ? 'common.invalidId' : 'common.validation' };
    }
    // campo unico repetido en mongo
    if (err && err.code === 11000) return { status: 400, key: 'common.duplicate' };

    // errores de sequelize, UniqueConstraintError hereda de ValidationError por eso va primero
    if (err instanceof UniqueConstraintError) return { status: 400, key: 'common.duplicate' };
    if (err instanceof SequelizeValidationError) return { status: 400, key: 'common.validation' };
    if (err instanceof DatabaseError && PG_INVALID_INPUT.includes(pgCode(err))) {
        return { status: 400, key: 'common.invalidId' };
    }

    // token invalido o sin token (express-jwt)
    if (err && err.name === 'UnauthorizedError') return { status: 401, key: 'auth.unauthorized' };

    // errores creados con http-errors, el controller puede mandar su propia clave en messageKey
    const status = err && (err.status || err.statusCode);
    if (status >= 400 && status < 500) {
        return { status, key: err.messageKey || KEYS_BY_STATUS[status] || 'common.badRequest' };
    }

    // todo lo demas es un error inesperado
    return { status: 500, key: 'common.internal' };
}

// manejador central: todos los next(err) terminan aqui
function errorHandler(err, req, res, next) {
    if (res.headersSent) return next(err);

    const { status, key } = resolveError(err);
    const message = t(req, key);

    // los 500 se guardan en el log del servidor
    if (status >= 500) console.error(err);

    // 1. Las rutas de la API responden JSON traducido
    if (/^\/api(\/|\?|$)/.test(req.originalUrl)) {
        return res.status(status).json({ message });
    }

    // 2. Las rutas Web manejan redirección y vistas HTML estructuradas en views/errors/
    if (status === 401) {
        return res.redirect(`/login?redirectTo=${encodeURIComponent(req.originalUrl)}`);
    }

    if (status === 403) {
        return res.status(403).render('errors/403', {
            title: t(req, 'auth.forbidden') || 'Acceso Denegado',
            message
        });
    }

    if (status === 404) {
        return res.status(404).render('errors/404', {
            title: t(req, 'common.notFound') || 'Página no encontrada',
            message
        });
    }

    // Manejo genérico para cualquier error 4xx de cliente (400, 409, 422, etc.) evitando que caigan en la vista 500
    if (status >= 400 && status < 500) {
        return res.status(status).render('errors/400', {
            title: `${status} - ${t(req, key) || 'Solicitud incorrecta'}`,
            message
        });
    }

    // Errores 500 o fallos no controlados en rutas web 
    const isDev = req.app.get('env') === 'development' || process.env.NODE_ENV !== 'production';
    
    return res.status(status).render('errors/500', {
        title: `500 - ${t(req, 'common.internal') || 'Error interno del servidor'}`,
        message,
        error: isDev ? err : {}
    });
}

module.exports = { errorHandler, resolveError };