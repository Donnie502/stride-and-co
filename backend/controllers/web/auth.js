const authService = require('../../services/auth.service');
const {
  getSafeRedirectUrl,
  withLocale
} = require('../../utils/webUrls');

function redirectWithLocale(req, url) {
  const safeUrl = getSafeRedirectUrl(url);

  if (typeof req.query.lang === 'string') {
    return withLocale(safeUrl, req.getLocale());
  }

  return safeUrl;
}

function showLoginForm(req, res) {
  if (res.locals.currentUser) {
    return res.redirect(redirectWithLocale(req, '/'));
  }

  if (req.cookies && req.cookies.access_token) {
    res.clearCookie('access_token');
  }

  const redirectTo = getSafeRedirectUrl(
    req.query.redirectTo || req.body?.redirectTo
  );

  res.render('auth/login', {
    title: req.__('auth.loginTitle'),
    metaDescription: req.__('auth.loginMetaDescription'),
    email: req.app.get('env') === 'development' ? 'admin@demo.stride.example' : '',
    showDemo: req.app.get('env') === 'development',
    redirectTo,
    error: null
  });
}

async function login(req, res, next) {
  const { email, password, redirectTo: bodyRedirect } = req.body;

  const redirectTo = redirectWithLocale(
    req,
    bodyRedirect || req.query.redirectTo
  );

  try {
    const { token } =
      await authService.authenticateCredentials(email, password);

    res.cookie('access_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000
    });

    return res.redirect(redirectTo);
  } catch (err) {
    if (err.status === 400 || err.status === 401) {
      const errorMsg = err.message === 'credentialsRequired'
        ? req.__('auth.credentialsRequired')
        : req.__('auth.invalidCredentials');

      return res.status(400).render('auth/login', {
        title: req.__('auth.loginTitle'),
        metaDescription: req.__('auth.loginMetaDescription'),
        email: email || '',
        showDemo: req.app.get('env') === 'development',
        redirectTo,
        error: errorMsg
      });
    }

    next(err);
  }
}

function logout(req, res) {
  res.clearCookie('access_token');
  res.redirect(redirectWithLocale(req, '/'));
}

module.exports = {
  showLoginForm,
  login,
  logout
};
