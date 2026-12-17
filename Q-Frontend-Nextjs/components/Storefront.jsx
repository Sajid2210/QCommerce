import { whatsappUrl } from '../lib/company.mjs';
import { createContext, lazy, Suspense, useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';

import { storeRequest } from '../lib/catalog.mjs';
import {trackingContext, pixelEvent, itemData} from '../lib/meta-events';
import {trackShopEvent} from '../lib/google-analytics.mjs';
import Icon from './StoreIcon';
import MobileNav from './MobileNav';
import StoreFooter from './StoreFooter';
import StoreInfo from './StoreInfo';
const StorePanel = lazy(() => import('./StorePanel'));
const Store = createContext(null);
export const useStore = () => useContext(Store);

export function CheckoutHeader({ addressStep = false }) {
  return (
    <>
      <header className="checkout-header">
        <a className="store-wordmark" href="/" aria-label="Quesec Rides home">QUESEC <span>RIDES</span></a>
        <strong><Icon name="lock" /> Secure checkout</strong>
        <a href="/page/contact-us" target="_blank" rel="noopener">Help</a>
      </header>
      <ol className="checkout-steps" aria-label="Checkout progress">
        <li><Icon name="check" /><a href="/cart">Cart</a></li>
        <li aria-current={addressStep ? 'step' : undefined}>
          {!addressStep && <Icon name="check" />}Address
        </li>
        <li aria-current={addressStep ? undefined : 'step'}>Payment</li>
      </ol>
    </>
  );
}

function readLocal(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('quesec.' + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function Storefront({ products, children, content, isProductPage, purchase, shelves }) {
  const categories=content?.categories||[];
  const { pathname } = useRouter();
  const isCheckout = pathname === '/checkout' || pathname.startsWith('/checkout/');
  const [saved, setSaved] = useState([]),
    [cart, setCart] = useState(purchase?.cart ?? null),
    [cartLoadError, setCartLoadError] = useState(''),
    [panel, show] = useState(''),
    [cartError, setError] = useState('');
  const [q, setQ] = useState(''),
    [scope, setScope] = useState('All products'),
    [order, setOrder] = useState('featured');
  const [away, setAway] = useState(false);
  const count = Object.values(cart || {}).reduce((sum, n) => sum + n, 0);
  const initializing = useRef(null),
    buying = useRef(false);
  useEffect(() => {
    const sync = () => setSaved(readLocal('saved', []));
    sync();
    window.addEventListener('storage', sync);
    async function loadCart() {
      let cart = purchase?.cart ?? await storeRequest('cart');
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
    return () => {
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
      const tracking = trackingContext();
      const {added,destination} = await storeRequest('cart/items', { id: p.id, delta: 1, color, tracking, buyNow:true });
      if(added){
        trackShopEvent('add_to_cart', [{product: p, qty: 1, color}], p.price);
        pixelEvent('AddToCart', itemData([{product:p, qty:1}],p.price), tracking?.id);
        sessionStorage.removeItem('quesec.checkout');
      }
      location.assign(destination);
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
  return (
    <Store.Provider value={{ products, content, saved, toggle, buy, browse, show, cart, setCart, cartLoadError, purchase, shelves }}>
      {pathname === '/checkout' ? <CheckoutHeader /> : (
        <header className={'store-header' + (away ? ' is-away' : '')}>
          <div className="identity">
            <button id="menuOpen" className="icon" aria-label="Open menu" onClick={() => show('menu')}>
              <Icon name="menu" />
            </button>
          </div>
          <a className="store-wordmark" href="/" aria-label="Quesec Rides home">QUESEC RIDES</a>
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
      )}
      {children}
      {pathname !== '/cart' && !isCheckout && (
        <a className={'whatsapp-help' + (isProductPage ? ' product-help' : '')}
          href={whatsappUrl + '?text=' + encodeURIComponent('Hi, I need help with Quesec Rides.')}
          target="_blank" rel="noopener noreferrer" aria-label="Need help? Open WhatsApp">
          <span className="help-label"><span className="help-text">Need help?</span></span><img src="/media/whatsapp.svg" alt="" width="48" height="48" />
        </a>
      )}
      {pathname !== '/' && !isProductPage && pathname !== '/cart' && !isCheckout && !pathname.startsWith('/page/') && <StoreInfo />}
      {(isCheckout || pathname==='/cart') ? (
        <footer className={pathname==='/cart'?'checkout-footer cart-footer':'checkout-footer'}>© {new Date().getUTCFullYear()} Quesec Rides. All rights reserved.</footer>
      ) : (
        <StoreFooter logos={content?.logos} categories={categories} categoryIds={content?.footerCategoryIds} show={show} />
      )}
      {!isProductPage && pathname !== '/cart' && !isCheckout && (
        <MobileNav categories={categories} pathname={pathname} openSearch={() => show('search')} />
      )}
      {panel && (
        <Suspense fallback={null}>
          <StorePanel panel={panel} show={show} categories={categories} q={q} setQ={setQ}
          scope={scope} setScope={setScope} order={order} setOrder={setOrder} cartError={cartError} />
        </Suspense>
      )}
    </Store.Provider>
  );
}
