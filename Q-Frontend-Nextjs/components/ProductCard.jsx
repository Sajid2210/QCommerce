import { useState } from 'react';
import { useStore } from './Storefront';
import { money, photo } from '../lib/catalog.mjs';
export default function ProductCard({ base, preview = false, excludeModel, eligible }) {
  const { products, content, buy } = useStore();
  const [id, select] = useState(base.id);
  const p = products.find((item) => item.id === id) || base;
  const group=content?.groups?.find(g=>g.ids.includes(base.id));
  const series=content?.series?.find(s=>s.id===p.seriesId);
  const models = (eligible || products).filter(
    (item) => item.id !== excludeModel && item.stock>0 && (group?group.ids.includes(item.id):!base.seriesId && !item.seriesId && item.type === base.type && item.categoryId === base.categoryId),
  );
  return (
    <article
      className={'feature-card' + (preview ? ' is-preview' : '')}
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
          <img className="product-photo" width="768" height="512" src={photo(p)} alt={p.name} />
        </a>
        <div className="feature-swatches">
          {models.map((m) => (
            <button
              key={m.id}
              style={{ '--paint': m.colors?.[0]?.paints[0]||m.color }}
              aria-label={'Show ' + m.name}
              aria-pressed={m.id === id}
              onClick={() => select(m.id)}
            />
          ))}
        </div>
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
