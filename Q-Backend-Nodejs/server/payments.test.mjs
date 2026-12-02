import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createHmac} from 'node:crypto';
import {gateways} from './gateways.mjs';
import {commerce} from './commerce.mjs';
import {initialize,sqlite} from './database.mjs';

test('UPI-only PayU and unrestricted PayU sign the exact hosted checkout fields',async()=>{
  process.env.PAYu_Key='testkey';process.env.PAYu_Salt='testsalt';process.env.PAYU_MODE='test';
  const intent={id:'0123456789abcdef01234567',amount:12345,shipping:{name:'Test Buyer',email:'buyer@example.com',phone:'9876543210'}};
  for(const method of ['payu','upi','semi']){
    const {url,fields}=await gateways.open({...intent,method});
    assert.equal(url,'https://test.payu.in/_payment');
    assert.equal(fields.amount,'123.45');assert.equal(fields.enforce_paymethod,method==='upi'?'upi':undefined);
    assert.equal(fields.hash,createHash('sha512').update('testkey|'+intent.id+'|123.45|Quesec Rides order|Test|buyer@example.com|||||||||||testsalt').digest('hex'));
  }
});

test('captured Razorpay amount, currency, order and signature are verified',async t=>{
  process.env.RAZORPAY_API_key='test';process.env.RAZORPAY_Secret='secret';
  const payment={id:'pay_test',order_id:'order_test',currency:'INR',amount:2010,status:'authorized'};
  t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({items:[payment]})}));
  const attempt={method:'semi',amount:2010,gateway:{order_id:'order_test'}};
  const proof={razorpay_payment_id:'pay_test',razorpay_order_id:'order_test',razorpay_signature:createHmac('sha256','secret').update('order_test|pay_test').digest('hex')};
  assert.equal((await gateways.check(attempt,proof)).status,'pending');
  payment.status='captured';
  assert.equal((await gateways.check(attempt,proof)).status,'paid');
  await assert.rejects(gateways.check(attempt,{...proof,razorpay_signature:'0'.repeat(64)}),/signature/);
  assert.equal((await gateways.check({...attempt,amount:100})).status,'pending');
  payment.status='failed';
  assert.equal((await gateways.check(attempt)).status,'failed');
});

test('PayU settles only a captured matching verified transaction',async t=>{
  process.env.PAYu_Key='testkey';process.env.PAYu_Salt='testsalt';
  const detail={txnid:'abc',status:'success',unmappedstatus:'captured',mihpayid:'12345',amt:'100.00'};
  t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({transaction_details:{abc:detail}})}));
  const attempt={id:'abc',method:'upi',amount:10000};
  assert.equal((await gateways.check(attempt)).status,'paid');
  assert.equal((await gateways.check({...attempt,method:'semi',gateway:{provider:'payu'}})).status,'paid');
  await assert.rejects(gateways.check({...attempt,amount:9000}),/mismatch/);
  detail.status='failure';assert.equal((await gateways.check(attempt)).status,'failed');
});

test('online purchases use a saved quote, post-coupon advance and idempotent settlement',async()=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    let status='pending';
    const gateway={open:async ({amount})=>({order_id:'test',amount}),check:async()=>({status,reference:'test-receipt'})};
    const shop=commerce(db,undefined,gateway),{id:cart}=await shop.session();
    const product=(await shop.products()).find(p=>p.stock);
    const delivery=await shop.saveAddress(cart,{name:'Buyer',phone:'9876543210',email:'test@example.com',pin:'395004',city:'Surat',state:'Gujarat',address:'Test Road'});
    const context={id:'view-test',url:'https://quesecrides.com/bikes/test',user:{fbp:'fb.1.123456.1234',client_user_agent:'test'}};
    await shop.trackView(product.id,context);
    await shop.change(cart,product.id,1,'',{...context,id:'add-test'});
    await db.sql("INSERT INTO cart_coupons(code,product_id,kind,amount) VALUES('TEST25',?,'flat',25)",[product.id]);
    const payload={requestKey:'gateway-checkout-test',delivery,method:'semi',useSavedAddress:true,coupon:'TEST25',expectedTotal:product.price-25};
    await shop.trackCheckout(cart,'TEST25',{...context,id:'checkout-test'});
    const queued=async()=> (await db.sql('SELECT payload FROM meta_event_queue')).map(r=>JSON.parse(r.payload));
    const opened=await shop.payments.start(cart,payload,undefined,context);
    assert.equal(opened.gateway.amount,(product.price-25)*20);
    assert.equal((await shop.payments.start(cart,payload)).id,opened.id);
    await assert.rejects(shop.payments.check(opened.id,'other-cart'),/not found/);
    assert.equal((await shop.payments.check(opened.id,cart)).status,'pending');
    assert.deepEqual((await queued()).map(e=>e.event_name).sort(),['AddToCart','InitiateCheckout','ViewContent']);
    assert.equal((await db.sql('SELECT id FROM customers')).length,0);
    status='paid';
    const [one,two]=await Promise.all([shop.payments.check(opened.id,cart),shop.payments.check(opened.id,cart)]);
    assert.equal(one.receipt,two.receipt);
    const events=await queued();
    const [purchase]=events.filter(e=>e.event_name==='Purchase');
    assert.equal(events.length,4);
    assert.equal(purchase.event_id,one.receipt);
    assert.equal(purchase.custom_data.currency,'INR');
    assert.equal(purchase.custom_data.value,product.price-25);
    assert.deepEqual(purchase.custom_data.contents,[{id:String(product.id),quantity:1,item_price:product.price}]);
    const [row]=await db.sql('SELECT total,shipping FROM purchases');
    assert.equal(row.total,product.price-25);assert.equal(JSON.parse(row.shipping).duePaise,row.total*80);
    assert.equal((await db.sql('SELECT purchase FROM order_email_queue')).length,1);
    assert.equal((await shop.products()).find(p=>p.id===product.id).stock,product.stock-1);
    assert.equal((await shop.receipt(cart,one.receipt)).paidPaise,row.total*20);
    assert.equal((await shop.payments.start(cart,payload)).receipt,one.receipt);
  }finally{await db.close()}
});
