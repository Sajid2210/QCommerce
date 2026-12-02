export function trackingContext() {
  if (navigator.globalPrivacyControl || !window.crypto?.randomUUID) return null;
  return {id: crypto.randomUUID(), path: location.pathname};
}

export function pixelEvent(name, data, id) {
  if (!id || navigator.globalPrivacyControl) return;
  try { window.fbq?.('track', name, data, {eventID: id}); }
  catch { /* Analytics must not interrupt shopping. */ }
}

export function itemData(items, value) {
  return {content_type: 'product', currency: 'INR', value,
    contents: items.map(({product, qty}) => ({id: String(product.id), quantity: qty, item_price: product.price}))};
}

export function trackActivity(name, data, details) {
  const tracking = trackingContext();
  if (!tracking) return;
  pixelEvent(name, data, tracking.id);
  void fetch('/api/meta/activity', {method:'POST', headers:{'Content-Type':'application/json'},
    credentials:'same-origin', keepalive:true, body:JSON.stringify({name, tracking, ...details})}).catch(() => {});
}
