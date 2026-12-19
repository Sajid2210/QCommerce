import Breadcrumb from './Breadcrumb';
import {trackActivity} from '../lib/meta-events';
import {trackShopEvent} from '../lib/google-analytics.mjs';
import Head from 'next/head';
import { useEffect, useRef, useState } from 'react';
import { money } from '../lib/catalog.mjs';
import { productDescription } from '../lib/seo.mjs';
import ProductGallery from './ProductGallery';
import { Benefits, Offers, Specifications } from './ProductDetails';
import { FAQ, Reviews } from './ProductFeedback';
import { Featured } from './HomeShelves';
import StoreInfo from './StoreInfo';
import { useStore } from './Storefront';

import VariationPicker from './VariationPicker';

function Product({ p, products, reviews, content }) {
  const { buy } = useStore();
  const buyButton = useRef(null);
  const viewed = useRef(null);
  useEffect(() => {
    if (viewed.current === p.id) return;
    viewed.current = p.id;
    trackShopEvent('view_item', [{product: p, qty: 1}], p.price);
    trackActivity('ViewContent', {category_keys:'|'+p.categoryId+'|',content_ids:[String(p.id)], content_type:'product', currency:'INR', value:p.price}, {product:p.id});
  }, [p.id, p.price]);
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      setPinned(!entry.isIntersecting && entry.boundingClientRect.bottom <= 0);
    });
    const button = buyButton.current;
    if (button) observer.observe(button);
    return () => observer.disconnect();
  }, []);
  const colors = p.colors || [],
    [color, setColor] = useState(colors[0]?.key || '');
  const chosen = colors.find((c) => c.key === color),
    models = p.seriesId?[]:products.filter((m) => !m.seriesId && m.stock>0 && m.categoryId === p.categoryId && m.type === p.type);
  const category=content.categories.find(c=>c.id===p.categoryId);
  const parent=content.categories.find(c=>c.id===category?.parent);
  const collection=category?.title || p.category;
  const series=content.series?.find(s=>s.id===p.seriesId);
  const productTitle = [p.name, chosen?.name].filter(Boolean).join(' ');
  const description = productDescription(series, productTitle);
  const group=content.groups?.find(g=>g.ids.includes(p.id));
  const specs = series?.bullets ?? p.spec.split(/\s*[·•]\s*/).filter(Boolean);
  const rating = reviews.length
    ? reviews.reduce((total, r) => total + r.half_stars, 0) / (2 * reviews.length)
    : p.rating;
  const rated = Number.isFinite(rating) && rating >= 0.5 && rating <= 5;
  const ratingText = rated ? rating.toFixed(1) + ' / 5' : 'Unrated';
  return (
    <main className="pdp" id="productPage">
      <Head>
        <title>{`${productTitle} - Quesec Rides`}</title>
        <meta name="description" key="description" content={description} />
      </Head>
      <Breadcrumb>
        <a href="/">Home</a> /{' '}
        {parent && <><a href={'/'+parent.slug}>{parent.title}</a> / </>}
        <a href={p.collectionPath}>{collection}</a>{' '}
        / <span aria-current="page">{p.name}</span>
      </Breadcrumb>
      <div className="pdp-layout">
        <ProductGallery p={p} />
        <section className="pdp-summary">
          <div className="pdp-meta">
            <p className="pdp-series">{p.series}</p>
            <a href="#customerReviews" className="pdp-rating"
              aria-label={`${ratingText}, ${reviews.length} ${reviews.length === 1 ? 'review' : 'reviews'}`}>
              <span aria-hidden="true">{rated ? '★' : '☆'}</span>
              {`${ratingText} (${reviews.length})`}
            </a>
          </div>
          <h1>
            {p.name}
            {chosen && ' (' + chosen.name + ')'}
          </h1>
          <ul className="pdp-chips">
            {(series?.tags ?? specs).map((s,i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
          <div className="pdp-pricing">
            <strong>{money(p.price)}</strong>
            {p.mrp > p.price && (
              <>
                <del aria-label="Maximum retail price">{money(p.mrp)}</del>
                <span>Save {money(p.mrp - p.price)}</span>
              </>
            )}
          </div>
          <p className="pdp-price-note">
            <small>Inclusive of GST</small>
            <span>{p.stock ? p.stock + ' in stock' : 'Out of Stock'}</span>
          </p>
          {group && <VariationPicker product={p} group={group} products={products} />}
          {!p.seriesId && (models.some(m=>m.id!==p.id) || colors.length > 1) && (
            <div className="pdp-variants">
              {models.some(m=>m.id!==p.id) && (
                <div className="pdp-model-picker">
                  <span id="modelLabel">Model</span>
                  <details>
                    <summary aria-labelledby="modelLabel currentModel">
                      <span id="currentModel">{p.name}</span>
                    </summary>
                    <div className="pdp-model-menu">
                      {models.map((m) => (
                        <a key={m.id} href={m.path} aria-current={p.id === m.id ? 'page' : undefined}>
                          {m.name}
                        </a>
                      ))}
                    </div>
                  </details>
                </div>
              )}
              {colors.length > 1 && (
                <div className="pdp-colors" role="group" aria-labelledby="colourLabel">
                  <span className="pdp-colour-label" id="colourLabel">
                    Colour
                  </span>
                  <div className="pdp-swatch-strip">
                    {colors.map((c) => (
                      <label key={c.key} title={c.name}>
                        <input
                          type="radio"
                          name="productColor"
                          aria-label={c.name}
                          checked={c.key === color}
                          onChange={() => setColor(c.key)}
                        />
                        <span
                          style={{
                            '--swatch':
                              c.paints.length === 2
                                ? 'linear-gradient(135deg,' +
                                  c.paints[0] +
                                  ' 50%,' +
                                  c.paints[1] +
                                  ' 50%)'
                                : c.paints[0],
                          }}
                        />
                        {c.key === color && <small className="swatch-caption">{c.name}</small>}
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="pdp-actions">
            <button ref={buyButton} className="primary" disabled={!p.stock} onClick={() => buy(p, color)}>
              Buy now
            </button>
          </div>
          <p className="pdp-trust">
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <path d="M12 2l8 3v6c0 5-3 8-8 11-5-3-8-6-8-11V5zM8 12l3 3 5-6" />
            </svg>
            <span>Secure checkout</span>
            <a href="/page/refund-policy#transit-damage">Transit damage protection</a>
          </p>
        </section>
      </div>
      {!!p.stock && <div className="mobile-buy-bar" data-visible={pinned} inert={!pinned}>
        <button className="primary wide" onClick={() => buy(p, color)}>Buy now</button>
      </div>}
      <Offers p={p} series={series} />
      <Benefits series={series} />
      <Specifications series={series} p={p} collection={collection} specs={specs} />
      <Reviews p={p} reviews={reviews}
      content={content} />
      <FAQ series={series} p={p} specs={specs} collection={collection} />
      <Featured id="related" title="Related Product" relatedTo={p} />
      <StoreInfo />
    </main>
  );
}
export default function ProductPage({ productId, products, reviews, content }) {
  return (
    <Product
      key={productId}
      p={products.find((p) => p.id === productId)}
      products={products}
      reviews={reviews}
      content={content}
    />
  );
}
