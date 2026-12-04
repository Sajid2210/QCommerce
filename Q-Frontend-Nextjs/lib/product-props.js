import { storeProps } from './store-props';
import { relatedShelf } from './shelves.mjs';
export async function productProps(context) {
  const result = await storeProps(context);
  if (result.props.unavailable) return result;
  const path = context.resolvedUrl.split('?')[0].replace(/\/$/, '');
  const product = result.props.products.find((p) => p.path === path);
  if (!product) return { notFound: true };
  const origin = process.env.STORE_ORIGIN || 'http://127.0.0.1:3000';
  const response = await fetch(origin + '/api/products/' + product.id + '/reviews', {
    cache: 'no-store',
  });
  if (!response.ok) throw Error('Unable to load product reviews');
  return { props: { ...result.props, productId: product.id, shelves:{related:relatedShelf(result.props.products,product)}, reviews: await response.json() } };
}
