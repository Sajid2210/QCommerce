import {money} from '../lib/catalog.mjs';

const methods = {
  upi: 'Pay with UPI',
  payu: 'PayU',
  razorpay: 'Razorpay',
  semi: 'Semi cash on delivery',
  cod: 'Cash on delivery',
};

export default function PaymentOptions({ selected, onChange, busy, advance, balance }) {
  function radio(method) {
    return (
      <input type="radio" name="paymentMethod" value={method} aria-label={methods[method]}
        checked={selected === method} onChange={() => onChange(method)} />
    );
  }
  return (
    <fieldset className="purchase-card payment-options" disabled={busy} aria-labelledby="paymentHeading">
      <h2 id="paymentHeading">Payment options</h2>
      <label className="payment-choice upi-choice">
        {radio('upi')}
        <span>Pay with</span>
        <img src="/payments/upi.svg" alt="UPI" className="upi-logo" />
        <span className="upi-apps">
          <img src="/payments/gpay.svg" alt="Google Pay" />
          <img src="/payments/phonepe.svg" alt="PhonePe" />
          <img src="/payments/paytm.svg" alt="Paytm" />
        </span>
      </label>
      <div className="payment-gateways">
        {['payu', 'razorpay'].map((method) => (
          <label key={method} className="payment-choice">
            {radio(method)}
            <img src={`/payments/${method}.svg`} alt={methods[method]} />
          </label>
        ))}
      </div>
      <label className="payment-choice">
        {radio('semi')} <span>Semi cash on delivery</span>
        {selected === 'semi' && <small>Pay 20% ({money(advance)}) now with Razorpay and {money(balance)} on delivery.</small>}
      </label>
      <label className="payment-choice standard-cod">{radio('cod')} Cash on delivery</label>
    </fieldset>
  );
}
