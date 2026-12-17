import { money } from '../lib/catalog.mjs';

export default function PaymentOptions({ selected, onChange, busy, advance, balance }) {
  const semi = selected === 'semi';
  return (
    <fieldset className="purchase-card payment-options" disabled={busy} aria-labelledby="paymentHeading">
      <h2 id="paymentHeading">Payment options</h2>
      <label className="payment-choice">
        <input type="radio" name="paymentPlan" value="semi" aria-label="Semi COD"
          checked={semi} onChange={() => onChange('semi')} aria-describedby={semi ? 'paymentSplit' : undefined} />
        <strong>Semi COD</strong>
        {semi ? (
          <span className="payment-split" id="paymentSplit">
            <span className="split-bar" aria-hidden="true"><span>20%</span><span>80%</span></span>
            <span className="split-amounts" aria-live="polite">
              <span>Pay now · 20%<b>{money(advance)}</b>via PayU</span>
              <span>On delivery · 80%<b>{money(balance)}</b></span>
            </span>
          </span>
        ) : <small>20% now via PayU, 80% on delivery</small>}
      </label>
      <label className="payment-choice">
        <input type="radio" name="paymentPlan" value="full" aria-label="Pay in full"
          checked={!semi} onChange={() => onChange('upi')} />
        <strong>Pay in full</strong>
        {semi && <small>UPI / PayU / Razorpay</small>}
      </label>
      {!semi && (
        <div className="payment-gateways" role="radiogroup" aria-label="Online payment method">
          <label className="payment-choice upi-choice">
            <input type="radio" name="paymentMethod" value="upi" aria-label="Pay with UPI"
              checked={selected === 'upi'} onChange={() => onChange('upi')} />
            <img src="/payments/upi.svg" alt="UPI" className="upi-logo" />
            <span className="upi-apps">
              <img src="/payments/gpay.svg" alt="Google Pay" />
              <img src="/payments/phonepe.svg" alt="PhonePe" />
              <img src="/payments/paytm.svg" alt="Paytm" />
            </span>
          </label>
          {['PayU', 'Razorpay'].map(name => {
            const method = name.toLowerCase();
            return (
              <label key={method} className="payment-choice">
                <input type="radio" name="paymentMethod" value={method} aria-label={name}
                  checked={selected === method} onChange={() => onChange(method)} />
                <img src={'/payments/' + method + '.svg'} alt={name} />
              </label>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}
