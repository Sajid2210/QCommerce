import { useRef, useState } from 'react';
import { money } from '../lib/catalog.mjs';
import {companyDetails} from '../lib/company.mjs';
export function Benefits() {
  return (
    <section className="pdp-benefits">
      <h2>Additional Benefits</h2>
      <ul>
        <li>
          <span>
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m12 2 3 1.5 3.4.5 1.2 3.2 2 2.8-1 3.3-.2 3.5-3 1.8-2.5 2.4-3.4-.6-3.4.1-2.1-2.7-2.7-2 .2-3.5-.5-3.4 2.5-2.4L7.4 4l3.4-.3Z" />
              <path d="m9 15 6-7" />
              <circle cx="9" cy="9" r="1.4" />
              <circle cx="15" cy="14.5" r="1.4" />
            </svg>
          </span>
          Exclusive Offers
        </li>
        <li>
          <span>
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 5h12v12H8m-5 0H2v-4m12-6h4l4 5v5h-2m-4 0h-2M3 10h6m-8 2h5" />
              <circle cx="6" cy="17" r="2" />
              <circle cx="18" cy="17" r="2" />
            </svg>
          </span>
          Free Shipping
        </li>
        <li>
          <span>
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m12 2 8 4v6c0 5-4 8.5-8 10-4-1.5-8-5-8-10V6z" />
              <path d="m8.5 11.5 2.5 2.5 4.5-5" />
            </svg>
          </span>
          Lifetime Frame Warranty
        </li>
        <li>
          <span>
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 20V5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v3h-4V5a2 2 0 0 1 2-2M17 8v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1h10v1a2 2 0 0 0 2 2M9 14h5" />
              <path d="m9 8 1.5 1.5L14 6" />
            </svg>
          </span>
          GST Benefit
        </li>
      </ul>
    </section>
  );
}
const specTypes = [
  [/wheel/i, 'Wheel size', 'M12 2a10 10 0 1 0 .01 0ZM12 3v18M3 12h18M5 5l14 14M5 19 19 5'],
  [/speed/i, 'Gearing', 'M4 8h14l-3-3m5 11H6l3 3'],
  [/motor/i, 'Motor', 'M13 2 5 14h6l-1 8 9-13h-7z'],
  [/assist/i, 'Assistance', 'M4 19h16M8 16l5-9m-3 1 4-2 1 4'],
  [/fit/i, 'Fit', 'M3 8h18v8H3zM7 8v4m4-4v3m4-3v4'],
  [/shell/i, 'Shell', 'M3 15a9 9 0 0 1 18 0l-4 1-2 4-4-4H3z'],
];
function Offer({ offer }) {
  const [status, setStatus] = useState('');
  return (
    <article className="pdp-offer">
      <h3>{offer.title}</h3>
      <p>{offer.description}</p>
      {offer.code && (
        <div className="pdp-code">
          <code>{offer.code}</code>
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(offer.code);
                setStatus('Copied');
              } catch {
                setStatus('Select and copy the code');
              }
            }}
          >
            Copy code
          </button>
          <small role="status">{status}</small>
        </div>
      )}
    </article>
  );
}
export function Offers({ p }) {
  const dialog = useRef(null),
    drag = useRef(null);
  const offers = [...(p.coupons || [])];
  if (p.mrp > p.price)
    offers.push({
      title: 'Save ' + money(p.mrp - p.price),
      description: 'Already included in the selling price',
    });
  offers.push({ title: 'Free shipping', description: 'Delivery charge ' + money(0) + ' at checkout' });
  const cards = offers.map((offer, i) => <Offer key={i} offer={offer} />);
  return (
    <section className="pdp-offers">
      <h2>Coupons &amp; Offers</h2>
      <div
        className="pdp-offer-track"
        tabIndex={0}
        role="region"
        aria-label="Available offers"
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && !e.target.closest('button,code')) {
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
        {cards}
        <button className="pdp-offer pdp-offers-all" onClick={() => dialog.current.showModal()}>
          View all offers
        </button>
      </div>
      <dialog
        id="allOffers"
        ref={dialog}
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
          <h2 id="allOffersTitle">All offers</h2>
          <form method="dialog">
            <button aria-label="Close offers">×</button>
          </form>
        </header>
        <div className="pdp-offers-list">{cards}</div>
      </dialog>
    </section>
  );
}
export function Specifications({ p, series, specs }) {
  const [tab, setTab] = useState(0);
  const subject =
    p.category === 'Accessories'
      ? p.name
      : p.category === 'Mountain'
        ? 'MTB Bicycle'
        : p.category === 'Electric'
          ? 'Electric Cycle'
          : p.category + ' Bike';
  return (
    <section className="pdp-details">
      <h2 id="knowHeading">Know Your {subject}</h2>
      <div className="pdp-info-card">
        <div className="pdp-info-tabs" role="tablist" aria-labelledby="knowHeading">
          {['Product Details', 'Specifications'].map((t, i) => (
            <button
              key={t}
              role="tab"
              id={'specTab' + i}
              aria-controls={i ? 'productSpecs' : 'productHighlights'}
              aria-selected={tab === i}
              tabIndex={tab === i ? 0 : -1}
              onClick={() => setTab(i)}
              onKeyDown={(e) => {
                const to = { ArrowLeft: 1 - i, ArrowRight: 1 - i, Home: 0, End: 1 }[e.key];
                if (to !== undefined) {
                  e.preventDefault();
                  setTab(to);
                  e.currentTarget.parentElement.children[to].focus();
                }
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <div role="tabpanel" aria-labelledby="specTab0" id="productHighlights" hidden={tab !== 0}>
          <ul>
            {specs.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
        <div role="tabpanel" aria-labelledby="specTab1" id="productSpecs" hidden={tab !== 1}>
          {series ? series.specifications.map(({name,value},i)=><div className="spec-item" key={i}><div><strong>{name}</strong><p>{value}</p></div></div>) : specs.map((s) => {
            const [, label, path] = specTypes.find(([re]) => re.test(s)) || [
              null,
              'Feature',
              'M4 12l5 5L20 6',
            ];
            return (
              <div className="spec-item" key={s}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={path} />
                </svg>
                <div>
                  <strong>{label}</strong>
                  <p>{s}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <details className="pdp-additional" open>
        <summary>Additional Details</summary>
        <dl>
          {[
            ['SKU', p.sku], ['Net Quantity', '1'], ['Box Dimensions', p.boxDimensions],
            ...Object.entries(companyDetails),
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v || 'Not provided'}</dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}
