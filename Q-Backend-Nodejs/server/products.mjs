const slug = value => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export function productPath(product) {
  const parent = product.category === 'Accessories' ? '/accessories/gear' : '/bikes/'+slug(product.category)+'-bikes';
  return parent+'/'+slug(product.name);
}
export async function productReviews(shop,p) {
  return shop.reviews(p.id);
}
