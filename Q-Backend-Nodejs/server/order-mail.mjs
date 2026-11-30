import {sendStoreEmail} from './mail.mjs';

const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2,minimumFractionDigits:0});

function confirmation(order){
  const shipping=JSON.parse(order.shipping),items=JSON.parse(order.items);
  const lines=items.map(item=>item.quantity+' × '+item.name+' — '+money.format(item.unitPrice*item.quantity));
  if(shipping.discount)lines.push('Coupon '+shipping.coupon+': −'+money.format(shipping.discount));
  return {
    to:shipping.email,
    subject:'Your Quesec Rides order is confirmed',
    text:['Hi '+shipping.name+',','','Congratulations! Your Quesec Rides order is confirmed.',
      'Order number: '+order.id,'',...lines,'',...(shipping.paidPaise!=null?['Paid online: '+money.format(shipping.paidPaise/100)]:[]),'Amount payable on delivery: '+money.format(shipping.duePaise!=null?shipping.duePaise/100:order.total),
      '','Thank you for choosing Quesec Rides.'].join('\n')
  };
}

export async function dispatchOrderEmails(db,send=sendStoreEmail,now=Date.now){
  const due=await db.sql('SELECT purchase FROM order_email_queue WHERE next_attempt<=? AND attempts<8 ORDER BY next_attempt LIMIT 10',[now()]);
  for(const {purchase} of due){
    const [claim]=await db.sql('UPDATE order_email_queue SET attempts=attempts+1,next_attempt=? WHERE purchase=? AND next_attempt<=? AND attempts<8 RETURNING attempts',[now()+60000,purchase,now()]);
    if(!claim)continue;
    const [order]=await db.sql('SELECT id,shipping,items,total FROM purchases WHERE id=?',[purchase]);
    try{
      await send(confirmation(order),'order-confirmation/'+purchase);
    }catch(error){
      await db.sql('UPDATE order_email_queue SET next_attempt=? WHERE purchase=? AND attempts=?',[now()+60000*2**(claim.attempts-1),purchase,claim.attempts]);
      console.error('Order confirmation attempt failed',purchase,claim.attempts,error.message);
      continue;
    }
    await db.sql('DELETE FROM order_email_queue WHERE purchase=?',[purchase]);
  }
}

export function startOrderEmails(db){
  let active;
  function run(){
    if(!active)active=dispatchOrderEmails(db).catch(()=>console.error('Order email queue unavailable')).finally(()=>{active=null});
  }
  const timer=setInterval(run,5000);
  timer.unref();
  run();
  return async()=>{clearInterval(timer);await active};
}
