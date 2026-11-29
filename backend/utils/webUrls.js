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

module.exports = { getSafeRedirectUrl, withLocale };
