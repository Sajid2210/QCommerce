import {randomBytes} from 'node:crypto';
import {RequestError} from './commerce.mjs';

const providers={upi:'PayU UPI',payu:'PayU',razorpay:'Razorpay',semi:'Semi cash on delivery'};
const minute=60000;
const fail=(status,message)=>{throw new RequestError(status,message)};
export function paymentService(db,quote,record,gateway){
  async function check(id,cart,proof){
    const [attempt]=await db.sql('SELECT * FROM payment_attempts WHERE id=? AND cart=?',[id,cart]);
    if(!attempt)fail(404,'Payment not found.');
    if(attempt.placed)return {status:'paid',receipt:attempt.placed};
    if(attempt.status==='failed')return {status:'failed'};
    const savedGateway=JSON.parse(attempt.gateway);
    const state=await gateway.check({...attempt,gateway:savedGateway},proof);
    if(state.status!=='paid'){
      // A Razorpay order can have multiple payment attempts, including a later capture.
      if(state.status==='failed' && (savedGateway.provider==='payu'||['upi','payu'].includes(attempt.method)))await db.sql("UPDATE payment_attempts SET status='failed' WHERE id=? AND placed IS NULL",[id]);
      return state;
    }
    return db.transaction(async sql=>{
      await sql('UPDATE carts SET id=id WHERE id=?',[cart]);
      const [current]=await sql('SELECT placed FROM payment_attempts WHERE id=?',[id]);
      if(current.placed)return {status:'paid',receipt:current.placed};
      const snapshot=JSON.parse(attempt.snapshot);
      const [prior]=await sql('SELECT id FROM purchases WHERE cart=? AND request_key=?',[cart,attempt.request_key]);
      const details={method:providers[attempt.method],paidPaise:attempt.amount,duePaise:snapshot.total*100-attempt.amount,reference:state.reference};
      const result=await record(sql,cart,prior?'payment-'+id:attempt.request_key,snapshot,details,!!prior);
      await sql("UPDATE payment_attempts SET placed=?,status='paid' WHERE id=?",[result.id,id]);
      return {status:'paid',receipt:result.id};
    });
  }
  return {check,
    async start(cart,body,token,meta=null){
      const {method,requestKey}=body;
      if(!Object.hasOwn(providers,method)||!/^\w[\w-]{15,63}$/.test(requestKey||'')||!body.useSavedAddress)fail(400,'Invalid payment request.');
      const [completed]=await db.sql('SELECT id FROM purchases WHERE cart=? AND request_key=?',[cart,requestKey]);
      if(completed)return {receipt:completed.id};
      const snapshot=await db.transaction(sql=>quote(sql,cart,body,token));
      const amount=Math.round(snapshot.total*(method==='semi'?20:100));
      if(!amount)fail(400,'Nothing is payable online. Place this order with cash on delivery.');
      const readExisting=async sql=>{
        const [row]=await sql('SELECT * FROM payment_attempts WHERE cart=? AND request_key=? AND method=?',[cart,requestKey,method]);
        if(!row)return null;
        const {attribution: currentClick,...currentQuote}=snapshot;
        const {meta: previousTracking,attribution: previousClick,...previousQuote}=JSON.parse(row.snapshot);
        if(row.status==='failed'||JSON.stringify(previousQuote)!==JSON.stringify(currentQuote))fail(409,'Checkout changed. Start a new payment attempt.');
        return {id:row.id,gateway:JSON.parse(row.gateway),receipt:row.placed};
      };
      const existing=await readExisting(db.sql);
      if(existing)return existing;
      const id=randomBytes(12).toString('hex');
      const form=await gateway.open({id,method,amount,shipping:snapshot.shipping});
      return db.transaction(async sql=>{
        await sql('UPDATE carts SET id=id WHERE id=?',[cart]);
        const prior=await readExisting(sql);
        if(prior)return prior;
        if((await sql('SELECT id FROM purchases WHERE cart=? AND request_key=?',[cart,requestKey])).length)fail(409,'Order already placed.');
        await sql("INSERT INTO payment_attempts(id,cart,request_key,method,amount,snapshot,gateway,status,created,next_check) VALUES(?,?,?,?,?,?,?,'pending',?,?)",[id,cart,requestKey,method,amount,JSON.stringify({...snapshot,...(meta && {meta})}),JSON.stringify(form),Date.now(),Date.now()+minute]);
        return {id,gateway:form};
      });
    },
    async reconcile(){
      const now=Date.now();
      const rows=await db.sql("SELECT id,cart,created FROM payment_attempts WHERE status='pending' AND next_check<=? ORDER BY next_check LIMIT 20",[now]);
      for(const row of rows){
        const next=now+(now-row.created<3600000?2*minute:now-row.created<86400000?3600000:86400000);
        const claim=await db.sql("UPDATE payment_attempts SET next_check=? WHERE id=? AND next_check<=? AND status='pending' RETURNING id",[next,row.id,now]);
        if(claim.length)try{await check(row.id,row.cart)}catch{console.error('Payment verification pending',row.id)}
      }
    }
  };
}
export function startPaymentChecks(payments){
  let active;
  function run(){if(!active)active=payments.reconcile().catch(()=>console.error('Payment reconciliation unavailable')).finally(()=>{active=null})}
  const timer=setInterval(run,30000);timer.unref();run();
  return async()=>{clearInterval(timer);await active};
}
