import test from 'node:test';
import assert from 'node:assert/strict';
import {initialize,sqlite} from './database.mjs';
import {commerce} from './commerce.mjs';
import {dispatchOrderEmails} from './order-mail.mjs';
import {capturedPayU,paidStore,placePaidOrder} from './test-support/paid-order.mjs';

const tenMinutes=600_000;
const contact={name:'Test Buyer',phone:'+91 9876543210'};

test('an unconverted lead sends once after ten minutes from creation with the latest details',async t=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const shop=commerce(db),{id:cart}=await shop.session();
    let clock=Date.now();
    t.mock.method(Date,'now',()=>clock);
    await shop.captureLead(cart,contact);
    assert.equal((await db.sql('SELECT id FROM checkout_leads')).length,0);
    const [product]=await shop.products();
    await shop.change(cart,product.id,1);
    await Promise.all([shop.captureLead(cart,contact),shop.captureLead(cart,contact)]);
    const [lead]=await db.sql('SELECT * FROM checkout_leads');
    assert.equal(lead.phone,'9876543210');
    assert.ok(JSON.parse(lead.items)[0].name.startsWith(product.name));
    const sent=[];
    const dispatch=()=>dispatchOrderEmails(db,async m=>sent.push(m));
    await dispatch();
    clock+=300_000;
    await shop.captureLead(cart,{...contact,name:'Updated Buyer'});
    assert.deepEqual((await db.sql('SELECT next_attempt FROM lead_mail')).map(r=>r.next_attempt),[lead.created+tenMinutes]);
    clock=lead.created+tenMinutes-1;
    await dispatch();
    assert.equal(sent.length,0);
    clock++;
    await Promise.all([dispatch(),dispatch()]);
    assert.equal(sent.length,1);
    assert.equal(sent[0].to,'puthawalasajid5@gmail.com');
    assert.ok(sent[0].text.includes('Updated Buyer'));
    assert.ok(sent[0].text.includes(product.name));
    await shop.captureLead(cart,contact);
    clock+=tenMinutes;
    await dispatch();
    assert.equal(sent.length,1);
  }finally{await db.close();}
});

test('successful semi-COD before the deadline cancels only the lead alert',async t=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const shop=paidStore(db),{id:cart}=await shop.session();
    let clock=Date.now();
    t.mock.method(Date,'now',()=>clock);
    const [product]=await shop.products();
    await shop.change(cart,product.id,1);
    await shop.captureLead(cart,contact);
    clock+=tenMinutes-1;
    const order=await placePaidOrder(shop,cart,{method:'semi'});
    await shop.captureLead(cart,contact);
    assert.equal((await db.sql('SELECT id FROM checkout_leads')).length,0);
    assert.equal((await db.sql('SELECT id FROM lead_mail')).length,0);
    const keys=[];
    const dispatch=()=>dispatchOrderEmails(db,async (m,key)=>keys.push(key));
    await dispatch();
    assert.deepEqual(keys,['order-confirmation/'+order.id,'owner-notification/'+order.id]);
    clock+=tenMinutes;
    await dispatch();
    assert.equal(keys.length,2);
  }finally{await db.close();}
});

test('a failed payment keeps its lead, but conversion cancels an outstanding mail retry',async t=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const shop=commerce(db,undefined,{...capturedPayU,check:async()=>({status:'failed'})});
    let clock=Date.now();
    t.mock.method(Date,'now',()=>clock);
    const {id:cart}=await shop.session();
    await shop.change(cart,(await shop.products())[0].id,1);
    await shop.captureLead(cart,contact);
    const [lead]=await db.sql('SELECT id,created FROM checkout_leads');
    const delivery=await shop.saveAddress(cart,{...contact,email:'test@example.com',address:'Test street',city:'Surat',state:'Gujarat',pin:'395004'});
    const attempt=await shop.payments.start(cart,{method:'semi',requestKey:'failed-lead-payment',useSavedAddress:true,delivery});
    assert.equal((await shop.payments.check(attempt.id,cart)).status,'failed');
    clock+=tenMinutes;
    const alerts=[];
    const dispatch=()=>dispatchOrderEmails(db,async (m,key)=>{
      if(key.startsWith('checkout-lead/')){
        alerts.push(key);
        throw Error('Temporary failure (test)');
      }
    });
    await dispatch();
    assert.deepEqual(alerts,['checkout-lead/'+lead.id]);
    assert.equal((await db.sql('SELECT attempts FROM lead_mail'))[0].attempts,1);
    await placePaidOrder(paidStore(db),cart,{delivery});
    clock+=60_001;
    await dispatch();
    assert.equal(alerts.length,1);
    assert.equal((await db.sql('SELECT id FROM lead_mail')).length,0);
  }finally{await db.close();}
});

test('upgrading an existing queue defers early mail and removes alerts for converted leads',async()=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const shop=commerce(db),{id:cart}=await shop.session();
    await shop.change(cart,(await shop.products())[0].id,1);
    await shop.captureLead(cart,contact);
    const [lead]=await db.sql('SELECT id,created FROM checkout_leads');
    await db.sql("DELETE FROM store_migrations WHERE name='delayed-lead-mail'");
    await db.sql('UPDATE lead_mail SET next_attempt=?',[lead.created]);
    await db.sql("INSERT INTO lead_mail(id,body,next_attempt) VALUES('converted','old lead',0)");
    await initialize(db);
    const jobs=await db.sql('SELECT id,next_attempt FROM lead_mail');
    assert.deepEqual(jobs.map(j=>[j.id,j.next_attempt]),[[lead.id,lead.created+tenMinutes]]);
  }finally{await db.close();}
});

test('committed orders issue one confirmation, with retry and the saved checkout details',async()=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const shop=paidStore(db),{id:cart}=await shop.session();
    const delivery=await shop.saveAddress(cart,{email:'buyer@example.com',name:'Buyer',phone:'9876543210',address:'Test street',city:'Surat',state:'Gujarat',pin:'395004'});
    const request={useSavedAddress:true,delivery,requestKey:'confirmation-mail-check'};
    await assert.rejects(shop.checkout(cart,request),/empty/);
    assert.equal((await db.sql('SELECT purchase FROM order_email_queue')).length,0);
    const item=(await shop.products()).find(p=>p.stock>=2);
    await shop.change(cart,item.id,1);
    await shop.change(cart,item.id,1);
    const order=await placePaidOrder(shop,cart,request);
    await placePaidOrder(shop,cart,request);
    const attempts=[];
    let clock=Date.now()+100;
    const send=async(message,key)=>{
      attempts.push({message,key});
      if(attempts.length===1)throw Error('Temporary failure (test)');
    };
    await dispatchOrderEmails(db,send,()=>clock);
    await dispatchOrderEmails(db,send,()=>clock);
    assert.equal(attempts.length,2);
    assert.equal(attempts[1].key,'owner-notification/'+order.id);
    assert.equal(attempts[1].message.to,'puthawalasajid5@gmail.com');
    assert.ok(attempts[1].message.text.includes(item.name));
    assert.ok(attempts[1].message.text.includes(delivery.phone));
    assert.match(attempts[1].message.text,/Payment method: PayU/);
    clock+=60001;
    await Promise.all([dispatchOrderEmails(db,send,()=>clock),dispatchOrderEmails(db,send,()=>clock)]);
    await placePaidOrder(shop,cart,request);
    await dispatchOrderEmails(db,send,()=>clock);
    assert.equal(attempts.length,3);
    assert.deepEqual(attempts[0],attempts[2]);
    const {message,key}=attempts[2];
    assert.equal(key,'order-confirmation/'+order.id);
    assert.equal(message.to,delivery.email);
    assert.ok(message.text.includes(item.name)&&message.text.includes(order.id));
    assert.ok(message.text.includes(order.total.toLocaleString('en-IN')));
    assert.equal((await db.sql('SELECT purchase FROM order_email_queue')).length,0);
  }finally{await db.close()}
});

