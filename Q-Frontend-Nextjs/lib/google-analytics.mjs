const overrideId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim();
export const measurementId = overrideId || 'G-2ELK1PBSNW';

export const analyticsScript = /^G-[A-Z0-9]+$/.test(measurementId) ? `
  (function () {
    if (navigator.globalPrivacyControl) return;
    function clean(raw) {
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
    window.dataLayer ||= [];
    window.gtag ||= function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', '${measurementId}', {
      page_location: clean(location.href),
      page_referrer: clean(document.referrer)
    });
    // Local previews queue events for inspection without sending test traffic.
    if (!${Boolean(overrideId)} && !(${process.env.NODE_ENV === 'production'} &&
        ['quesecrides.com', 'www.quesecrides.com'].includes(location.hostname))) return;
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=${measurementId}';
    document.head.appendChild(script);
  })();
` : '';

export function trackShopEvent(name, items, value, extra = {}) {
  if (typeof window === 'undefined' || navigator.globalPrivacyControl || !window.gtag) return;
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
