import Head from 'next/head';
import {useState,useEffect} from 'react';
import {storeProps} from '../lib/store-props';
import {money,storeRequest} from '../lib/catalog.mjs';
import {useStore} from '../components/Storefront';
import EmailVerification from '../components/EmailVerification';

export const getServerSideProps = context => storeProps(context);
export default function Account(){
  const {cart,cartLoadError}=useStore();
  const [account,setAccount]=useState(undefined),[email,setEmail]=useState(''),[orders,setOrders]=useState(null);
  const [editing,setEditing]=useState(false),[error,setError]=useState('');
  useEffect(()=>{
    if(!cart)return;
    let active=true;
    storeRequest('customer').then(data=>{if(active)setAccount(data.email)}).catch(e=>{if(active)setError(e.message)});
    return ()=>{active=false};
  },[cart]);
  useEffect(()=>{
    if(!account)return;
    let active=true;
    storeRequest('orders').then(rows=>{if(active)setOrders(rows)}).catch(e=>{if(active)setError(e.message)});
    return ()=>{active=false};
  },[account]);
  function verified(value){setAccount(value);setOrders(null);setEmail('');setEditing(false);setError('')}
  async function logout(){
    try{await storeRequest('customer/logout',{});location.replace('/account')}catch(e){setError(e.message)}
  }
  return <main className="customer-account"><Head><title>My account | Quesec Bikes</title></Head>
    <section className="purchase-card form">
      <h1>{account===null?'Customer login':'My account'}</h1>
      {(error||cartLoadError)&&<p role="alert">{error||cartLoadError}</p>}
      {account===undefined && !error && !cartLoadError && <p>Loading account…</p>}
      {account===null && <>
        <p>Use the email from your order to log in.</p>
        <label>Email address<input type="email" autoComplete="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} /></label>
        <EmailVerification key={email} email={email.trim()} onVerified={verified}/>
      </>}
      {account && <>
        <p>{account}</p>
        <button className="textbtn" onClick={()=>{setEditing(!editing);setEmail('')}}>{editing?'Cancel':'Change email'}</button>
        {editing && <>
          <label>New email address<input type="email" autoComplete="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></label>
          <EmailVerification key={email} email={email.trim()} change onVerified={verified}/>
        </>}
        <h2>My orders</h2>
        {orders===null ? <p>Loading orders…</p> : orders.length ? orders.map(o=><article className="account-order" key={o.id}>
          <strong>{money(o.total)} · {o.status}</strong><div>{new Date(o.placed_at).toLocaleDateString('en-IN')}</div><small>Order {o.id}</small>
          <details><summary>Order details</summary>
            {o.shipping.paidPaise!=null && <p>{o.shipping.method} · Paid {money(o.shipping.paidPaise/100)} · Due on delivery {money(o.shipping.duePaise/100)}</p>}
            <ul>{o.items.map((item,i)=><li key={i}>{item.name} × {item.quantity}</li>)}</ul>
            <p>{o.shipping.name}<br/>{[o.shipping.address,o.shipping.city,o.shipping.state,o.shipping.pin].filter(Boolean).join(', ')}<br/>{o.shipping.phone}</p>
          </details>
        </article>):<p>No orders yet.</p>}
        <button className="textbtn" onClick={logout}>Log out</button>
      </>}
    </section>
  </main>
}
