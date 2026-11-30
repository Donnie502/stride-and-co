'use strict';

const BASE_URL = 'http://stride.local';

function hasUnsafeCharacters(value) {
  return value.includes('\\') || Array.from(value).some((char) => {
    const code = char.charCodeAt(0);
    return code <= 31 || code === 127;
  });
}

function getSafeRedirectUrl(value) {
  if (
    typeof value !== 'string' ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    hasUnsafeCharacters(value)
  ) {
    return '/';
  }

  try {
    const url = new URL(value, BASE_URL);

    if (
      url.origin !== BASE_URL ||
      url.pathname.startsWith('//')
    ) {
      return '/';
    }

    return url.pathname + url.search + url.hash;
  } catch {
    return '/';
  }
}

function withLocale(value, locale) {
  const url = new URL(getSafeRedirectUrl(value), BASE_URL);

  url.searchParams.set('lang', locale === 'es' ? 'es' : 'en');

  return url.pathname + url.search + url.hash;
}

// Solo URLs de paginas publicas conocidas, con un origen configurado.
function getSeoLinks(value, locale, siteUrl = process.env.PUBLIC_SITE_URL) {
  if (!siteUrl || typeof value !== 'string' || !value.startsWith('/') ||
      value.startsWith('//') || hasUnsafeCharacters(value)) return null;

  try {
    const site = new URL(siteUrl);
    if (!['http:', 'https:'].includes(site.protocol) || site.username ||
        site.password || site.pathname !== '/' || site.search || site.hash) {
      return null;
    }

    const source = new URL(value, BASE_URL);
    if (source.origin !== BASE_URL) return null;
    const path = source.pathname.toLowerCase().replace(/\/$/, '') || '/';
    const detailMatch = /^\/products\/([1-9]\d*)$/.exec(path);
    const isProductDetail = detailMatch &&
      Number(detailMatch[1]) <= 2147483647;

    if (!['/', '/products'].includes(path) && !isProductDetail) {
      return null;
    }

    function localized(lang) {
      const url = new URL(path, site.origin);
      url.searchParams.set('lang', lang);
      if (path === '/products') {
        for (const key of ['q', 'category', 'page']) {
          const param = source.searchParams.get(key)?.trim();
          if (param && !(key === 'page' && param === '1')) {
            url.searchParams.set(key, param);
          }
        }
      }
      return url.href;
    }

    const es = localized('es');
    const en = localized('en');
    return { canonical: locale === 'es' ? es : en, es, en };
  } catch {
    return null;
  }
}

module.exports = { getSafeRedirectUrl, withLocale, getSeoLinks };
