const attributionKey = 'quesec.adClick';
export function rememberAdClick() {
  try {
    if (navigator.globalPrivacyControl) {localStorage.removeItem(attributionKey);return;}
    const params=new URLSearchParams(location.search);
    if(params.get('utm_source')!=='meta' || params.get('utm_medium')!=='paid_social') return;
    const click={campaign:params.get('utm_campaign'),adset:params.get('utm_term'),ad:params.get('utm_content')};
    if(Object.values(click).every(id=>/^\d{1,30}$/.test(id||''))) localStorage.setItem(attributionKey,JSON.stringify({...click,at:Date.now()}));
  } catch { /* Browser storage is optional. */ }
}
export function checkoutAttribution() {
  try {
    if(navigator.globalPrivacyControl) return;
    const click=JSON.parse(localStorage.getItem(attributionKey));
    if(click && Date.now()-click.at<=7*86400000) return click;
  } catch { /* Checkout also works without a stored click. */ }
}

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
  const categories=[...new Set(items.map(i=>i.product.categoryId).filter(Boolean))];
  return {category_keys:'|'+categories.join('|')+'|',content_type: 'product', currency: 'INR', value,
    contents: items.map(({product, qty}) => ({id: String(product.id), quantity: qty, item_price: product.price}))};
}

export function trackActivity(name, data, details) {
  const tracking = trackingContext();
  if (!tracking) return;
  pixelEvent(name, data, tracking.id);
  void fetch('/api/meta/activity', {method:'POST', headers:{'Content-Type':'application/json'},
    credentials:'same-origin', keepalive:true, body:JSON.stringify({name, tracking, ...details})}).catch(() => {});
}
