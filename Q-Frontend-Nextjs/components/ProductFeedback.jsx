import styles from '../styles/ProductFeedback.module.css';
import { useRef, useState } from 'react';
import { money, storeRequest } from '../lib/catalog.mjs';
import Icon from './StoreIcon';

function useProductForm(endpoint, product) {
  const key = useRef(null),
    pending = useRef(false);
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState('');
  async function submit(fields) {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true);
    setStatus('');
    try {
      // getRandomValues also works on local HTTP storefronts accessed by LAN IP.
      key.current ||= Array.from(crypto.getRandomValues(new Uint8Array(18)), byte =>
        byte.toString(16).padStart(2, '0')
      ).join('');
      await storeRequest(endpoint, { ...fields, product, requestKey: key.current });
      key.current = null;
      return true;
    } catch (e) {
      setStatus(e.message);
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { submit, busy, status, setStatus };
}
export function Reviews({ p, reviews }) {
  const [limit, setLimit] = useState(2),
    [rating, setRating] = useState(0),
    [hover, setHover] = useState(null);
  const form = useProductForm('reviews', p.id);
  function pointerRating(e) {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.max(0.5, Math.min(5, Math.ceil(((e.clientX - r.left) * 10) / r.width) / 2));
  }
  async function send(e) {
    e.preventDefault();
    if (!rating) {
      form.setStatus('Choose a rating from 0.5 to 5 stars.');
      return;
    }
    if (await form.submit({ ...Object.fromEntries(new FormData(e.currentTarget)), rating })) {
      window.history.replaceState(null, '', '#customerReviews');
      location.reload();
    }
  }
  return (
    <section className={styles.pdpReviews} id="customerReviews">
      <h2>Customer Reviews</h2>
      <div className={styles.reviewPanel}>
        <details className={styles.reviewEditor}>
          <summary>Write a review</summary>
          <form onSubmit={send}>
            <label>
              Your name
              <input name="name" autoComplete="name" maxLength={80} required />
            </label>
            <label>
              Rating
              <span className={styles.ratingRow}>
                <span className={styles.starPicker}>
                  <span className={styles.starTrack} aria-hidden="true">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <span
                        key={i}
                        style={{
                          '--filled': Math.min(1, Math.max(0, (hover ?? rating) - i)) * 100 + '%',
                        }}
                      >
                        ★
                      </span>
                    ))}
                  </span>
                  <input
                    type="range"
                    aria-label="Rating in stars"
                    min="0"
                    max="5"
                    step=".5"
                    value={rating}
                    aria-valuetext={rating ? rating + ' out of 5 stars' : 'Choose a rating'}
                    onChange={(e) => setRating(+e.target.value)}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.currentTarget.focus();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setHover(pointerRating(e));
                    }}
                    onPointerMove={(e) => {
                      if (e.pointerType === 'mouse' || e.buttons) setHover(pointerRating(e));
                    }}
                    onPointerUp={(e) => {
                      setRating(pointerRating(e));
                      setHover(null);
                    }}
                    onPointerLeave={() => setHover(null)}
                    onPointerCancel={() => setHover(null)}
                  />
                </span>
                <span>{rating ? rating + ' / 5' : ''}</span>
              </span>
            </label>
            <label>
              Review title
              <input name="title" maxLength={120} required />
            </label>
            <label>
              Review description
              <textarea name="description" rows={4} maxLength={2000} required />
            </label>
            <button className="primary" disabled={form.busy}>
              Post review
            </button>
            <p role="status">{form.status}</p>
          </form>
        </details>
        {reviews.slice(0, limit).map((r, i) => (
          <article key={r.id || i} className={styles.customerReview}>
            <div className={styles.reviewScore}>
              <span
                className={styles.reviewStars}
                style={{ '--filled': r.half_stars * 10 + '%' }}
                aria-hidden="true"
              >
                ★★★★★
              </span>
              {r.half_stars / 2} / 5
            </div>
            <h3>{r.title}</h3>
            <p>{r.description}</p>
            <small>
              {r.name}
              {r.sample ? ' · Sample review' : r.adminAdded ? (
                <>
                  {r.customerConfirmed ? (
                    <span className={styles.reviewBadge} title="The store reports that the customer approved this review for publication.">
                      <Icon name="check" /> Customer Confirmed
                    </span>
                  ) : ' · Added by store'}
                  {r.verifiedSeller && (
                    <span className={styles.reviewBadge} title="The store reports that it checked the seller’s identity.">
                      <Icon name="shop" /> Verified Seller
                    </span>
                  )}
                </>
              ) : r.verifiedPurchase && (
                <span className={styles.reviewBadge}>
                  <Icon name="shield" /> Verified Purchase
                </span>
              )}
            </small>
          </article>
        ))}
        {limit < reviews.length && (
          <button className={styles.reviewsMore} onClick={() => setLimit(limit + 5)}>
            View More
          </button>
        )}
      </div>
    </section>
  );
}
export function FAQ({ p, specs, collection, series }) {
  const dialog = useRef(null);
  const [sent, setSent] = useState(false),
    form = useProductForm('questions', p.id);
  const wheels = specs.find((s) => /wheel/i.test(s)),
    gears = specs.find((s) => /speed/i.test(s));
  const questions = series ? series.faqs.map(f=>[f.question,f.answer]) : [
    wheels
      ? ['What wheel size does this bike have?', p.name + ' comes with ' + wheels + '.']
      : !specs.length ? ['Is this product in stock?', p.stock ? 'Yes, it is currently available.' : 'It is currently out of stock.']
      : ['What are the main features?', specs.join(' · ') + '.'],
    gears
      ? ['What gearing does it use?', p.name + ' has a ' + gears.toLowerCase() + ' drivetrain.']
      : [
          'Which collection is it part of?',
          p.series ? p.name + ' is part of the ' + p.series + ' in our ' + collection + ' collection.' : p.name + ' is part of our ' + collection + ' collection.',
        ],
    p.colors?.length
      ? ['Which colours are available?', p.colors.map((c) => c.name).join(', ') + '.']
      : ['What is the listed price?', money(p.price) + '.'],
    ['Does the price include GST?', 'Yes. The displayed price of ' + money(p.price) + ' includes GST.'],
    ['How much is delivery?', 'Shipping is free for this product.'],
  ];
  return (
    <section className="pdp-faq">
      <h2>Frequently Asked Questions</h2>
      <div className={styles.faqCard}>
        <div className={styles.faqAction}>
          <button
            onClick={() => {
              setSent(false);
              form.setStatus('');
              dialog.current.showModal();
            }}
          >
            Ask a Question
          </button>
        </div>
        {questions.map(([q, a]) => (
          <details key={q} name="product-faq">
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
      <dialog id="questionDialog" ref={dialog} aria-labelledby="askHeading">
        <div className="question-top">
          <div>
            <h2 id="askHeading">Ask a Question</h2>
            <p>{p.name}</p>
          </div>
          <form method="dialog">
            <button aria-label="Close question form">×</button>
          </form>
        </div>
        {!sent && (
          <form
            id="questionForm"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await form.submit(Object.fromEntries(new FormData(e.currentTarget)))) {
                setSent(true);
                dialog.current.querySelector('button').focus();
              }
            }}
          >
            <label>
              Your name
              <input name="name" autoComplete="name" maxLength={80} required />
            </label>
            <label>
              Phone number
              <input name="phone" type="tel" autoComplete="tel" maxLength={30} required />
            </label>
            <label>
              Your question
              <textarea name="question" rows={3} maxLength={2000} required />
            </label>
            <button className="primary" disabled={form.busy}>
              Submit Question
            </button>
          </form>
        )}
        <p id="questionStatus" role="status">
          {sent ? 'Your question has been submitted.' : form.status}
        </p>
      </dialog>
    </section>
  );
}
