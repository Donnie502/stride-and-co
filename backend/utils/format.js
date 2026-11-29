// idioma de la app -> locale de Intl
const LOCALES = { es: 'es-MX', en: 'en-US' };
// mismo idioma por defecto que config/i18n.js
const DEFAULT_LANG = 'en';
// zona horaria de la tienda, para que en el servidor no salga en UTC
const TIME_ZONE = 'America/Chihuahua';

function getLocale(locale) {
    return LOCALES[locale] || LOCALES[DEFAULT_LANG];
}

// convierte el importe a numero, regresa null si no sirve
// acepta numero, texto (DECIMAL de Sequelize) y Decimal128 de Mongoose
function toNumber(value) {
    if (value === null || value === undefined) return null;
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;

    let text = '';
    if (typeof value === 'string') {
        text = value.trim();
    } else if (typeof value === 'object' && value._bsontype === 'Decimal128') {
        text = value.toString();
    } else if (typeof value === 'object' && typeof value.$numberDecimal === 'string') {
        // Decimal128 despues de pasar por JSON
        text = value.$numberDecimal;
    }

    // Number('') da 0, por eso se revisa antes
    if (text === '') return null;
    const number = Number(text);
    return Number.isFinite(number) ? number : null;
}

// convierte la fecha a Date, regresa null si no sirve
function toDate(value) {
    if (value === null || value === undefined || value === '') return null;
    if (!(value instanceof Date) && typeof value !== 'string' && typeof value !== 'number') return null;

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

// importe en pesos, por ejemplo $1,234.50
function formatMoney(value, locale) {
    const number = toNumber(value);
    if (number === null) return '';

    return new Intl.NumberFormat(getLocale(locale), { style: 'currency', currency: 'MXN' }).format(number);
}

// los totales de la bolsa vienen en centavos
function formatCents(cents, locale) {
    const number = toNumber(cents);
    if (number === null) return '';

    return formatMoney(number / 100, locale);
}

// solo la fecha, por ejemplo 14 ene 2025
function formatDate(value, locale) {
    const date = toDate(value);
    if (!date) return '';

    return new Intl.DateTimeFormat(getLocale(locale), {
        dateStyle: 'medium',
        timeZone: TIME_ZONE
    }).format(date);
}

// fecha y hora, por ejemplo 14 ene 2025, 9:00 p.m.
function formatDateTime(value, locale) {
    const date = toDate(value);
    if (!date) return '';

    return new Intl.DateTimeFormat(getLocale(locale), {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: TIME_ZONE
    }).format(date);
}

module.exports = { formatMoney, formatCents, formatDate, formatDateTime };
