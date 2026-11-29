const mongoose = require('mongoose');
const { formatMoney, formatCents, formatDate, formatDateTime } = require('../../utils/format');

// Intl usa espacios especiales en algunas fechas, los cambiamos por espacios normales
function clean(text) {
  return text.replace(/\s/g, ' ');
}

describe('formatMoney', () => {
  test('formatea un numero en es y en en', () => {
    expect(formatMoney(1234.5, 'es')).toBe('$1,234.50');
    expect(formatMoney(1234.5, 'en')).toBe('MX$1,234.50');
  });

  test('acepta texto como el DECIMAL de Sequelize', () => {
    expect(formatMoney('1299.00', 'es')).toBe('$1,299.00');
    expect(formatMoney('1299.00', 'en')).toBe('MX$1,299.00');
  });

  test('acepta Decimal128 de Mongoose', () => {
    const amount = mongoose.Types.Decimal128.fromString('2499.90');
    expect(formatMoney(amount, 'es')).toBe('$2,499.90');
    expect(formatMoney(amount, 'en')).toBe('MX$2,499.90');
  });

  test('acepta Decimal128 despues de pasar por JSON', () => {
    const amount = JSON.parse(JSON.stringify(mongoose.Types.Decimal128.fromString('10.5')));
    expect(formatMoney(amount, 'es')).toBe('$10.50');
  });

  test('cero se formatea normal', () => {
    expect(formatMoney(0, 'es')).toBe('$0.00');
  });

  test('un idioma desconocido usa el idioma por defecto', () => {
    expect(formatMoney(100, 'fr')).toBe(formatMoney(100, 'en'));
    expect(formatMoney(100)).toBe(formatMoney(100, 'en'));
  });

  test.each([null, undefined, '', '   ', 'abc', NaN, Infinity, {}, [], true])(
    'regresa texto vacio con %p',
    (value) => {
      expect(formatMoney(value, 'es')).toBe('');
    }
  );
});

describe('formatCents', () => {
  test('convierte centavos a pesos', () => {
    expect(formatCents(129900, 'es')).toBe('$1,299.00');
    expect(formatCents(129900, 'en')).toBe('MX$1,299.00');
    expect(formatCents(5, 'es')).toBe('$0.05');
  });

  test('regresa texto vacio si no es valido', () => {
    expect(formatCents(null, 'es')).toBe('');
    expect(formatCents(undefined, 'es')).toBe('');
    expect(formatCents('abc', 'es')).toBe('');
  });
});

describe('formatDate y formatDateTime', () => {
  // 03:00 en UTC del 15 de enero son las 21:00 del 14 de enero en Chihuahua
  const date = new Date('2025-01-15T03:00:00Z');

  test('formatDate usa la zona de Chihuahua', () => {
    expect(clean(formatDate(date, 'es'))).toBe('14 ene 2025');
    expect(clean(formatDate(date, 'en'))).toBe('Jan 14, 2025');
  });

  test('formatDateTime usa la zona de Chihuahua', () => {
    expect(clean(formatDateTime(date, 'es'))).toBe('14 ene 2025, 9:00 p.m.');
    expect(clean(formatDateTime(date, 'en'))).toBe('Jan 14, 2025, 9:00 PM');
  });

  test('acepta texto ISO', () => {
    expect(clean(formatDate('2025-01-15T03:00:00Z', 'es'))).toBe('14 ene 2025');
  });

  test('un idioma desconocido usa el idioma por defecto', () => {
    expect(formatDate(date, 'fr')).toBe(formatDate(date, 'en'));
  });

  test.each([null, undefined, '', 'no es fecha', new Date('x'), {}])(
    'regresa texto vacio con %p',
    (value) => {
      expect(formatDate(value, 'es')).toBe('');
      expect(formatDateTime(value, 'es')).toBe('');
    }
  );
});
