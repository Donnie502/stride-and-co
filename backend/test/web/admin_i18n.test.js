const fs = require('fs');
const path = require('path');

const es = require('../../locales/es.json');
const en = require('../../locales/en.json');

const ROOT = path.join(__dirname, '..', '..');

// busca una clave con notación de puntos dentro del json de un idioma
function lookup(locale, key) {
  return key.split('.').reduce((node, part) => (node && typeof node === 'object' ? node[part] : undefined), locale);
}

// todas las claves (hojas) de un objeto, en notación de puntos
function leafKeys(obj, prefix = '') {
  return Object.entries(obj).flatMap(([key, value]) => {
    const here = prefix ? `${prefix}.${key}` : key;
    return value !== null && typeof value === 'object' ? leafKeys(value, here) : [here];
  });
}

function pugFiles(dir) {
  return fs.readdirSync(dir).filter((f) => f.endsWith('.pug')).map((f) => path.join(dir, f));
}

// claves escritas como texto fijo: __('a.b.c') o res.__('a.b.c')
function literalKeys(file) {
  const source = fs.readFileSync(file, 'utf8');
  return [...source.matchAll(/__\(\s*'([\w.]+)'/g)].map((m) => m[1]);
}

const scanned = [
  ...pugFiles(path.join(ROOT, 'views', 'admin')),
  path.join(ROOT, 'views', 'layouts', 'admin.pug'),
  path.join(ROOT, 'views', 'mixins', 'table.pug'),
  path.join(ROOT, 'controllers', 'web', 'admin.js'),
  path.join(ROOT, 'controllers', 'web', 'adminSections.js')
].filter((file) => fs.existsSync(file));

// claves que arma adminSections.js con una plantilla: admin.<seccion>.title y .meta_description
const SECTIONS = ['variants', 'inventory', 'customers', 'users', 'roles'];
const sectionKeys = SECTIONS.flatMap((s) => [`admin.${s}.title`, `admin.${s}.meta_description`]);

describe('i18n del panel administrativo', () => {
  test('se revisó al menos la vista del dashboard y el layout', () => {
    const names = scanned.map((f) => path.relative(ROOT, f).split(path.sep).join('/'));
    expect(names).toEqual(expect.arrayContaining(['views/admin/dashboard.pug', 'views/layouts/admin.pug']));
  });

  describe.each([['es', es], ['en', en]])('%s', (lang, locale) => {
    test.each(scanned.map((f) => [path.relative(ROOT, f).split(path.sep).join('/'), f]))(
      '%s: todas las claves que usa existen',
      (name, file) => {
        const missing = literalKeys(file).filter((key) => typeof lookup(locale, key) !== 'string');
        expect(missing).toEqual([]);
      }
    );

    test('las claves por sección (title y meta_description) existen', () => {
      const missing = sectionKeys.filter((key) => typeof lookup(locale, key) !== 'string');
      expect(missing).toEqual([]);
    });
  });

  test('es.json y en.json tienen las mismas claves en admin y layout.admin', () => {
    const scope = (locale) => leafKeys({ admin: locale.admin, layoutAdmin: locale.layout.admin }).sort();
    expect(scope(es)).toEqual(scope(en));
  });
});
