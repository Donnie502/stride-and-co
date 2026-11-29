const createError = require('http-errors');
const { Product, ProductVariant, Inventory } = require('../models/sql');

// maximo de lineas distintas en la bolsa
const MAX_LINES = 30;

// valor maximo de un integer en postgres
const MAX_INT = 2147483647;

// envio gratis por ahora
const SHIPPING_CENTS = 0;

// error 400 cuando el id o la cantidad no son validos
const invalidData = () => createError(400, { messageKey: 'common.validation' });

// error 404 cuando la variante no existe o no esta activa
const variantNotFound = () => createError(404, { messageKey: 'variants.notFound' });

// error 404 cuando se quiere cambiar una linea que no esta en la bolsa
const lineNotFound = () => createError(404, { messageKey: 'common.notFound' });

// ---- lectura y limpieza de la cookie ----

// regresa el numero si es un entero positivo, si no regresa null
// acepta numeros y textos con solo digitos (los formularios mandan texto)
function toPositiveInt(value) {
  let number = null;

  if (typeof value === 'number') number = value;
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) number = Number(value.trim());

  if (!Number.isInteger(number) || number < 1 || number > MAX_INT) return null;
  return number;
}

// convierte el contenido de la cookie en una lista limpia de { variantId, quantity }
// si algo viene mal se ignora, nunca truena
function parseCart(raw) {
  let data = raw;

  // la cookie puede llegar como texto json
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(data)) return [];

  const lines = [];

  for (const item of data) {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) continue;

    const variantId = toPositiveInt(item.variantId);
    const quantity = toPositiveInt(item.quantity);
    if (variantId === null || quantity === null) continue;

    // si la variante ya esta se suman las cantidades
    const existing = lines.find(line => line.variantId === variantId);
    if (existing) {
      existing.quantity = Math.min(existing.quantity + quantity, MAX_INT);
      continue;
    }

    if (lines.length >= MAX_LINES) continue;

    // solo se guardan estos dos campos, lo demas (precio, nombre...) se ignora
    lines.push({ variantId, quantity });
  }

  return lines;
}

// texto que se guarda en la cookie
function serializeCart(lines) {
  return JSON.stringify(parseCart(lines));
}

// ---- consultas ----

// trae varias variantes con su producto e inventario en una sola consulta
function findVariants(ids) {
  if (ids.length === 0) return Promise.resolve([]);

  return ProductVariant.findAll({
    where: { id: ids },
    include: [
      { model: Product, as: 'product' },
      { model: Inventory, as: 'inventory' }
    ]
  });
}

// la variante sirve si existe y ella y su producto estan activos
function isActive(variant) {
  return Boolean(variant && variant.active && variant.product && variant.product.active);
}

// disponible = stock - reserved, nunca menor a 0
function availableOf(variant) {
  const inventory = variant.inventory;
  if (!inventory) return 0;

  const available = (Number(inventory.stock) || 0) - (Number(inventory.reserved) || 0);
  return Math.max(available, 0);
}

// busca una variante activa y regresa cuanto hay disponible
async function findActiveVariant(variantId) {
  const [variant] = await findVariants([variantId]);
  if (!isActive(variant)) throw variantNotFound();

  return { variant, available: availableOf(variant) };
}

// ---- dinero en centavos ----

// el precio llega de la base como texto, por ejemplo '1299.99'
function toCents(price) {
  return Math.round(Number(price) * 100);
}

// de centavos a texto con dos decimales para mostrarlo
function formatCents(cents) {
  return (cents / 100).toFixed(2);
}

// ---- cambios a la bolsa ----

// agrega piezas de una variante, si ya estaba se suman
async function addItem(raw, variantId, quantity = 1) {
  const id = toPositiveInt(variantId);
  const amount = toPositiveInt(quantity);
  if (id === null || amount === null) throw invalidData();

  const lines = parseCart(raw);
  const existing = lines.find(line => line.variantId === id);

  // no se pueden pasar de 30 lineas
  if (!existing && lines.length >= MAX_LINES) throw invalidData();

  const newQuantity = (existing ? existing.quantity : 0) + amount;

  const { available } = await findActiveVariant(id);
  if (newQuantity > available) throw invalidData();

  if (existing) {
    existing.quantity = newQuantity;
  } else {
    lines.push({ variantId: id, quantity: newQuantity });
  }

  return lines;
}

// cambia la cantidad de una linea, con 0 se quita
async function updateItem(raw, variantId, quantity) {
  const id = toPositiveInt(variantId);
  if (id === null) throw invalidData();

  // 0 tambien cuenta como cantidad valida aqui
  const amount = quantity === 0 || quantity === '0' ? 0 : toPositiveInt(quantity);
  if (amount === null) throw invalidData();

  const lines = parseCart(raw);
  const existing = lines.find(line => line.variantId === id);
  if (!existing) throw lineNotFound();

  if (amount === 0) {
    return lines.filter(line => line.variantId !== id);
  }

  const { available } = await findActiveVariant(id);
  if (amount > available) throw invalidData();

  existing.quantity = amount;
  return lines;
}

// quita una linea de la bolsa
function removeItem(raw, variantId) {
  const id = toPositiveInt(variantId);
  return parseCart(raw).filter(line => line.variantId !== id);
}

// ---- detalle de la bolsa ----

// arma el detalle con datos de la base y regresa tambien la bolsa corregida
async function getCartDetail(raw) {
  const lines = parseCart(raw);
  const variants = await findVariants(lines.map(line => line.variantId));

  const items = [];
  const removed = [];
  const cart = [];
  let subtotalCents = 0;
  let totalItems = 0;

  for (const line of lines) {
    const variant = variants.find(v => Number(v.id) === line.variantId);

    // ya no existe o esta inactiva: se quita
    if (!isActive(variant)) {
      removed.push(line.variantId);
      continue;
    }

    const available = availableOf(variant);

    // sin existencias: tambien se quita
    if (available === 0) {
      removed.push(line.variantId);
      continue;
    }

    // si pide mas de lo que hay se ajusta y se marca
    const adjusted = line.quantity > available;
    const quantity = adjusted ? available : line.quantity;

    // el precio siempre sale del producto, nunca de la cookie
    const unitPriceCents = toCents(variant.product.price);
    const lineTotalCents = unitPriceCents * quantity;

    items.push({
      variantId: line.variantId,
      name: variant.product.name,
      sku: variant.sku,
      size: variant.size,
      color: variant.color,
      unitPriceCents,
      quantity,
      available,
      lineTotalCents,
      adjusted
    });

    cart.push({ variantId: line.variantId, quantity });
    subtotalCents += lineTotalCents;
    totalItems += quantity;
  }

  const shippingCents = SHIPPING_CENTS;

  return {
    items,
    removed,
    subtotalCents,
    shippingCents,
    totalCents: subtotalCents + shippingCents,
    totalItems,
    // bolsa ya corregida para volver a guardar la cookie
    cart
  };
}

module.exports = {
  MAX_LINES,
  parseCart,
  serializeCart,
  addItem,
  updateItem,
  removeItem,
  getCartDetail,
  toCents,
  formatCents
};
