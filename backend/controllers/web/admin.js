'use strict';

const dashboardService = require('../../services/dashboard.service');

function decimalToNumber(val) {
  if (val === null || val === undefined) return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'object' && typeof val.toString === 'function') {
    const parsed = Number(val.toString());
    return Number.isFinite(parsed) ? parsed : 0;
  }
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getLatestStatus(order) {
  const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
  if (history.length === 0) return 'PENDING';
  const sorted = [...history].sort(
    (a, b) => new Date(b.changedAt || 0) - new Date(a.changedAt || 0)
  );
  return sorted[0].status || 'PENDING';
}

// Muestra el estado en el idioma activo (PAID -> "Pagado"); si no hay traducción, el valor tal cual.
function translateStatus(status, res) {
  const key = `admin.dashboard.status.${status}`;
  const label = res.__(key);
  return label === key ? status : label;
}

function formatCurrency(amount, locale) {
  const lang = (locale || 'es').startsWith('en') ? 'en-US' : 'es-MX';
  return new Intl.NumberFormat(lang, {
    style: 'currency',
    currency: 'MXN'
  }).format(Number(amount) || 0);
}

async function dashboard(req, res, next) {
  try {
    const locale = typeof req.getLocale === 'function' ? req.getLocale() : (req.locale || 'es');
    const summary = await dashboardService.getSummary();

    const formattedOrders = (summary.recentOrders || []).map((order) => {
      const idStr = String(order._id || order.id || '');
      const totalNum = decimalToNumber(order.totals && order.totals.total);
      const status = getLatestStatus(order);
      return {
        id: idStr,
        code: order.code || `#${idStr.slice(-6).toUpperCase()}`,
        total: totalNum,
        formattedTotal: formatCurrency(totalNum, locale),
        status,
        statusLabel: translateStatus(status, res)
      };
    });

    return res.render('admin/dashboard', {
      title: res.__('admin.dashboard.title'),
      metaDescription: res.__('admin.dashboard.meta_description'),
      currentPath: '/admin',
      totals: summary.totals,
      recentOrders: formattedOrders
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  dashboard,
  decimalToNumber,
  getLatestStatus,
  formatCurrency
};