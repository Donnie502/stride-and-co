'use strict';

const createError = require('http-errors');
const orderService = require('../../services/order.service');
const { withLocale } = require('../../utils/webUrls');

const NOTE_MAX_LENGTH = 500;

async function list(req, res, next) {
  try {
    const status = req.query.status === undefined ? '' : req.query.status;
    if (typeof status !== 'string' ||
        (status !== '' && !orderService.STATUSES.includes(status))) {
      throw createError(400, { messageKey: 'common.validation' });
    }

    const orders = await orderService.listForAdmin({ status });
    res.set('Cache-Control', 'no-store');
    return res.render('admin/orders/index', {
      title: req.__('admin.orders.title'),
      metaDescription: req.__('admin.orders.metaDescription'),
      orders,
      statuses: orderService.STATUSES,
      selectedStatus: status
    });
  } catch (err) {
    return next(err);
  }
}

async function renderDetail(req, res, { error = null, values = null } = {}) {
  const detail = await orderService.getOrderDetail(req.params.id);
  res.set('Cache-Control', 'no-store');
  return res.status(error ? 400 : 200).render('admin/orders/detail', {
    title: req.__('admin.orders.detailTitle'),
    metaDescription: req.__('admin.orders.detailMeta'),
    ...detail,
    statuses: orderService.STATUSES,
    values: values || { status: detail.status || '', note: '' },
    noteMaxLength: NOTE_MAX_LENGTH,
    formError: error,
    success: !error && req.query.success === 'statusChanged'
  });
}

async function detail(req, res, next) {
  try {
    return await renderDetail(req, res);
  } catch (err) {
    return next(err);
  }
}

async function changeStatus(req, res, next) {
  try {
    const { status, note = '' } = req.body || {};
    const values = {
      status: typeof status === 'string' ? status : '',
      note: typeof note === 'string' ? note : ''
    };

    if (!orderService.STATUSES.includes(status) ||
        typeof note !== 'string' || note.length > NOTE_MAX_LENGTH) {
      return await renderDetail(req, res, {
        error: req.__('admin.orders.invalidForm'),
        values
      });
    }

    await orderService.changeStatus(req.params.id, {
      status,
      changedById: req.user.id,
      note: note.trim()
    });

    return res.redirect(withLocale(
      `/admin/orders/${req.params.id}?success=statusChanged`,
      req.getLocale()
    ));
  } catch (err) {
    return next(err);
  }
}

module.exports = { list, detail, changeStatus };
