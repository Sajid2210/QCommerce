import Breadcrumb from './Breadcrumb';
import Head from 'next/head';
import { collectionPath, sorted } from '../lib/catalog.mjs';
import ProductListing from './ProductListing';
export default function Category({ products, type, order, page, category, content }) {
  const rows = sorted(
    products.filter(p=>!category||p.categoryId===category.id||content.categories.some(c=>c.id===p.categoryId&&c.parent===category.id)),
    order,
  );
  const cats=content.categories;
  const parent=cats.find(c=>c.id===category?.parent);
  const title=type, path=category?collectionPath(category,cats):'/catalog';
  const links=category?cats.filter(c=>c.parent===(parent?.id||category.id)):cats;
  function url(sort, n) {
    const params = new URLSearchParams();
    if (sort !== 'featured') params.set('sort', sort);
    if (n > 1) params.set('page', n);
    return path + (params.size ? '?' + params : '');
  }
  return (
    <main id="categoryPage">
      <Head>
        <title>{category ? `${category.title} - Quesec Rides` : `${title} | Quesec Rides`}</title>
        {category && <meta name="description" key="description"
          content={category.description?.trim() || `Explore ${category.title} at Quesec Rides. Compare models, specifications and prices online in India.`} />}
      </Head>
      <div className="category-intro">
        <Breadcrumb>
          <a href="/">Home</a> /{' '}
          {parent&&<><a href={collectionPath(parent,cats)}>{parent.title}</a> / </>}
          <span aria-current="page">{title}</span>
        </Breadcrumb>
        <h1>{title}</h1>{category?.description&&<p>{category.description}</p>}
      </div>
      <div className="catalog">
        {!!links.length&&<nav className="category-links" aria-label="Categories">{links.map(c=><a key={c.id} href={collectionPath(c,cats)}>{c.title}</a>)}</nav>}
        <ProductListing rows={rows} order={order} page={page} url={url} />
      </div>
    </main>
  );
}
