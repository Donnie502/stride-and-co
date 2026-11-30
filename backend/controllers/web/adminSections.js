'use strict';

const service = require('../../services/adminSections.service');

const fullName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : '');

// Crea un handler GET: carga los datos, y renderiza admin/<key> con título y meta traducidos.
function page(key, load) {
  return async (req, res, next) => {
    try {
      const data = await load(res);
      return res.render(`admin/${key}`, {
        title: res.__(`admin.${key}.title`),
        metaDescription: res.__(`admin.${key}.meta_description`),
        currentPath: `/admin/${key}`,
        ...data
      });
    } catch (err) {
      return next(err);
    }
  };
}

const variants = page('variants', async () => {
  const rows = await service.listVariants();
  return {
    variants: rows.map((v) => ({
      id: v.id,
      sku: v.sku,
      product: v.product ? v.product.name : '—',
      size: v.size,
      color: v.color
    }))
  };
});

const inventory = page('inventory', async () => {
  const rows = await service.listInventory();
  return {
    items: rows.map((i) => {
      const stock = Number(i.stock) || 0;
      const reserved = Number(i.reserved) || 0;
      const variant = i.product_variant || {};
      return {
        id: i.id,
        sku: variant.sku || '—',
        product: variant.product ? variant.product.name : '—',
        stock,
        reserved,
        available: Math.max(0, stock - reserved)
      };
    })
  };
});

const customers = page('customers', async () => {
  const rows = await service.listCustomers();
  return {
    customers: rows.map((c) => ({
      id: String(c._id),
      name: fullName(c.user) || '—',
      email: c.email || '—',
      phone: c.phone || '—',
      addresses: Array.isArray(c.addresses) ? c.addresses.length : 0,
      orders: c.orderCount || 0
    }))
  };
});

const users = page('users', async () => {
  const rows = await service.listUsers();
  return {
    users: rows.map((u) => ({
      id: u.id,
      name: fullName(u),
      email: u.email,
      role: u.role ? u.role.name : '—',
      active: !!u.active
    }))
  };
});

const roles = page('roles', async () => {
  const rows = await service.listRoles();
  return {
    roles: rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description || '',
      permissions: (r.permissions || []).map((p) => p.key).sort()
    }))
  };
});

module.exports = { variants, inventory, customers, users, roles };
