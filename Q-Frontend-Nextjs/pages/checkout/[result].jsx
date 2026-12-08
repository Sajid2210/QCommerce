import Head from 'next/head';
import { useEffect, useRef } from 'react';
import { trackShopEvent } from '../../lib/google-analytics.mjs';
import { money } from '../../lib/catalog.mjs';
import { storeProps } from '../../lib/store-props';

export async function getServerSideProps(context) {
  const { result, receipt } = context.query;
  if (!['success', 'failed'].includes(result)) return { notFound: true };
  context.res.setHeader('Cache-Control', 'private, no-store');
  let order = null;
  if (result === 'success' && typeof receipt === 'string' && /^[a-f0-9-]{36}$/.test(receipt)) {
    const origin = process.env.STORE_ORIGIN || 'http://127.0.0.1:3000';
    try {
      const response = await fetch(origin + '/api/receipt/' + receipt, {
        headers: { cookie: context.req.headers.cookie || '' }, cache: 'no-store',
      });
      if (response.ok) order = await response.json();
    } catch {
      // Allow the customer to reload if the receipt service is temporarily unavailable.
    }
  }
  return storeProps(context, { result, order });
}

export default function CheckoutResult({ result, order }) {
  const reported = useRef(null);
  useEffect(() => {
    if (result !== 'success' || !order?.id || reported.current === order.id) return;
    reported.current = order.id;
    const items = (order.items || []).map(line => ({
      product: {id: line.id, name: line.name, price: line.unitPrice},
      qty: line.quantity,
      color: line.color,
    }));
    trackShopEvent('purchase', items, order.total, {transaction_id: order.id});
  }, [result, order]);
  const failed = result === 'failed';
  const title = failed ? 'Payment unsuccessful' : order ? 'Congratulations!' : 'Receipt unavailable';
  const paid = order?.paidPaise || 0;
  const message = failed
    ? 'Your payment could not be completed. Return to checkout to try again or choose another payment method.'
    : !order ? 'We could not load this order confirmation. Reload this page or check your orders.'
    : paid > 0 ? 'We received your payment and confirmed your order.' : 'Your order is confirmed. Thank you for shopping with Quesec Rides.';
  return (
    <main className="payment-result">
      <Head><title>{`${title} | Quesec Rides`}</title></Head>
      <section className="purchase-card result-card" aria-labelledby="result-title">
        <span className={'result-symbol ' + (order ? 'result-success' : '')} aria-hidden="true">{order ? '✓' : '!'}</span>
        <h1 id="result-title">{title}</h1>
        <p>{message}</p>
        {order && <dl>
          <div><dt>Order reference</dt><dd>{order.id}</dd></div>
          <div><dt>Order total</dt><dd>{money(order.total)}</dd></div>
          <div><dt>Paid online</dt><dd>{money(paid / 100)}</dd></div>
          <div><dt>Due on delivery</dt><dd>{money((Math.round(order.total * 100) - paid) / 100)}</dd></div>
        </dl>}
        <div className="result-actions">
          <a className="primary" href={failed ? '/checkout' : '/account'}>{failed ? 'Retry payment' : 'View my orders'}</a>
          <a className="textbtn" href={failed ? '/cart' : '/'}>{failed ? 'View cart' : 'Continue shopping'}</a>
        </div>
      </section>
    </main>
  );
}
