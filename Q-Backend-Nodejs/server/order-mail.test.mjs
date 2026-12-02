import test from 'node:test';
import assert from 'node:assert/strict';
import {initialize,sqlite} from './database.mjs';
import {commerce} from './commerce.mjs';
import {dispatchOrderEmails} from './order-mail.mjs';

test('checkout captures a single lead before saving an address and removes it on conversion',async()=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const shop=commerce(db),{id:cart}=await shop.session();
    const contact={name:'Test Buyer',phone:'+91 9876543210'};
    await shop.captureLead(cart,contact);
    assert.equal((await db.sql('SELECT id FROM checkout_leads')).length,0);
    const [product]=await shop.products();
    await shop.change(cart,product.id,1);
    await Promise.all([shop.captureLead(cart,contact),shop.captureLead(cart,contact)]);
    const [lead]=await db.sql('SELECT * FROM checkout_leads');
    assert.equal(lead.phone,'9876543210');
    assert.ok(JSON.parse(lead.items)[0].name.startsWith(product.name));
    const sent=[];
    await dispatchOrderEmails(db,async m=>sent.push(m));
    assert.equal(sent.length,1);
    assert.equal(sent[0].to,'puthawalasajid5@gmail.com');
    assert.ok(sent[0].text.includes(contact.name));
    await shop.checkout(cart,{name:contact.name,address:'Test street',pin:'395004',requestKey:'checkout-lead-test'});
    await shop.captureLead(cart,contact);
    assert.equal((await db.sql('SELECT id FROM checkout_leads')).length,0);
  }finally{await db.close();}
});

test('committed orders issue one confirmation, with retry and the saved checkout details',async()=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const shop=commerce(db),{id:cart}=await shop.session();
    const delivery=await shop.saveAddress(cart,{email:'buyer@example.com',name:'Buyer',phone:'9876543210',address:'Test street',city:'Surat',state:'Gujarat',pin:'395004'});
    const request={useSavedAddress:true,delivery,requestKey:'confirmation-mail-check'};
    await assert.rejects(shop.checkout(cart,request),/empty/);
    assert.equal((await db.sql('SELECT purchase FROM order_email_queue')).length,0);
    const item=(await shop.products()).find(p=>p.stock>=2);
    await shop.change(cart,item.id,1);
    await shop.change(cart,item.id,1);
    const order=await shop.checkout(cart,request);
    await shop.checkout(cart,request);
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
    assert.match(attempts[1].message.text,/Payment method: COD/);
    clock+=60001;
    await Promise.all([dispatchOrderEmails(db,send,()=>clock),dispatchOrderEmails(db,send,()=>clock)]);
    await shop.checkout(cart,request);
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

