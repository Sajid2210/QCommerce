import {checkoutAttribution} from '../lib/meta-events';
import {trackShopEvent} from '../lib/google-analytics.mjs';
import { useEffect, useRef, useState } from 'react';
import { purchaseProps } from '../lib/store-props';
import { money, storeRequest } from '../lib/catalog.mjs';
import { PurchaseLayout, PurchaseStatus, OrderSummary, usePurchase } from '../components/Purchase';
import PaymentOptions from '../components/PaymentOptions';
import DeliveryForm from '../components/DeliveryForm';
import {openGateway} from '../lib/payment-gateway';
import {itemData, trackingContext, trackActivity} from '../lib/meta-events';
import CartCoupons from '../components/CartCoupons';
export function getServerSideProps(context) {
  const { receipt } = context.query;
  if (typeof receipt === 'string' && /^[a-f0-9-]{36}$/.test(receipt)) {
    return { redirect: { destination: '/checkout/success?receipt=' + receipt, permanent: false } };
  }
  return purchaseProps(context,'checkout');
}

function showReceipt(id) {
  sessionStorage.removeItem('quesec.previousPayment');
  sessionStorage.removeItem('quesec.pendingPayment');
  sessionStorage.removeItem('quesec.checkout');
  sessionStorage.removeItem('quesec.coupon');
  location.replace('/checkout/success?receipt=' + encodeURIComponent(id));
}

export default function Checkout({purchase: initial}) {
  const purchase = usePurchase();
  const [account,setAccount]=useState(initial?.email || null);
  const [address, setAddress] = useState(initial?.address),
    [editing, setEditing] = useState(!!initial?.email && !!initial.address && initial.address.email!==initial.email),
    [loadError, setLoadError] = useState('');
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const lock = useRef(false),
    editButton = useRef(null);
  const [payment, setPayment] = useState('cod');
  const [attempt,setAttempt]=useState('');
  const gatewayProof=useRef(null);
  const [lastAttempt,setLastAttempt]=useState('');
  const [checking,setChecking]=useState(false);
  const [statusMessage,setStatusMessage]=useState('');
  const [refreshCheck,setRefreshCheck]=useState(0);
  const total=purchase.subtotal-(purchase.coupon?.discount||0);
  const checkoutTracked = useRef(false);
  useEffect(() => {
    if (checkoutTracked.current || !purchase.couponReady || purchase.error || !purchase.items.length ||
        new URLSearchParams(location.search).has('payment') || sessionStorage.getItem('quesec.pendingPayment')) return;
    checkoutTracked.current = true;
    trackShopEvent('begin_checkout', purchase.items, total);
    trackActivity('InitiateCheckout', {...itemData(purchase.items,total),
      num_items:purchase.items.reduce((sum,item)=>sum+item.qty,0)}, {coupon:purchase.coupon?.code});
  }, [purchase, total]);
  const advance=Math.round(total*20)/100;
  const onlinePayment = payment !== 'cod' && total > 0;
  const gatewayName = {upi: 'UPI', payu: 'PayU', razorpay: 'Razorpay'}[payment];
  const orderLabel = onlinePayment
    ? payment === 'semi' ? `Pay ${money(advance)}` : `Pay ${money(total)} with ${gatewayName}`
    : total === 0 ? 'Place order' : 'Place COD order';
  useEffect(()=>{
    setLastAttempt(sessionStorage.getItem('quesec.previousPayment') || '');
    const returning=new URLSearchParams(location.search).get('payment') || sessionStorage.getItem('quesec.pendingPayment');
    if(returning && /^[a-f0-9]{24}$/.test(returning))setAttempt(returning);
  },[]);
  useEffect(()=>{
    if(!attempt)return;
    let active=true;
    const controller=new AbortController();
    const deadline=setTimeout(()=>controller.abort(),12000);
    setStatusMessage('');
    setChecking(true);
    async function verify(){
      try{
        const result=await storeRequest('payments/check',{id:attempt,proof:gatewayProof.current?.id===attempt?gatewayProof.current.proof:undefined},controller.signal);
        if(!active)return;
        if(result.status==='paid'){
          showReceipt(result.receipt);return;
        }
        if(result.status==='failed'){
          sessionStorage.removeItem('quesec.previousPayment');
          sessionStorage.removeItem('quesec.pendingPayment');
          sessionStorage.removeItem('quesec.checkout');
          location.replace('/checkout/failed');return;
        }
        setStatusMessage('The gateway has not confirmed this payment yet.');
      }catch{
        if(active)setStatusMessage('We could not confirm the payment. You can check its status again.');
      }finally{
        clearTimeout(deadline);
        if(active)setChecking(false);
      }
    }
    verify();
    return ()=>{active=false;clearTimeout(deadline);controller.abort()};
  },[attempt,refreshCheck]);
  function resumeCheckout(){
    sessionStorage.setItem('quesec.previousPayment',attempt);
    sessionStorage.removeItem('quesec.pendingPayment');
    const url=new URL(location.href);
    url.searchParams.delete('payment');
    window.history.replaceState(window.history.state,'',url);
    setLastAttempt(attempt);
    setAttempt('');
    setChecking(false);
    setError('');
  }
  const hasItems = purchase.items.length > 0;
  useEffect(() => {
    if (initial || !hasItems) return;
    let active = true;
    Promise.all([storeRequest('address'),storeRequest('customer')])
      .then(([a,customer]) => {
        if (active){
          setAccount(customer.email);
          setAddress(a);
          if(customer.email && a && a.email!==customer.email)setEditing(true);
        }
      })
      .catch((e) => {
        if (active) setLoadError(e.message);
      });
    return () => {
      active = false;
    };
  }, [hasItems,initial]);
  function endEdit(saved) {
    setAddress(saved);
    setEditing(false);
    setError('');
    requestAnimationFrame(() => editButton.current?.focus());
  }
  async function placeOrder() {
    if (attempt || (account && account!==address?.email) || lock.current || !purchase.ready || !purchase.couponReady || !address) return;
    lock.current = true;
    setBusy(true);
    setError('');
    let redirecting = false;
    try {
      let requestKey = sessionStorage.getItem('quesec.checkout');
      if (!requestKey) {
        requestKey = crypto.randomUUID();
        sessionStorage.setItem('quesec.checkout', requestKey);
      }
      const payload = {
        attribution:checkoutAttribution(),
        useSavedAddress: true,
        delivery: address,
        coupon: purchase.coupon?.code,
        requestKey,
        expectedCart: purchase.cart,
        expectedTotal: purchase.subtotal - (purchase.coupon?.discount || 0),
      };
      if(onlinePayment){
        const started=await storeRequest('payments/start',{...payload,method:payment,tracking:trackingContext()});
        if(started.receipt){showReceipt(started.receipt);redirecting=true;return}
        sessionStorage.setItem('quesec.pendingPayment',started.id);
        const outcome=await openGateway(started.gateway);
        redirecting = outcome === 'redirect';
        if(outcome==='failed')setAttempt(started.id);
        if(outcome?.proof){gatewayProof.current={id:started.id,proof:outcome.proof};setAttempt(started.id)}
        if(outcome==='dismissed'){
          sessionStorage.setItem('quesec.previousPayment',started.id);
          sessionStorage.removeItem('quesec.pendingPayment');
          setError('Payment window closed. Check your payment status if money was debited.');
          setLastAttempt(started.id);
        }
        return;
      }
      const result=await storeRequest('orders',payload);
      showReceipt(result.id);
      redirecting = true;
    } catch (e) {
      if(e.message.includes('Start a new payment attempt'))sessionStorage.removeItem('quesec.checkout');
      setError(e.message);
    } finally {
      if (!redirecting) {
        lock.current = false;
        setBusy(false);
      }
    }
  }
  let body;
  if (purchase.error || loadError || !purchase.ready || !hasItems || address === undefined)
    body = <PurchaseStatus error={purchase.error || loadError} empty={!!purchase.cart && !hasItems} />;
  else
    body = (
      <>
        {address?.email && (
          <div className="purchase-layout">
            <div className="checkout-details">
            <section className="purchase-card" id="checkout">
              <h2>Delivery address</h2>
              <button
                className="textbtn"
                id="editDelivery"
                ref={editButton}
                disabled={busy}
                onClick={() => setEditing(true)}
              >
                Edit address
              </button>
              <address>
                <strong>{address.name}</strong>
                <div>{[address.address, address.city, address.state, address.pin].filter(Boolean).join(', ')}</div>
                <div className="delivery-contact-line">{[address.phone, address.email].filter(Boolean).join(' - ')}</div>
              </address>
            </section>
            <PaymentOptions advance={advance} balance={total-advance} selected={payment} busy={busy} onChange={setPayment} />
            </div>
            <div className="checkout-sidebar">
            <CartCoupons purchase={purchase} busy={busy} collapsible />
            <OrderSummary purchase={purchase} showItems>
              {payment==='semi' && <p>Pay now {money(advance)} · Due on delivery {money(total-advance)}</p>}
              <p className="checkout-consent">By placing your order, you agree to our <a href="/page/terms-and-conditions" target="_blank" rel="noopener">Terms and Conditions</a> and <a href="/page/privacy-policy" target="_blank" rel="noopener">Privacy Policy</a>.</p>
              <button className="primary wide" disabled={!!attempt || busy || !purchase.couponReady} onClick={placeOrder}>
                {busy ? (onlinePayment ? 'Processing payment…' : 'Placing order…') : orderLabel}
              </button>
              <p id="orderError" role="alert">
                {error}
              </p>
              {error && (
                <a className="textbtn" href="/checkout">
                  Reload checkout
                </a>
              )}
            </OrderSummary>
            </div>
          </div>
        )}
        {(!address?.email || editing) && (
          <DeliveryForm account={account} onVerified={setAccount} address={address} onSave={endEdit} onCancel={() => account && account!==address?.email ? location.assign('/cart') : endEdit(address)} />
        )}
      </>
    );
  return (
    <PurchaseLayout checkout>
      {attempt ? <section className="purchase-card checkout-recovery">
        <h2>Payment status</h2>
        <p role="status">{checking || !statusMessage ? 'Checking your payment…' : statusMessage}</p>
        <p>If money was debited, check the status before placing another order.</p>
        <div>
          <button className="primary" onClick={resumeCheckout}>Return to checkout</button>
          <button className="textbtn" disabled={checking} onClick={()=>setRefreshCheck(v=>v+1)}>Check status</button>
        </div>
      </section> : lastAttempt && <button className="textbtn" onClick={()=>setAttempt(lastAttempt)}>Check previous payment</button>}
      {body}
    </PurchaseLayout>
  );
}
