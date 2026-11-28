export async function storeProps(context, extra = {}) {
  const origin = process.env.STORE_ORIGIN || 'http://127.0.0.1:3000';
  try {
    const res = await fetch(origin + '/api/storefront', { cache: 'no-store' });
    if (!res.ok) throw new Error('Catalog unavailable');
    const data = await res.json();
    const pool = data.content.categories.map(category => category.id);
    const footerCategoryIds = [];
    while (pool.length && footerCategoryIds.length < 5) {
      const index = Math.floor(Math.random() * pool.length);
      footerCategoryIds.push(pool.splice(index, 1)[0]);
    }
    return { props: { ...data, content: { ...data.content, footerCategoryIds }, ...extra } };
  } catch {
    context.res.statusCode = 503;
    return { props: { products: [], unavailable: true, ...extra } };
  }
}
