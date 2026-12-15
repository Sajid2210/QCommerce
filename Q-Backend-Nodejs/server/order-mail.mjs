import {sendStoreEmail} from './mail.mjs';

export const leadEmailDelayMs=10*60_000;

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

function ownerNotification(order){
  const shipping=JSON.parse(order.shipping);
  const address=[shipping.address,shipping.city,shipping.state,shipping.pin].filter(Boolean).join(', ');
  const items=JSON.parse(order.items).map(item=>item.quantity+' × '+item.name+' — '+money.format(item.unitPrice*item.quantity));
  return {
    to:'puthawalasajid5@gmail.com',
    subject:'Congratulations! You got a new order — '+order.id,
    text:['Congratulations! You got a new Quesec Rides order.',
      'Order number: '+order.id,'Customer: '+shipping.name,shipping.phone,shipping.email,
      'Delivery address: '+address,...items,
      shipping.discount && 'Coupon '+shipping.coupon+': -'+money.format(shipping.discount),
      'Order total: '+money.format(order.total),'Payment method: '+shipping.method,
      'Paid online: '+money.format((shipping.paidPaise??0)/100),
      'Due on delivery: '+money.format(shipping.duePaise!=null?shipping.duePaise/100:order.total)
    ].filter(Boolean).join('\n')
  };
}

async function dispatchQueue(db,send,now,queue,format,keyPrefix,label){
  const due=await db.sql(`SELECT purchase FROM ${queue} WHERE next_attempt<=? AND attempts<8 ORDER BY next_attempt LIMIT 10`,[now()]);
  for(const {purchase} of due){
    const [claim]=await db.sql(`UPDATE ${queue} SET attempts=attempts+1,next_attempt=? WHERE purchase=? AND next_attempt<=? AND attempts<8 RETURNING attempts`,[now()+60000,purchase,now()]);
    if(!claim)continue;
    const [order]=await db.sql('SELECT id,shipping,items,total FROM purchases WHERE id=?',[purchase]);
    try{
      await send(format(order),keyPrefix+'/'+purchase);
    }catch(error){
      await db.sql(`UPDATE ${queue} SET next_attempt=? WHERE purchase=? AND attempts=?`,[now()+60000*2**(claim.attempts-1),purchase,claim.attempts]);
      console.error(label+' attempt failed',purchase,claim.attempts,error.message);
      continue;
    }
    await db.sql(`DELETE FROM ${queue} WHERE purchase=?`,[purchase]);
  }
}

export async function dispatchOrderEmails(db,send=sendStoreEmail,now=Date.now){
  await dispatchQueue(db,send,now,'order_email_queue',confirmation,'order-confirmation','Order confirmation');
  await dispatchQueue(db,send,now,'owner_email_queue',ownerNotification,'owner-notification','Owner notification');
  const leads=await db.sql(`SELECT m.id FROM lead_mail m JOIN checkout_leads l ON l.id=m.id
    WHERE m.next_attempt<=? AND m.attempts<8 AND l.name<>'' ORDER BY m.next_attempt LIMIT 10`,[now()]);
  for(const {id} of leads){
    const [job]=await db.sql('UPDATE lead_mail SET attempts=attempts+1,next_attempt=? WHERE id=? AND next_attempt<=? AND attempts<8 RETURNING attempts,body',[now()+60000,id,now()]);
    if(!job)continue;
    try{
      await send({to:'puthawalasajid5@gmail.com',subject:'You got a new lead',text:job.body},'checkout-lead/'+id);
    }catch(error){
      await db.sql('UPDATE lead_mail SET next_attempt=? WHERE id=? AND attempts=?',[now()+60000*2**(job.attempts-1),id,job.attempts]);
      console.error('Lead notification attempt failed',id,job.attempts,error.message);
      continue;
    }
    await db.sql('DELETE FROM lead_mail WHERE id=?',[id]);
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
