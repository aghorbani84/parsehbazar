// Public information ONLY. Never put tokens, banking information or identity documents here.
export const merchant = {
  publicName: '',
  phone: '',
  email: '',
  address: '',
  hours: '',
  about: '',
  domain: '', // exact public hostname, no https://, path or wildcard
  shipping: { cities: [], feeToman: null, estimate: '' },
  returns: '',
  warranty: '',
  terms: '',
  privacy: '',
  enamad: { verifyUrl: '', imageUrl: '', code: '' } // public values from YOUR domain's official snippet, after issue
};
const filled = (s) => typeof s === 'string' && s.trim().length > 0;
export function sameShopHost(shop, pageURL) {
  try {
    const u = new URL(pageURL);
    return (
      u.protocol === 'https:' &&
      !!shop.domain &&
      !u.port &&
      u.hostname === shop.domain.trim().toLowerCase()
    );
  } catch {
    return false;
  }
}
export function publicPhone(s) {
  const digits = String(s || '')
    .replace(/[۰-۹]/g, (n) => String(n.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (n) => String(n.charCodeAt(0) - 1632))
    .replace(/[\s()-]/g, '');
  return /^\+?\d{8,15}$/.test(digits) ? digits : '';
}
export function sellerComplete(shop) {
  return (
    [
      shop.publicName,
      publicPhone(shop.phone),
      shop.address,
      shop.domain,
      shop.about,
      shop.shipping?.estimate,
      shop.returns,
      shop.warranty,
      shop.terms,
      shop.privacy
    ].every(filled) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(shop.email) &&
    Array.isArray(shop.shipping.cities) &&
    shop.shipping.cities.length > 0 &&
    shop.shipping.cities.every(filled) &&
    Number.isSafeInteger(shop.shipping.feeToman) &&
    shop.shipping.feeToman >= 0 &&
    shop.shipping.feeToman <= 100000000
  );
}
export function officialBadge(shop, pageURL) {
  if (!sameShopHost(shop, pageURL)) return null;
  try {
    const verify = new URL(shop.enamad.verifyUrl),
      image = new URL(shop.enamad.imageUrl);
    const official = (u) =>
      u.origin === 'https://trustseal.enamad.ir' && !u.username && !u.password && !u.hash;
    const id = verify.searchParams.get('id');
    if (
      !official(verify) ||
      !official(image) ||
      !/^\d+$/.test(id || '') ||
      id !== image.searchParams.get('id') ||
      verify.pathname !== '/' ||
      image.pathname.toLowerCase() !== '/logo.aspx'
    )
      return null;
    return { verify: verify.href, image: image.href, code: shop.enamad.code || '' };
  } catch {
    return null;
  }
}
