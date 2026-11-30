import ScrollRail from './ScrollRail';
import { useEffect, useRef, useState } from 'react';
import { useStore } from './Storefront';
import ProductCard from './ProductCard';
import { collectionPath } from '../lib/catalog.mjs';

function useSwipe(move) {
  const start = useRef(null),
    swiped = useRef(false);
  return {
    onTouchStart(e) {
      start.current = e.touches[0];
      swiped.current = false;
    },
    onTouchEnd(e) {
      if (!start.current) return;
      const dx = e.changedTouches[0].clientX - start.current.clientX,
        dy = e.changedTouches[0].clientY - start.current.clientY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        move(dx < 0 ? 1 : -1);
        swiped.current = true;
      }
      start.current = null;
    },
    onClickCapture(e) {
      if (swiped.current && e.detail) {
        e.preventDefault();
        e.stopPropagation();
      }
      swiped.current = false;
    },
  };
}
function useSlides(n) {
  const [index, setIndex] = useState(0),
    [paused, pause] = useState(false);
  const move = (step) => setIndex((i) => (i + step + n) % n);
  useEffect(() => {
    if (n < 2 || paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setTimeout(() => {
      if (!document.hidden) move(1);
    }, 5000);
    return () => clearTimeout(timer);
  }, [index, n, paused]);
  const swipe = useSwipe(move);
  return {
    index,
    move,
    setIndex,
    events: {
      ...swipe,
      onFocus: () => pause(true),
      onBlur: (e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) pause(false);
      },
      onMouseEnter: () => pause(true),
      onMouseLeave: () => pause(false),
    },
  };
}
function Dots({ items, index, onSelect, group, className, id }) {
  return (
    <div role="group" aria-label={group} id={id} className={className}>
      {items.map((name, i) => (
        <button
          key={i}
          className={i === index ? 'on' : ''}
          aria-label={name}
          aria-pressed={i === index}
          onClick={() => onSelect(i)}
        />
      ))}
    </div>
  );
}
export function Hero({ banners }) {
  const { index, setIndex, move, events } = useSlides(banners.length);
  if (!banners.length) return null;
  return (
    <section id="heroSlider" className="banner-slider" aria-label="Featured bikes" {...events}>
      <div id="heroTrack" style={{ transform: 'translateX(-' + index * 100 + '%)' }}>
        {banners.map((b, i) => (
          <a key={b.id} href={b.path} inert={i !== index}>
            <picture>
              <source media="(max-width:800px)" width="360" height="240" srcSet={b.mobile} />
              <img width="1920" height="530" fetchPriority={i === 0 ? 'high' : 'auto'} src={b.desktop} alt={b.alt} />
            </picture>
          </a>
        ))}
      </div>
      {banners.length>1 && [-1, 1].map((step) => (
        <button
          key={step}
          className={'hero-arrow ' + (step < 0 ? 'prev' : 'next')}
          aria-label={step < 0 ? 'Previous slide' : 'Next slide'}
          onClick={() => move(step)}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d={step < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
          </svg>
        </button>
      ))}
      <Dots
        items={banners.map((b,i) => b.alt || "Slide "+(i+1))}
        index={index}
        onSelect={setIndex}
        group="Choose a slide"
        className="slides"
        id="slides"
      />
    </section>
  );
}
export function Featured({ id, title, relatedTo }) {
  const { products, browse } = useStore();
  const [type, setType] = useState('All'),
    [index, setIndex] = useState(0),
    [mobile, setMobile] = useState(false);
  const track = useRef(null);
  useEffect(() => {
    const mq = matchMedia('(max-width:760px)');
    const change = () => setMobile(mq.matches);
    change();
    mq.addEventListener('change', change);
    return () => mq.removeEventListener('change', change);
  }, []);
  const selected = products.filter(p=>p[id]);
  const filters = [...new Map(selected.map(p=>[p.categoryId,p])).values()];
  const activeCategory = filters.find(p=>p.categoryId===type);
  const others = relatedTo ? products.filter((p) => p.id !== relatedTo.id) : [];
  const list = relatedTo
    ? [
        ...others.filter((p) => p.category === relatedTo.category),
        ...others.filter((p) => p.category !== relatedTo.category),
      ].slice(0, 8)
    : selected.filter((p) => type === 'All' || type === p.categoryId);
  const visible = Math.min(list.length, mobile ? 1 : 2),
    paging = list.length > visible;
  function go(next, direction) {
    if (!paging) return;
    setIndex((next + list.length) % list.length);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      track.current?.animate(
        [
          { transform: 'translateX(' + direction * 8 + '%)', opacity: 0.7 },
          { transform: 'translateX(0)', opacity: 1 },
        ],
        { duration: 230, easing: 'ease-out' },
      );
  }
  const move = (step) => go(index + step, step);
  const swipe = useSwipe(move);
  if (!list.length) return null;
  const offsets = Array.from({ length: visible + (paging ? 2 : 0) }, (_, i) => i - (paging ? 1 : 0));
  return (
    <section id={id} className={'featured' + (paging ? ' can-slide' : '')}>
      <h2>{title}</h2>
      {id === 'featured' && (
        <p className="featured-intro">Find a bike you love, and the gear to go with it.</p>
      )}
      {!relatedTo && (
        <div className="featured-tabs" role="group" aria-label={'Filter ' + title}>
          {[['All','All'], ...filters.map(p=>[p.categoryId,p.category])].map(([t,label]) => (
            <button
              key={t}
              aria-pressed={type === t}
              onClick={() => {
                setType(t);
                setIndex(0);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="featured-stage">
        <div className="featured-track" ref={track} {...swipe}>
          {offsets.map((offset) => {
            const p = list[(index + offset + list.length) % list.length],
              preview = offset < 0 || offset >= visible;
            return (
              <ProductCard
                key={p.id + '-' + (preview ? offset : 'visible')}
                base={p}
                eligible={relatedTo ? undefined : selected}
                excludeModel={relatedTo?.id}
                preview={preview}
              />
            );
          })}
        </div>
        {paging && (
          <>
            <button className="featured-prev" aria-label="Previous products" onClick={() => move(-1)}>
              ❮
            </button>
            <button className="featured-next" aria-label="Next products" onClick={() => move(1)}>
              ❯
            </button>
          </>
        )}
      </div>
      {paging && (
        <Dots
          items={list.map((p) => 'Start at ' + p.name)}
          index={index}
          onSelect={(i) => go(i, i >= index ? 1 : -1)}
          group="Choose product position"
          className="featured-dots"
        />
      )}
      {!relatedTo && (
        <button
          className="chip"
          id={id + 'All'}
          onClick={() => activeCategory ? location.assign(activeCategory.collectionPath) : browse('All products')}
        >
          {type === 'All' ? 'View all products' : 'View all ' + activeCategory?.category.toLowerCase()}
        </button>
      )}
    </section>
  );
}
export function Categories({ content, children }) {
  const models=content.homepageOrder.map(id=>content.categories.find(c=>c.id===id)).filter(Boolean);
  const campaigns=content.promos;
  const { index, setIndex, events } = useSlides(campaigns.length);
  return (
    <>
      {!!models.length && <section id="categoryShelf" className="category-shelf">
        <div className="shelf-head">
          <h2>Shop by Category</h2>
        </div>
        <ScrollRail id="shelfRail" className="shelf-rail">
          {models.map((p) => (
            <a key={p.id} className="shelf-card" href={collectionPath(p,content.categories)}>
              <span className="shelf-art">
                <img src={p.image} alt="" />
              </span>
              <span className="shelf-label">
                {p.title}
                <i>↗</i>
              </span>
            </a>
          ))}
        </ScrollRail>
      </section>}
      {children}
      {!!campaigns.length && (
        <section id="categoryCampaign" className="category-campaign" {...events}>
          <div className="campaign-track" style={{ transform: 'translateX(-' + 100 * index + '%)' }}>
            {campaigns.map((slide, i) => (
              <article className="collection-feature" key={slide.id} inert={i !== index}>
                <div className="collection-copy">
                  <h2>{slide.title}</h2>
                  <p>{slide.description}</p>
                  <a className="primary" href={slide.path}>
                    {slide.button}
                  </a>
                </div>
                <div className="collection-photo">
                  <img
                    className="product-photo"
                    alt=""
                    src={slide.image}
                  />
                </div>
              </article>
            ))}
          </div>
          <Dots
            items={campaigns.map(slide => slide.title)}
            index={index}
            onSelect={setIndex}
            group="Choose a collection"
            className="campaign-dots"
          />
        </section>
      )}
    </>
  );
}
