import { useRef, useEffect } from 'react';
import { bikeTypes, collectionPath, money, photo, searchProducts, sorted, matches, sorts } from '../lib/catalog.mjs';
import Icon from './StoreIcon';
import ProductCard from './ProductCard';
import { useStore } from './Storefront';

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
export default function StorePanel({panel,show,categories,q,setQ,scope,setScope,order,setOrder,cartError}) {
  const {products,saved,toggle}=useStore();
  const scopes=['All products','All bikes',...new Set(products.map(p=>p.category))];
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
  const results = panel === 'results' ? sorted(
    products.filter((p) => matches(p, scope, q)),
    order,
  ) : [];
  const suggestions = panel === 'search' ? searchProducts(products, q).slice(0, 5) : [];
  return (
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
            <p>Quesec Rides · India · INR. This browser remembers your guest cart and wishlist.</p>
          )}
          {panel === 'error' && <p role="alert">{cartError}</p>}
        </div>
      )}
    </Dialog>
  );
}
