export const amazonUrl = process.env.NEXT_PUBLIC_AMAZON_URL || 'https://www.amazon.in/s?k=Quesec+Rides';
export const bikeTypes = ['Mountain', 'Road', 'City', 'Electric', 'Dirt'];
export const scopes = ['All products', 'All bikes', ...bikeTypes, 'Accessories'];
export const sorts = { featured: 'Featured', low: 'Price: low to high', high: 'Price: high to low' };
export const money = (amount) => '₹' + amount.toLocaleString('en-IN');
export const photo = (p) => p.images?.[0]?.src || p.images?.[0] || (Array.isArray(p.images) ? '/media/quesec-logo-desktop.png' : '/media/product-' + p.id + '.jpg');
export function collectionPath(c,cats){const parent=cats.find(v=>v.id===c.parent);return '/'+(parent?parent.slug+'/':'')+c.slug}
export function categoryPath(type) {
  if (type === 'Accessories') return '/accessories';
  if (type === 'All products') return '/catalog';
  if (type === 'All bikes') return '/bikes';
  return '/bikes/' + type.toLowerCase() + '-bikes';
}
export function matches(p, type, query = '') {
  const inScope =
    type === 'All products' ||
    (type === 'All bikes' ? p.collectionPath ? p.collectionPath.split('/')[1]===p.bikesSlug : p.category !== 'Accessories' : p.category === type);
  return (
    inScope &&
    [p.name, p.category, p.spec, p.series].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  );
}
export function searchProducts(products, query) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return products.filter(p => {
    const fields = [p.name, p.category, p.collectionPath, p.series, p.spec, p.sku, p.model, p.type,
      ...(p.colors || []).map(c => c.name)].join(' ').toLowerCase().replace(/[-/]/g, ' ');
    return words.every(word => fields.includes(word));
  });
}
export function sorted(list, order) {
  return order === 'low'
    ? [...list].sort((a, b) => a.price - b.price)
    : order === 'high'
      ? [...list].sort((a, b) => b.price - a.price)
      : list;
}
export async function storeRequest(path, data, signal) {
  const response = await fetch('/api/' + path, {
    signal,
    credentials: 'same-origin',
    cache: 'no-store',
    ...(data === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || 'Unable to update the store.');
  return result;
}
