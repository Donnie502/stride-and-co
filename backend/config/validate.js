const config = require('config');

// Secretos que no viven en git: deben venir de config/local-<NODE_ENV>.json
// (en test los trae config/test.json con valores falsos).
const REQUIRED = [
  { key: 'jwt.secret', hint: 'secreto para firmar los JWT' },
  { key: 'mongo.uri', hint: 'URI de conexion a MongoDB' }
];

function hasValue(key) {
  return config.has(key) && String(config.get(key)).trim() !== '';
}

function mensajeFaltantes(faltantes) {
  const env = process.env.NODE_ENV || 'development';
  const lineas = faltantes.map(({ key, hint }) => `  - ${key}  (${hint})`);
  const plantilla = env === 'production' ? 'local-production.example.json' : 'local-development.example.json';
  return [
    `Configuracion incompleta para NODE_ENV=${env}. Faltan:`,
    ...lineas,
    '',
    `Crea config/local-${env}.json a partir de config/${plantilla}`,
    '(ese archivo no se sube a git). Mas informacion en docs/config-and-secrets.md'
  ].join('\n');
}

// Devuelve el valor de una clave obligatoria o lanza un error claro.
function getRequired(key) {
  const item = REQUIRED.find((r) => r.key === key) || { key, hint: 'valor obligatorio' };
  if (!hasValue(key)) {
    throw new Error(mensajeFaltantes([item]));
  }
  return config.get(key);
}

// Se llama al arrancar el servidor: si falta algo, no arranca.
function validateConfig() {
  const faltantes = REQUIRED.filter((r) => !hasValue(r.key));

  // La base relacional se configura con una URI completa o con usuario + password.
  if (!hasValue('sql.uri') && !config.has('sql.password')) {
    faltantes.push({ key: 'sql.uri (o sql.password)', hint: 'conexion a PostgreSQL' });
  }

  if (faltantes.length > 0) {
    throw new Error(mensajeFaltantes(faltantes));
  }
}

module.exports = { getRequired, validateConfig };
