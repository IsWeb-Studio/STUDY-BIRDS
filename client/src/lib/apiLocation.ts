const LEGACY_API = 'https://study-birds1.onrender.com/api';
type BrowserLocation = { origin: string; hostname: string };

export function resolveApiLocation(configured?: string, browser?: BrowserLocation) {
  const local = browser && ['localhost', '127.0.0.1', '[::1]'].includes(browser.hostname);
  // Public Vercel/custom-domain visitors must never need a direct connection
  // to Render. Keep local overrides and the existing Render static mirror usable.
  if (browser && !local && !browser.hostname.endsWith('.onrender.com')) {
    return `${browser.origin}/api`;
  }
  if (configured?.trim()) {
    return new URL(configured.trim(), browser?.origin || LEGACY_API).href.replace(/\/+$/, '');
  }
  return local ? 'http://localhost:5000/api' : LEGACY_API;
}

export function resolveOwnedAssetUrl(value: string, apiOrigin: string) {
  const url = new URL(value);
  if (url.origin === new URL(LEGACY_API).origin && ['/uploads/', '/email-assets/'].some(prefix => url.pathname.startsWith(prefix))) {
    return `${apiOrigin}${url.pathname}${url.search}${url.hash}`;
  }
  return value;
}
