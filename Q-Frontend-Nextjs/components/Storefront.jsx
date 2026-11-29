import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import {
  bikeTypes,
  collectionPath,
  money,
  photo,
  searchProducts,

  storeRequest,
  sorted,
  matches,
  sorts,
} from '../lib/catalog.mjs';
import ProductCard from './ProductCard';
import MobileNav from './MobileNav';
import StoreFooter from './StoreFooter';
import StoreInfo from './StoreInfo';
const Store = createContext(null);
export const useStore = () => useContext(Store);
const paths = {
  menu: 'M2 5h20M2 12h20M2 19h20',
  search: 'M16 16l6 6 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',
  heart: 'M12 21 3.4 12.3C-3 5 6 0 12 6c6-6 15-1 8.6 6.3Z',
  bag: 'M5 8h14l1 13H4L5 8ZM9 9V6a3 3 0 0 1 6 0v3',
  close: 'm5 5 14 14M19 5 5 19',
};
function Icon({ name, count }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[name]} />
      {count > 0 && (
        <text x="12" y="16" textAnchor="middle" fontSize="8">
          {count}
        </text>
      )}
    </svg>
  );
}
function Brand() {
  return (
    <a className="brand" href="/" aria-label="Quesec Bikes home">
      <picture>
        <source media="(max-width: 800px)" srcSet="/media/quesec-logo-mobile.png" width="144" height="40" />
        <img src="/media/quesec-logo-desktop.png" width="176" height="44" alt="Quesec Bikes" />
      </picture>
    </a>
  );
}
function Dialog({ id, title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      id={id}
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) {
          const r = ref.current.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
            close();
        }
      }}
    >
      <div className="menu-heading">
        <h2>{title}</h2>
        <button className="icon" onClick={close} aria-label="Close">
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function PopupSort({ order, onChange }) {
  const menu = useRef(null);
  useEffect(() => {
    function dismiss(event) {
      if (menu.current?.open && !menu.current.contains(event.target)) menu.current.open = false;
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, []);
  function close() {
    menu.current.open = false;
    menu.current.querySelector('summary').focus();
  }
  return (
    <div className="category-sort popup-sort">
      <details ref={menu}
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
        }}
        onKeyDown={event => {
          if (event.key === 'Escape' && menu.current.open) {
            event.preventDefault();
            event.stopPropagation();
            close();
          }
        }}
      >
        <summary aria-label={'Sort products: ' + sorts[order]}>{sorts[order]}</summary>
        <div className="sort-options">
          {Object.entries(sorts).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={order === value}
              onClick={() => { onChange(value); close(); }}>
              {label}
            </button>
          ))}
        </div>
      </details>
    </div>
  );
}
function readLocal(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('quesec.' + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function Storefront({ products, children, content, isProductPage }) {
  const categories=content?.categories||[];
  const scopes=['All products','All bikes',...new Set(products.map(p=>p.category))];
  const { pathname } = useRouter();
  const isCheckout = pathname === '/checkout' || pathname.startsWith('/checkout/');
  const [saved, setSaved] = useState([]),
    [cart, setCart] = useState(null),
    [cartLoadError, setCartLoadError] = useState(''),
    [panel, show] = useState(''),
    [cartError, setError] = useState('');
  const [q, setQ] = useState(''),
    [scope, setScope] = useState('All products'),
    [order, setOrder] = useState('featured');
  const [away, setAway] = useState(false),
    [clock, setClock] = useState('');
  const count = Object.values(cart || {}).reduce((sum, n) => sum + n, 0);
  const initializing = useRef(null),
    buying = useRef(false);
  useEffect(() => {
    const sync = () => setSaved(readLocal('saved', []));
    sync();
    window.addEventListener('storage', sync);
    async function loadCart() {
      let cart = await storeRequest('cart');
      const legacy = readLocal('cart', {});
      if (Object.keys(legacy).length) {
        cart = await storeRequest('cart/import', { items: legacy });
        localStorage.removeItem('quesec.cart');
      }
      setCart(cart);
    }
    initializing.current ??= loadCart().catch((error) => setCartLoadError(error.message));
    let last = window.scrollY;
    const scroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) >= 5 || y === 0) {
        setAway(y > 76 && y > last);
        last = y;
      }
    };
    const restored = (e) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('pageshow', restored);
    const tick = () => {
      const n = Math.ceil((Date.parse('2026-11-30T00:00:00+05:30') - Date.now()) / 1000);
      setClock(
        n > 0
          ? Math.floor(n / 86400) +
              'd ' +
              [Math.floor(n / 3600) % 24, Math.floor(n / 60) % 60, n % 60]
                .map((x) => String(x).padStart(2, '0'))
                .join(':')
          : '',
      );
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => {
      clearInterval(timer);
      window.removeEventListener('storage', sync);
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('pageshow', restored);
    };
  }, []);
  function toggle(id) {
    const old = readLocal('saved', []);
    const next = old.includes(id) ? old.filter((x) => x !== id) : [...old, id];
    localStorage.setItem('quesec.saved', JSON.stringify(next));
    setSaved(next);
  }
  async function buy(p, color = p.colors?.[0]?.key || '') {
    if (buying.current) return;
    buying.current = true;
    try {
      await initializing.current;
      await storeRequest('cart/items', { id: p.id, delta: 1, color });
      sessionStorage.removeItem('quesec.checkout');
      const address = await storeRequest('address').catch(() => null);
      const complete = ['name','phone','address','city','state','pin','email'].every(key => address?.[key]?.trim());
      location.assign(complete ? '/checkout' : '/cart');
    } catch (e) {
      setError(e.message);
      show('error');
      buying.current = false;
    }
  }
  function browse(type) {
    setQ('');
    setScope(type);
    show('results');
  }
  const titles = {
    menu: 'Shop',
    search: 'Search products',
    results: 'Shop products',
    wish: 'Your wishlist',
    guide: 'Ride guide',
    info: 'Store information',
    error: 'Store update',
  };
  const ids = { menu: 'shopMenu', search: 'searchPopup', results: 'collection' };
  const results = sorted(
    products.filter((p) => matches(p, scope, q)),
    order,
  );
  const suggestions = panel === 'search' ? searchProducts(products, q).slice(0, 5) : [];
  const deal = products
    .filter((p) => p.stock > 0 && p.mrp > p.price)
    .sort((a, b) => a.price / a.mrp - b.price / b.mrp)[0];
  return (
    <Store.Provider value={{ products, content, saved, toggle, buy, browse, show, cart, setCart, cartLoadError }}>
      {pathname === '/' && (
        <aside className="announcement">
          <span>Free shipping on all orders</span>
          {deal && clock && (
            <a id="offerNotice" href={deal.path}>
              Featured deal ends in {clock}
            </a>
          )}
        </aside>
      )}
      <header className={'store-header' + (away ? ' is-away' : '')}>
        <div className="identity">
          <button id="menuOpen" className="icon" aria-label="Open menu" onClick={() => show('menu')}>
            <Icon name="menu" />
          </button>
        </div>
        <Brand />
        <div id="tools">
          <button id="searchOpen" aria-label="Search products" onClick={() => show('search')}>
            <Icon name="search" />
            <span>Search</span>
          </button>
          <a href="/cart" data-act="bag" aria-label={'Cart, ' + count + ' items'}>
            <Icon name="bag" count={count} />
            <span>Cart</span>
          </a>
        </div>
      </header>
      {children}
      {pathname !== '/cart' && !isCheckout && (
        <a className={'whatsapp-help' + (isProductPage ? ' product-help' : '')}
          href={'https://wa.me/' + (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '').replace(/\D/g, '') + '?text=' + encodeURIComponent('Hi, I need help with Quesec Bikes.')}
          target="_blank" rel="noopener noreferrer" aria-label="Need help? Open WhatsApp">
          <span className="help-label"><span className="help-text">Need help?</span></span><img src="/media/whatsapp.svg" alt="" width="48" height="48" />
        </a>
      )}
      {pathname !== '/' && !isProductPage && pathname !== '/cart' && !isCheckout && <StoreInfo />}
      {(isCheckout || pathname==='/cart') ? (
        <footer className={pathname==='/cart'?'checkout-footer cart-footer':'checkout-footer'}>© {new Date().getUTCFullYear()} Quesec Bikes. All rights reserved.</footer>
      ) : (
        <StoreFooter categories={categories} categoryIds={content?.footerCategoryIds} show={show} />
      )}
      {!isProductPage && pathname !== '/cart' && !isCheckout && (
        <MobileNav categories={categories} pathname={pathname} openSearch={() => show('search')} />
      )}
      {panel && (
        <Dialog key={panel} id={ids[panel] || 'panel'} title={titles[panel]} close={() => show('')}>
          {panel === 'menu' && (
            <nav>
              <button onClick={() => show('search')}>Search</button>
              {categories.filter(c=>!c.parent).map(c=><details key={c.id}><summary>{c.title}</summary><div>
                {[c,...categories.filter(sub=>sub.parent===c.id)].map(v=><a key={v.id} href={collectionPath(v,categories)}>{v.title}</a>)}
              </div></details>)}
              <a href="/blog">Blog</a>
              <a href="/account">Login / My account</a>
              {[
                ['guide', 'Ride guide'],

                ['info', 'Store information'],
              ].map(([id, label]) => (
                <button key={id} onClick={() => show(id)}>
                  {label}
                </button>
              ))}
            </nav>
          )}
          {panel === 'search' && (
            <form id="catalogSearch" action="/search" method="get" role="search">
              <div className="search-entry">
                <input
                  id="query"
                  name="q"
                  required
                  pattern=".*\S.*"
                  autoFocus
                  type="search"
                  aria-label="Search products"
                  placeholder="Search bikes and accessories"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
                <button className="icon" aria-label="Search">
                  <Icon name="search" />
                </button>
              </div>
              {q.trim() && (
                <div className="live-search">
                  <span className="search-status" role="status">
                    {suggestions.length ? 'Suggested products' : 'No products found.'}
                  </span>
                  {suggestions.map(product => (
                    <a key={product.id} className="search-suggestion" href={product.path}>
                      <img src={photo(product)} alt="" width="48" height="36" />
                      <span>{product.name}</span><strong>{money(product.price)}</strong>
                    </a>
                  ))}
                  <button className="search-all" type="submit">
                    {suggestions.length ? 'See all results' : 'See best sellers'}
                  </button>
                </div>
              )}
            </form>
          )}
          {panel === 'results' && (
            <>
              <div className="filterline">
                <div id="filters">
                  {scopes.map((t) => (
                    <button key={t} aria-pressed={t === scope} onClick={() => setScope(t)}>
                      {t}
                    </button>
                  ))}
                </div>
                <PopupSort order={order} onChange={setOrder} />
              </div>
              <p>{results.length} products</p>
              <div id="grid">
                {results.map((p) => (
                  <ProductCard key={p.id} base={p} />
                ))}
                {!results.length && <p>No matches. Try another model or category.</p>}
              </div>
            </>
          )}
          {!ids[panel] && (
            <div id="panelBody">
              {panel === 'wish' &&
                (saved.length ? (
                  products
                    .filter((p) => saved.includes(p.id))
                    .map((p) => (
                      <div className="lineitem" key={p.id}>
                        <a href={p.path} className="thumb">
                          <img src={photo(p)} alt={p.name} />
                        </a>
                        <section>
                          <a href={p.path}>{p.name}</a>
                          <p>{money(p.price)}</p>
                        </section>
                        <button onClick={() => toggle(p.id)}>Remove</button>
                      </div>
                    ))
                ) : (
                  <p>Save a bike using the heart on its product card.</p>
                ))}
              {panel === 'guide' && (
                <>
                  <h2>Choose your terrain.</h2>
                  {bikeTypes.map((t) => (
                    <p key={t}>
                      <a href={products.find(p=>p.category===t)?.collectionPath || '/catalog'}>Explore {t.toLowerCase()} bikes</a>
                    </p>
                  ))}
                </>
              )}
              {panel === 'info' && (
                <p>Quesec Bikes · India · INR. This browser remembers your guest cart and wishlist.</p>
              )}
              {panel === 'error' && <p role="alert">{cartError}</p>}
            </div>
          )}
        </Dialog>
      )}
    </Store.Provider>
  );
}
