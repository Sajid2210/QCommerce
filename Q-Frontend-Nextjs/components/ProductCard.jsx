import { imageProps } from '../lib/image-props';
import { useStore } from './Storefront';
import { money, photo } from '../lib/catalog.mjs';
export default function ProductCard({ base: p, preview = false, offset }) {
  const { content, buy } = useStore();
  const series=content?.series?.find(s=>s.id===p.seriesId);
  return (
    <article
      className={'feature-card' + (preview ? ' is-preview' : '')}
      data-offset={offset}
      inert={preview}
      aria-hidden={preview || undefined}
    >
      <span className="feature-badge">{p.category}</span>
      <div className="feature-copy">
        <h3>
          <a href={p.path}>{p.name}</a>
        </h3>
        <p>{p.series}</p>
      </div>
      <div className="feature-image">
        <a href={p.path}>
          <img className="product-photo" {...imageProps(photo(p),768,512,'(max-width:760px) 83vw, (max-width:1575px) 33vw, 520px')} loading="lazy" alt={p.name} />
        </a>

      </div>
      <div className="feature-specs">
        {(series?.tags ?? p.spec.split(/\s*[·•]\s*/).filter(Boolean)).map((s,i) => (
          <span key={i}>{s}</span>
        ))}
      </div>
      <div className="feature-bottom">
        <div className="feature-pricing">
          <strong>{money(p.price)}</strong>
          {p.mrp > p.price && (
            <small className="feature-comparison">
              <del>MRP {money(p.mrp)}</del>
              <b>{Math.round(100 * (1 - p.price / p.mrp))}% off</b>
            </small>
          )}
          <small className="feature-terms">
            {p.stock ? 'In stock' : 'Out of stock'}
            {p.stock > 0 && p.emiAvailable ? ' · EMI available' : ''}
          </small>
        </div>
        <button disabled={!p.stock} onClick={() => buy(p)}>
          Buy now
        </button>
      </div>
    </article>
  );
}
