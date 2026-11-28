import { useEffect, useRef, useState } from 'react';
export default function CartCoupons({ purchase, busy, collapsible = false, desktopOnly = false }) {
  const { coupons, coupon, selectCoupon } = purchase;
  const [desktop,setDesktop] = useState(false);
  useEffect(() => {
    if (!desktopOnly) return;
    const media = matchMedia('(min-width:721px)');
    const sync = () => setDesktop(media.matches);
    sync();
    media.addEventListener('change',sync);
    return () => media.removeEventListener('change',sync);
  }, [desktopOnly]);
  const canCollapse = collapsible || (desktopOnly && desktop);
  const [expanded, setExpanded] = useState(false);
  const [input, setInput] = useState(coupon?.code || ''),
    [status, setStatus] = useState('');
  const dialog = useRef(null),
    drag = useRef(null),
    track = useRef(null),
    field = useRef(null);
  useEffect(() => {
    setInput(coupon?.code || '');
    setStatus('');
  }, [coupon?.code]);
  useEffect(() => {
    const rail = track.current;
    function scrollCards(event) {
      if (event.ctrlKey || event.shiftKey || event.deltaX || !event.deltaY) return;
      // Leave native touchpad gestures alone. Translate mouse wheel notches along the rail.
      if (event.deltaMode === 0 && Math.abs(event.deltaY) < 50) return;
      const limit = rail.scrollWidth - rail.clientWidth;
      if (event.deltaY > 0 ? rail.scrollLeft >= limit - 1 : rail.scrollLeft <= 1) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rail.clientWidth : 1;
      rail.scrollBy({
        left: event.deltaY * unit,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    }
    rail.addEventListener('wheel', scrollCards, { passive: false });
    return () => rail.removeEventListener('wheel', scrollCards);
  }, []);
  function apply(code) {
    const offer = coupons.find((c) => c.code === code.trim().toUpperCase());
    if (!offer?.discount) {
      setStatus(offer?.detail || 'This code is unavailable for your cart.');
      return;
    }
    selectCoupon(offer.code);
    setInput(offer.code);
    setStatus('');
    if (dialog.current.open) dialog.current.close();
    field.current.focus({ preventScroll: true });
  }
  const eligible = coupons.filter((c) => c.discount > 0).sort((a, b) => b.discount - a.discount);
  const cards = eligible.map((c) => (
    <article key={c.code} className="pdp-offer">
      <h3>{c.title}</h3>
      <p>{c.detail}</p>
      <button className="textbtn" disabled={busy} onClick={() => apply(c.code)}>
        Apply {c.code}
      </button>
    </article>
  ));
  return (
    <section className="purchase-card pdp-offers cart-offers">
      <h2>
        {canCollapse ? (
          <button type="button" className="summary-toggle" aria-controls="checkout-coupons"
            aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            Coupons &amp; offers
          </button>
        ) : 'Coupons & offers'}
      </h2>
      <div id={canCollapse ? 'checkout-coupons' : undefined} hidden={canCollapse && !expanded}>
      <div
        ref={track}
        className="pdp-offer-track"
        tabIndex={0}
        role="region"
        aria-label="Available coupons and offers"
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button === 0 && !e.target.closest('button')) {
            drag.current = [e.clientX, e.currentTarget.scrollLeft];
            e.currentTarget.setPointerCapture(e.pointerId);
          }
        }}
        onPointerMove={(e) => {
          if (drag.current) {
            e.currentTarget.classList.add('is-dragging');
            e.currentTarget.scrollLeft = drag.current[1] + drag.current[0] - e.clientX;
          }
        }}
        onLostPointerCapture={(e) => {
          drag.current = null;
          e.currentTarget.classList.remove('is-dragging');
        }}
      >
        {cards.slice(0, 3)}
        {cards.length === 0 && <p>No coupons apply to the items in your cart.</p>}
        {cards.length > 0 && <button
          className="pdp-offer pdp-offers-all"
          aria-haspopup="dialog"
          onClick={() => dialog.current.showModal()}
        >
          View all coupons
        </button>}
      </div>
      <dialog
        ref={dialog}
        id="allOffers"
        aria-labelledby="allOffersTitle"
        onClick={(e) => {
          if (e.target === dialog.current) {
            const r = dialog.current.getBoundingClientRect();
            if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
              dialog.current.close();
          }
        }}
      >
        <header className="pdp-offers-head">
          <h2 id="allOffersTitle">Available coupons &amp; offers</h2>
          <form method="dialog">
            <button aria-label="Close coupons">×</button>
          </form>
        </header>
        <div className="pdp-offers-list">{cards}</div>
      </dialog>
      <form
        id="cartCouponForm"
        onSubmit={(e) => {
          e.preventDefault();
          apply(input);
        }}
      >
        <label htmlFor="cartCode">Coupon code</label>
        <div>
          <input
            ref={field}
            id="cartCode"
            placeholder="Enter coupon code"
            maxLength={80}
            required
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button className="primary" disabled={busy}>
            Apply
          </button>
        </div>
      </form>
      {coupon && (
        <button className="textbtn" disabled={busy} onClick={() => selectCoupon('')}>
          Remove coupon
        </button>
      )}
      <p id="couponStatus" role="status">
        {status || (coupon ? coupon.code + ' applied.' : '')}
      </p>
      </div>
    </section>
  );
}
