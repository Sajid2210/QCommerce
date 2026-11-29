import { useEffect, useRef, useState } from 'react';
import { storeRequest } from '../lib/catalog.mjs';

import EmailVerification from './EmailVerification';

export default function DeliveryForm({ address, account, onVerified, onSave, onCancel }) {
  const dialog = useRef(null),
    lock = useRef(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [email,setEmail]=useState(account || address?.email || '');
  const [pin,setPin]=useState(address?.pin||'');
  const [locality,setLocality]=useState({city:address?.city||'',state:address?.state||''});
  const [pinMessage,setPinMessage]=useState('');
  const edited=useRef(new Set()),lookupNeeded=useRef(!address?.city||!address?.state);
  function changePin(value){
    lookupNeeded.current=true;edited.current.clear();setLocality({city:'',state:''});setPinMessage('');setPin(value);
  }
  function changePlace(field,value){
    edited.current.add(field);setLocality(current=>({...current,[field]:value}));
  }
  useEffect(()=>{
    if(!lookupNeeded.current||!/^[1-9]\d{5}$/.test(pin))return;
    let active=true;
    setPinMessage('Finding city and state…');
    storeRequest('pincode/'+pin).then(place=>{
      if(!active)return;
      setLocality(current=>({city:edited.current.has('city')?current.city:place.city,state:edited.current.has('state')?current.state:place.state}));
      setPinMessage('');
    }).catch(()=>{if(active)setPinMessage('Enter your city and state manually.')});
    return ()=>{active=false};
  },[pin]);
  const [matched,setMatched]=useState('');
  useEffect(()=>{
    const target=email.trim().toLowerCase();
    if(account || !target || !dialog.current?.querySelector('[name=email]')?.validity.valid)return;
    let active=true;
    const timer=setTimeout(()=>{
      storeRequest('customer/lookup',{email:target}).then(({exists})=>{
        if(active)setMatched(exists?target:'');
      }).catch(()=>{if(active)setMatched('')});
    },450);
    return ()=>{active=false;clearTimeout(timer)};
  },[email,account]);
  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    modal.querySelector('input').focus();
    return () => modal.close();
  }, []);
  async function submit(e) {
    e.preventDefault();
    if (lock.current) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      onSave(await storeRequest('address', data));
    } catch (err) {
      setError(err.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function leave() {
    if (lock.current) return;
    if (address?.email) onCancel();
    else location.assign('/cart');
  }
  return (
    <dialog
      id="addressDialog"
      ref={dialog}
      aria-labelledby="deliveryHeading"
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
    >
      <form id="deliveryForm" className="purchase-card form" onSubmit={submit}>
        <h2 id="deliveryHeading">Delivery address</h2>
        <label>
          Phone number
          <input
            type="tel"
            name="phone"
            autoComplete="tel"
            maxLength={20}
            pattern={'(?:\\+91 ?)?[0-9]{10}'}
            placeholder="10-digit mobile number"
            defaultValue={address?.phone}
            required
          />
        </label>
        <div className="delivery-contact">
          <label>
            Full name
            <input name="name" maxLength={100} autoComplete="name" defaultValue={address?.name} required />
          </label>
          <div><label>
            Email address
            <input type="email" name="email" maxLength={254} autoComplete="email" value={account || email} readOnly={!!account} onChange={e=>{setMatched('');setEmail(e.target.value)}} required />
          </label>
          {!account && matched && matched===email.trim().toLowerCase() && <EmailVerification key={matched} email={matched} onVerified={onVerified} sendLabel="Verify email"/>}
          </div>
        </div>
        <label>
          Full address
          <textarea
            name="address"
            rows={2}
            minLength={5}
            maxLength={500}
            autoComplete="street-address"
            defaultValue={address?.address}
            required
          />
        </label>
        <div className="delivery-locality">
          <label>
            PIN code
            <input
              name="pin"
              pattern="[1-9][0-9]{5}"
              maxLength={6}
              inputMode="numeric"
              autoComplete="postal-code"
              value={pin} onChange={e=>changePin(e.target.value)}
              required
            />
          </label>
          <label>
            City
            <input
              name="city"
              maxLength={100}
              autoComplete="address-level2"
              value={locality.city} onChange={e=>changePlace('city',e.target.value)}
              required
            />
          </label>
        </div>
        <label>
          State
          <input
            name="state"
            maxLength={100}
            autoComplete="address-level1"
            value={locality.state} onChange={e=>changePlace('state',e.target.value)}
            required
          />
        </label>
        {pinMessage && <p role="status">{pinMessage}</p>}
        <p id="addressError" role="alert">
          {error}
        </p>
        <button className="primary wide" disabled={busy}>
          {busy ? 'Saving address…' : 'Submit address'}
        </button>
        <button className="textbtn" type="button" id="addressBack" disabled={busy} onClick={leave}>
          {address?.email ? 'Cancel' : 'Back to cart'}
        </button>
      </form>
    </dialog>
  );
}
