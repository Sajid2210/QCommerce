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

export async function purchaseProps(context, page) {
  context.res.setHeader('Cache-Control', 'private, no-store');
  const origin = process.env.STORE_ORIGIN || 'http://127.0.0.1:3000';
  const cookie = (context.req.headers.cookie || '').split(';').map(s => s.trim())
    .filter(s => /^quesec_(?:cart|customer)=[a-f0-9]{64}$/.test(s)).join('; ');
  const summaryRequest = async () => {
    const response = await fetch(origin + '/api/' + page + '/summary', {
      headers: {cookie}, cache: 'no-store', redirect: 'error'
    });
    if (!response.ok) throw Error('Cart unavailable');
    const cookies = response.headers.getSetCookie();
    if (cookies.length) context.res.setHeader('Set-Cookie', cookies);
    return response.json();
  };
  const [result, purchase] = await Promise.all([storeProps(context), summaryRequest().catch(() => null)]);
  return {props: {...result.props, purchase}};
}
