import Breadcrumb from '../components/Breadcrumb';
import Head from 'next/head';
import ProductListing from '../components/ProductListing';
import { searchProducts, sorted, sorts } from '../lib/catalog.mjs';
import { storeProps } from '../lib/store-props';

export function getServerSideProps(context) {
  const { q, sort, page } = context.query;
  return storeProps(context, {
    query: typeof q === 'string' ? q.trim() : '',
    order: Object.hasOwn(sorts, sort) ? sort : 'featured',
    page: Math.max(1, parseInt(page, 10) || 1),
  });
}

export default function Search({ products, query, order, page }) {
  const matches = searchProducts(products, query);
  const fallback = query && matches.length === 0;
  const selection = fallback ? products.filter(p => p.bestSeller) : matches;
  function url(sort, pageNumber) {
    const params = new URLSearchParams({ q: query });
    if (sort !== 'featured') params.set('sort', sort);
    if (pageNumber > 1) params.set('page', pageNumber);
    return '/search?' + params;
  }
  return (
    <main id="categoryPage">
      <Head><title>Search products | Quesec Rides</title></Head>
      <div className="category-intro">
        <Breadcrumb>
          <a href="/">Home</a> / <span aria-current="page">Search</span>
        </Breadcrumb>
        <h1>{query ? <>Search results for “{query}”</> : 'Search products'}</h1>
        {fallback && <p>No products found for “{query}”.</p>}
        {!query && <form action="/search" role="search"><input name="q" type="search" aria-label="Search products" placeholder="Search bikes and accessories" required /> <button type="submit">Search</button></form>}
      </div>
      {selection.length > 0 && <div className="catalog">
        {fallback && <h2>Best Sellers</h2>}
        <ProductListing rows={sorted(selection, order)} eligible={selection} page={page} order={order} url={url} />
      </div>}
    </main>
  );
}
