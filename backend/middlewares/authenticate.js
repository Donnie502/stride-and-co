const { expressjwt } = require('express-jwt');
const { User } = require('../models/sql');
const { secret, issuer, audience } = require('../config/jwt');
const createError = require('http-errors');

const verifyToken = expressjwt({
  secret,
  algorithms: ['HS256'],
  issuer,
  audience,
  getToken: (req) => {
    // 1. Prioridad a la cookie access_token para vistas Web
    if (req.cookies && req.cookies.access_token) {
      return req.cookies.access_token;
    }

    // 2. Validación estricta insensible a mayúsculas/minúsculas de "Bearer"
    if (req.headers && req.headers.authorization) {
      const parts = req.headers.authorization.split(' ');
      if (parts.length === 2 && parts[0].toLowerCase() === 'bearer' && parts[1].trim() !== '') {
        return parts[1].trim();
      }
      return null;
    }

    return null;
  }
});

async function loadUser(req, res, next) {
  try {
    if (req.user && req.user.id === Number(req.auth.sub)) {
      return next();
    }

    const user = await User.findByPk(req.auth.sub);

    if (!user || !user.active) {
      return next(createError(401));
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

const authenticate = [verifyToken, loadUser];

module.exports = { authenticate };