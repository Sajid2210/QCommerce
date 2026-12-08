import { useRef, useState } from 'react';
import { purchaseProps } from '../lib/store-props';
import { storeRequest } from '../lib/catalog.mjs';
import {trackingContext, pixelEvent, itemData} from '../lib/meta-events';
import {trackShopEvent} from '../lib/google-analytics.mjs';
import { useStore } from '../components/Storefront';
import {
  PurchaseLayout,
  PurchaseStatus,
  PurchaseRow,
  OrderSummary,
  usePurchase,
} from '../components/Purchase';
import CartCoupons from '../components/CartCoupons';
export const getServerSideProps = (context) => purchaseProps(context,'cart');
export default function Cart() {
  const purchase = usePurchase(),
    { setCart } = useStore();
  const lock = useRef(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function change({ product, color }, delta) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const tracking = delta > 0 ? trackingContext() : null;
      const cart = await storeRequest('cart/items', { id: product.id, color, delta, tracking });
      trackShopEvent(delta > 0 ? 'add_to_cart' : 'remove_from_cart', [{product, qty: 1, color}], product.price);
      if (tracking) pixelEvent('AddToCart', itemData([{product, qty:1}],product.price), tracking.id);
      sessionStorage.removeItem('quesec.checkout');
      setCart(cart);
    } catch (e) {
      setError(e.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <PurchaseLayout>
      {purchase.error || !purchase.cart || !purchase.items.length ? (
        <PurchaseStatus error={purchase.error} empty={!!purchase.cart && !purchase.items.length} />
      ) : (
        <div className="purchase-layout">
          <section className="purchase-card">
            <h1 className="cart-heading">Cart items</h1>
            {purchase.items.map((item) => (
              <PurchaseRow key={item.key} item={item} change={change} busy={busy || !purchase.ready} />
            ))}
            {error && <p role="alert">{error}</p>}
          </section>
          <div className="cart-sidebar">
            {purchase.ready ? (
              <>
                <CartCoupons purchase={purchase} busy={busy} desktopOnly />
                <OrderSummary purchase={purchase}>
                  {busy ? (
                    <button className="primary wide" disabled>
                      Updating cart…
                    </button>
                  ) : (
                    <a className="primary wide" href="/checkout">
                      Proceed to checkout
                    </a>
                  )}
                </OrderSummary>
              </>
            ) : (
              <p role="status">Updating summary…</p>
            )}
          </div>
        </div>
      )}
    </PurchaseLayout>
  );
}
