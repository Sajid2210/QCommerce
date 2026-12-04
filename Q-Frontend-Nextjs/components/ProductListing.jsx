import { sorts } from '../lib/catalog.mjs';
import ProductCard from './ProductCard';

export default function ProductListing({ rows, order, page, url, eligible, emptyMessage = 'No products in this category yet.' }) {
  const pages = Math.ceil(rows.length / 8),
    current = Math.min(Math.max(page, 1), pages || 1);
  return (
    <>
      <div className="category-controls">
        <span>
          {rows.length} {rows.length === 1 ? 'product' : 'products'}
        </span>
        <div className="category-sort">
          <span>Sort by</span>
          <details>
            <summary>{sorts[order]}</summary>
            <div className="sort-options">
              {Object.entries(sorts).map(([s, l]) => (
                <a key={s} href={url(s, 1)} aria-current={order === s ? 'true' : undefined}>
                  {l}
                </a>
              ))}
            </div>
          </details>
        </div>
      </div>
      <div id="categoryGrid">
        {rows.slice((current - 1) * 8, current * 8).map((p, index) => (
          <ProductCard key={p.id} base={p} eligible={eligible} listing priority={index === 0} />
        ))}
        {!rows.length && <p>{emptyMessage}</p>}
      </div>
      {pages > 1 && (
        <nav id="categoryPagination" aria-label="Product pages">
          {Array.from({ length: pages }, (_, i) => (
            <a key={i} href={url(order, i + 1)} aria-current={current === i + 1 ? 'page' : undefined}>
              {i + 1}
            </a>
          ))}
        </nav>
      )}
    </>
  );
}
