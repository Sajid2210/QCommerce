import { imageProps } from '../lib/image-props';
import { useStore } from './Storefront';
import { money, photo } from '../lib/catalog.mjs';
export default function ProductCard({ base: p, preview = false, offset, listing = false, priority = false }) {
  const { content, buy } = useStore();
  const series=content?.series?.find(s=>s.id===p.seriesId);
  const Heading = listing ? 'h2' : 'h3';
  const color = p.colors?.[0];
  const colorName = color?.name?.trim() || '';
  const label = color?.paints?.length === 2 ? colorName.replace(/\s*(?:[&/+,]|\band\b)\s*/gi, ' & ') : colorName;
  const title = !listing && label && !p.name.toLowerCase().endsWith('('+label.toLowerCase()+')') ? p.name+' ('+label+')' : p.name;
  const sizes = listing
    ? '(max-width:638px) 92vw, (max-width:998px) 45vw, (max-width:1338px) 30vw, (max-width:1678px) 22vw, 320px'
    : '(max-width:760px) 83vw, (max-width:1575px) 33vw, 520px';
  return (
    <article
      className={'feature-card' + (preview ? ' is-preview' : '')}
      data-offset={offset}
      inert={preview}
      aria-hidden={preview || undefined}
    >
      <span className="feature-badge">{p.category}</span>
      <div className="feature-copy">
        <Heading className="product-card-title">
          <a href={p.path}>{title}</a>
        </Heading>
        <p>{p.series}</p>
      </div>
      <div className="feature-image">
        <a href={p.path}>
          <img className="product-photo" {...imageProps(photo(p),768,512,sizes)}
            loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} alt={title} />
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
