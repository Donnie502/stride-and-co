const express = require('express');
const path = require('path');
const createError = require('http-errors');
const request = require('supertest');
const { DatabaseError, UniqueConstraintError } = require('sequelize');
const User = require('../models/sql/User');
const i18n = require('../config/i18n');
const viewLocals = require('../middlewares/viewLocals');
const { errorHandler, resolveError } = require('../middlewares/errorHandler');
const es = require('../locales/es.json');
const en = require('../locales/en.json');

// arma un error como el que manda sequelize cuando postgres rechaza la consulta
// el codigo de postgres queda en err.parent.code y err.original.code
function pgError(code, message = 'error de postgres') {
  const pg = Object.assign(new Error(message), { code });
  return new DatabaseError(pg);
}

// app chiquita: la ruta solo manda al errorHandler el error que le pasemos
function buildApp(err) {
  const app = express();
  app.use(i18n.init);
  app.get('/api/users/:id', (req, res, next) => next(err));
  app.use(errorHandler);
  return app;
}

describe('errorHandler: errores de Postgres por datos mal escritos', () => {
  test('el código llega en parent y original del DatabaseError', () => {
    const err = pgError('22P02');
    expect(err.parent.code).toBe('22P02');
    expect(err.original.code).toBe('22P02');
    expect(err.code).toBeUndefined();
  });

  test.each([
    ['22P02', 'invalid input syntax for type integer: "id-invalido"'],
    ['22003', 'value "99999999999" is out of range for type integer']
  ])('%s se convierte en 400 common.invalidId', (code, message) => {
    expect(resolveError(pgError(code, message))).toEqual({ status: 400, key: 'common.invalidId' });
  });

  test('también funciona si solo viene original (sin parent)', () => {
    const err = pgError('22003');
    delete err.parent;
    expect(resolveError(err)).toEqual({ status: 400, key: 'common.invalidId' });
  });

  test('otro error de Postgres sigue siendo 500', () => {
    // 42P01: la tabla no existe, es un error interno y no del cliente
    expect(resolveError(pgError('42P01'))).toEqual({ status: 500, key: 'common.internal' });
  });

  test('un error cualquiera con code 22P02 pero que no es de sequelize sigue siendo 500', () => {
    const err = Object.assign(new Error('x'), { parent: { code: '22P02' } });
    expect(resolveError(err)).toEqual({ status: 500, key: 'common.internal' });
  });

  test.each([
    ['22P02', 'en', en.common.invalidId],
    ['22P02', 'es', es.common.invalidId],
    ['22003', 'en', en.common.invalidId],
    ['22003', 'es', es.common.invalidId]
  ])('%s responde 400 en JSON traducido (%s) sin detalles de Postgres', async (code, lang, expected) => {
    const res = await request(buildApp(pgError(code, 'detalle interno de postgres'))).get(`/api/users/id-invalido?lang=${lang}`);
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ message: expected });
  });
});

describe('email único en User', () => {
  test('el modelo define el índice único users_email_unique sobre email', () => {
    expect(User.options.indexes).toEqual([
      expect.objectContaining({ name: 'users_email_unique', unique: true, fields: ['email'] })
    ]);
    // no va como unique: true en el campo para que sync({ alter: true }) no lo repita
    expect(User.getAttributes().email.unique).toBeUndefined();
  });

  // asi arma sequelize el error cuando postgres responde 23505 por el indice
  function duplicateEmailError() {
    const pg = Object.assign(new Error('duplicate key value violates unique constraint "users_email_unique"'), {
      code: '23505',
      detail: 'Key (email)=(repetido@example.com) already exists.'
    });
    return new UniqueConstraintError({ parent: pg, fields: { email: 'repetido@example.com' } });
  }

  test('el email repetido (23505) se convierte en 400 common.duplicate', () => {
    expect(resolveError(duplicateEmailError())).toEqual({ status: 400, key: 'common.duplicate' });
  });

  test.each([
    ['en', en.common.duplicate],
    ['es', es.common.duplicate]
  ])('POST con email repetido responde 400 traducido (%s)', async (lang, expected) => {
    const app = express();
    app.use(i18n.init);
    app.post('/api/users', (req, res, next) => next(duplicateEmailError()));
    app.use(errorHandler);
    const res = await request(app).post(`/api/users?lang=${lang}`);
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ message: expected });
  });
});

// app con vistas pug: la ruta (no /api) manda al errorHandler el error que le pasemos
function buildSsrApp(err) {
  const app = express();
  app.set('views', path.join(__dirname, '..', 'views'));
  app.set('view engine', 'pug');
  app.use(i18n.init);
  app.use(viewLocals);
  app.get('/falla', (req, res, next) => next(err));
  app.use(errorHandler);
  return app;
}

describe('errorHandler: vista SSR errors/400 muestra el código HTTP', () => {
  test.each([400, 409, 422])('%i devuelve el código y lo muestra en el encabezado', async (status) => {
    const res = await request(buildSsrApp(createError(status))).get('/falla?lang=es');
    expect(res.statusCode).toBe(status);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toMatch(new RegExp(`<h2 class="fw-bold">${status} - `));
  });

  test('el encabezado incluye el título traducido junto al código (es y en)', async () => {
    const [esRes, enRes] = await Promise.all([
      request(buildSsrApp(createError(409))).get('/falla?lang=es'),
      request(buildSsrApp(createError(409))).get('/falla?lang=en')
    ]);
    expect(esRes.text).toContain(`409 - ${es.common.badRequest}`);
    expect(enRes.text).toContain(`409 - ${en.common.badRequest}`);
  });

  test('un error con messageKey propio usa su traducción y conserva el código', async () => {
    const err = createError(422);
    err.messageKey = 'common.validation';
    const res = await request(buildSsrApp(err)).get('/falla?lang=es');
    expect(res.statusCode).toBe(422);
    expect(res.text).toContain(`422 - ${es.common.validation}`);
  });

  test('el status dinámico no se queda fijo en 400', async () => {
    const res = await request(buildSsrApp(createError(422))).get('/falla?lang=es');
    expect(res.text).not.toMatch(/<h2 class="fw-bold">400 - /);
  });

  test('403 y 404 siguen usando sus propias vistas con su código', async () => {
    const forbidden = await request(buildSsrApp(createError(403))).get('/falla?lang=es');
    const notFound = await request(buildSsrApp(createError(404))).get('/falla?lang=es');
    expect(forbidden.text).toMatch(/<h2 class="fw-bold">403 - /);
    expect(notFound.text).toMatch(/<h2 class="fw-bold">404 - /);
  });
});
