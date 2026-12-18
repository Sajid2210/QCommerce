import Breadcrumb from './Breadcrumb';
import Head from 'next/head';
import { useEffect, useRef, useState } from 'react';
import { useStore } from './Storefront';
import { money, photo, storeRequest } from '../lib/catalog.mjs';

export function PurchaseBreadcrumb({ checkout = false }) {
  return (
    <Breadcrumb>
      <a href="/">Home</a> /{' '}
      {checkout && <><a href="/cart">Cart</a> /{' '}</>}
      <span aria-current="page">{checkout ? 'Checkout' : 'Your cart'}</span>
    </Breadcrumb>
  );
}

export function PurchaseLayout({ checkout = false, confirmed = false, children }) {
  const main = useRef(null);
  useEffect(() => {
    const header = document.querySelector('.store-header');
    if (!header) return;
    const measure = () =>
      main.current?.style.setProperty('--cart-header-height', header.offsetHeight + 'px');
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  const title = checkout ? 'Checkout' : 'Your cart';
  return (
    <main ref={main} id="purchasePage" data-route={checkout ? '/checkout' : '/cart'}>
      <Head>
        <title>{`${confirmed ? 'Order confirmed' : title} | Quesec Rides`}</title>
      </Head>
      <PurchaseBreadcrumb checkout={checkout} />
      {confirmed && <h1>Order confirmed</h1>}
      <div id="purchaseBody">{children}</div>
    </main>
  );
}
export function usePurchase() {
  const { cart, products, cartLoadError, purchase } = useStore();
  const [quote, setQuote] = useState(purchase ?? null),
    [code, setCode] = useState('');
  useEffect(() => {
    if (!cart || !Object.keys(cart).length) return;
    let active = true;
    (purchase?.cart === cart ? Promise.resolve(purchase) : storeRequest('cart/offers'))
      .then(({ coupons }) => {
        if (!active) return;
        const stored = sessionStorage.getItem('quesec.coupon');
        const selected = coupons.find((c) => c.code === stored && c.discount > 0);
        if (!selected) sessionStorage.removeItem('quesec.coupon');
        setCode(selected?.code || '');
        setQuote({ cart, coupons, restored:true });
      })
      .catch((e) => {
        if (active) setQuote({ cart, error: e.message });
      });
    return () => {
      active = false;
    };
  }, [cart,purchase]);
  function selectCoupon(value) {
    if (value) sessionStorage.setItem('quesec.coupon', value);
    else sessionStorage.removeItem('quesec.coupon');
    setCode(value);
  }
  const items = Object.entries(cart || {}).map(([key, qty]) => {
    const [id, color = ''] = key.split('~');
    const product = products.find((p) => p.id === Number(id));
    return { key, qty, product, color };
  });
  const missing = items.some((item) => !item.product);
  const current = quote?.cart === cart;
  const coupons = current ? quote?.coupons || [] : [];
  return {
    items,
    cart,
    coupons,
    coupon: coupons.find((c) => c.code === code && c.discount > 0),
    selectCoupon,
    ready: !!cart && (!items.length || (current && !!quote.coupons)),
    couponReady: current && !!quote?.restored,
    error:
      cartLoadError || (missing ? 'The catalog changed. Reload your cart.' : current && quote?.error),
    subtotal: items.reduce((sum, { qty, product }) => sum + qty * (product?.price || 0), 0),
  };
}
export function PurchaseStatus({ error, empty }) {
  if (error)
    return (
      <section className="purchase-card">
        <p role="alert">{error}</p>
        <button className="primary" onClick={() => location.reload()}>
          Reload page
        </button>
      </section>
    );
  if (empty)
    return (
      <section className="purchase-card">
        <h2>Your cart is empty</h2>
        <a className="primary" href="/bikes">
          Explore bicycles
        </a>
      </section>
    );
  return <p role="status">Loading your cart…</p>;
}
export function PurchaseRow({ item, change, busy }) {
  const { product: p, color, qty } = item;
  const colour = [...(p.colors||[]),...(p.legacyColors||[])].find((c) => c.key === color);
  const title = p.name + (colour ? ' (' + colour.name + ')' : '');
  return (
    <div className="purchase-row cart-row">
      <a className="thumb" href={p.path} aria-label={'View ' + title}>
        <img className="product-photo" src={photo(p)} alt="" width="768" height="512" />
      </a>
      <div className="cart-description">
        <a href={p.path}>
          <strong>{title}</strong>
        </a>
        <small className="cart-saving">
          You save {money(Math.max(0, (p.mrp ?? p.price) - p.price) * qty)}
        </small>
      </div>
      {change ? (
        <div className="cart-quantity">
          <button
            disabled={busy}
            aria-label={'Decrease quantity of ' + title}
            onClick={() => change(item, -1)}
          >
            −
          </button>
          <span>{qty}</span>
          <button
            disabled={busy}
            aria-label={'Increase quantity of ' + title}
            onClick={() => change(item, 1)}
          >
            +
          </button>
        </div>
      ) : <small className="checkout-qty">Qty {qty}</small>}
      <b className="cart-line-total">{money(qty * p.price)}</b>
    </div>
  );
}
export function OrderSummary({ purchase, children, showItems = false }) {
  const { subtotal, coupon, items } = purchase;
  const fullTotal=items.reduce((sum,{product,qty})=>sum+(product.mrp??product.price)*qty,0);
  const [expanded, setExpanded] = useState(false);
  const total = subtotal - (coupon?.discount || 0);
  const first = items[0];
  const quantity = items.reduce((count, item) => count + item.qty, 0);
  return (
    <section className="purchase-card order-summary">
      <h2>
        {showItems ? <>
          <span className="summary-desktop-title">Order summary</span>
          <button type="button" className="summary-toggle" aria-expanded={expanded}
            aria-controls="checkout-breakdown" aria-label={'Order summary, ' + money(total)}
            onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Order summary' : <>
              <span className="checkout-thumb">
                <img src={photo(first.product)} alt="" width="78" height="58" />
                {quantity > 1 && <small>{quantity}</small>}
              </span>
              <span className="checkout-preview">
                <strong>{first.product.name}</strong>
                <b>{money(total)}</b> <small>GST included</small>
              </span>
            </>}
          </button>
          <a href="/cart" className="textbtn">Edit cart</a>
        </> : 'Order summary'}
      </h2>
      <div id={showItems ? 'checkout-breakdown' : undefined} data-expanded={expanded}>
      {showItems && items.map(item => <PurchaseRow key={item.key} item={item} />)}
      <div className="total">
        <span>Total MRP</span>
        <span>{money(fullTotal)}</span>
      </div>
      {fullTotal>subtotal && <div className="total"><span>Product discount</span><span>−{money(fullTotal-subtotal)}</span></div>}
      {coupon && (
        <div className="total">
          <span>Coupon ({coupon.code})</span>
          <span>−{money(coupon.discount)}</span>
        </div>
      )}
      <div className="total">
        <span>{showItems ? 'Delivery via Delhivery' : 'Delivery'}</span>
        <span className={showItems ? 'delivery-free' : undefined}>Free</span>
      </div>
      </div>
      <div className="total final-total">
        <strong>Order total <small>{showItems ? 'GST included' : '(Inc. of GST)'}</small></strong>
        <strong>{!showItems && fullTotal>total && <del>{money(fullTotal)}</del>} {money(total)}</strong>
      </div>
      {children}
    </section>
  );
}
