const measurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim();
let configured = false;

function reportUrl(raw) {
  if (!raw) return '';
  const url = new URL(raw);
  for (const key of [...url.searchParams.keys()]) {
    if (!key.startsWith('utm_') && !['gclid', 'gbraid', 'wbraid'].includes(key)) {
      url.searchParams.delete(key);
    }
  }
  url.hash = '';
  return url.href;
}

export function startGoogleAnalytics() {
  if (typeof window === 'undefined' || navigator.globalPrivacyControl || !/^G-[A-Z0-9]+$/.test(measurementId || '')) return false;
  if (configured) return true;
  window.dataLayer ||= [];
  window.gtag ||= function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', measurementId, {
    page_location: reportUrl(location.href),
    page_referrer: reportUrl(document.referrer),
  });
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
  document.head.appendChild(script);
  configured = true;
  return true;
}

export function trackShopEvent(name, items, value, extra = {}) {
  if (!startGoogleAnalytics()) return;
  window.gtag('event', name, {
    send_to: measurementId,
    currency: 'INR',
    value,
    items: items.map(({product, qty, color}) => ({
      item_id: String(product.id),
      item_name: product.name,
      price: product.price,
      quantity: qty,
      ...(color && {item_variant: color}),
    })),
    ...extra,
  });
}
