import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {RequestError} from './commerce.mjs';

const sha=value=>createHash('sha512').update(value).digest('hex');
const isPayu=method=>method==='upi'||method==='payu';
function payuConfig(){
  const key=process.env.PAYu_Key,salt=process.env.PAYu_Salt;
  const mode=process.env.PAYU_MODE||'test';
  if(!key||!salt||!['test','live'].includes(mode))throw new RequestError(503,'PayU configuration is incomplete.');
  const origin=process.env.CHECKOUT_PUBLIC_ORIGIN||(mode==='test'?'http://127.0.0.1:3001':'');
  if(!origin || (mode==='live' && !origin.startsWith('https://')))throw new RequestError(503,'Configure the secure checkout return URL.');
  return {key,salt,origin:new URL(origin).origin,live:mode==='live'};
}
async function razor(path,body){
  const key=process.env.RAZORPAY_API_key,secret=process.env.RAZORPAY_Secret;
  if(!key||!secret)throw new RequestError(503,'Razorpay configuration is incomplete.');
  const response=await fetch('https://api.razorpay.com/v1/'+path,{method:body?'POST':'GET',
    headers:{Authorization:'Basic '+Buffer.from(key+':'+secret).toString('base64'),'Content-Type':'application/json'},
    body:body&&JSON.stringify(body),signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw new RequestError(502,'Razorpay could not process the request. Check your gateway configuration or retry.');
  return response.json();
}
export const gateways={
  async open(intent){
    const {id,method,amount,shipping}=intent;
    if(isPayu(method) || method==='semi'){
      const {key,salt,origin,live}=payuConfig();
      const url=origin+'/api/payments/payu-return/'+id;
      const fields={key,txnid:id,amount:(amount/100).toFixed(2),productinfo:'Quesec Rides order',firstname:shipping.name.split(/\s+/)[0],
        email:shipping.email,phone:shipping.phone,surl:url,furl:url,curl:url};
      fields.hash=sha([key,id,fields.amount,fields.productinfo,fields.firstname,fields.email,...Array(10).fill(''),salt].join('|'));
      if(method==='upi')fields.enforce_paymethod='upi';
      return {provider:'payu',url:live?'https://secure.payu.in/_payment':'https://test.payu.in/_payment',fields};
    }
    const order=await razor('orders',{amount,currency:'INR',receipt:id});
    if(!order.id||order.amount!==amount||order.currency!=='INR')throw new RequestError(502,'Razorpay order amount mismatch.');
    return {provider:'razorpay',order_id:order.id,key:process.env.RAZORPAY_API_key,amount,currency:'INR',name:'Quesec Rides',
      prefill:{name:shipping.name,email:shipping.email,contact:shipping.phone}};
  },
  async check(intent,proof){
    if(proof){
      const order=intent.gateway.order_id;
      const signature=String(proof.razorpay_signature||'');
      if(!order || proof.razorpay_order_id!==order || !/^pay_[a-zA-Z0-9]+$/.test(proof.razorpay_payment_id||'') || !/^[a-f0-9]{64}$/.test(signature))throw new RequestError(400,'Invalid payment response.');
      const expected=createHmac('sha256',process.env.RAZORPAY_Secret).update(order+'|'+proof.razorpay_payment_id).digest();
      if(!timingSafeEqual(expected,Buffer.from(signature,'hex')))throw new RequestError(400,'Payment signature did not match.');
    }
    if(intent.gateway?.provider==='payu' || isPayu(intent.method)){
      const {key,salt,live}=payuConfig();
      const command='verify_payment',var1=intent.id;
      const response=await fetch((live?'https://info.payu.in':'https://test.payu.in')+(live?'/merchant/postservice.php?form=2':'/merchant/postservice?form=2'),
        {method:'POST',body:new URLSearchParams({key,command,var1,hash:sha([key,command,var1,salt].join('|'))}),signal:AbortSignal.timeout(12000)});
      if(!response.ok)throw new RequestError(502,'PayU verification temporarily unavailable.');
      const detail=(await response.json()).transaction_details?.[var1];
      if(!detail||detail.txnid!==var1)return {status:'pending'};
      if(detail.status==='failure')return {status:'failed'};
      if(detail.status!=='success'||detail.unmappedstatus!=='captured')return {status:'pending'};
      if(!detail.mihpayid||Math.round(Number(detail.transaction_amount??detail.amt)*100)!==intent.amount)throw new RequestError(409,'PayU amount mismatch. Contact order support.');
      return {status:'paid',reference:String(detail.mihpayid)};
    }
    const id=intent.gateway.order_id;
    const payments=await razor('orders/'+encodeURIComponent(id)+'/payments');
    const paid=payments.items?.find(p=>(!proof||p.id===proof.razorpay_payment_id)&&p.order_id===id&&p.status==='captured'&&p.currency==='INR'&&p.amount===intent.amount);
    if(paid)return {status:'paid',reference:paid.id};
    const attempts=payments.items;
    if(attempts?.length && attempts.every(p=>p.order_id===id && p.status==='failed'))return {status:'failed'};
    return {status:'pending'};
  }
};
