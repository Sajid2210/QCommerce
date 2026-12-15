import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createHmac} from 'node:crypto';
import {gateways} from './gateways.mjs';
import {commerce} from './commerce.mjs';
import {initialize,sqlite} from './database.mjs';
import {api} from './http.mjs';

test('direct checkout rejects full COD and allows only a server-verified zero balance',async()=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const shop=commerce(db),{id:cart,token}=await shop.session();
    const product=(await shop.products()).find(p=>p.stock && p.price>100);
    await shop.change(cart,product.id,1);
    const delivery=await shop.saveAddress(cart,{name:'Buyer',phone:'9876543210',email:'test@example.com',pin:'395004',city:'Surat',state:'Gujarat',address:'Test Road'});
    await shop.captureLead(cart,delivery);
    const req={headers:{cookie:'quesec_cart='+token,'content-type':'application/json'}};
    const payload={useSavedAddress:true,delivery,requestKey:'direct-checkout-test',expectedCart:await shop.cart(cart)};
    const order=extra=>api(shop,req,{setHeader(){}},'POST','/orders',{...payload,...extra});
    await db.sql("INSERT INTO cart_coupons(code,product_id,kind,amount) VALUES('HALF',?,'percent',50),('FREE',?,'percent',100)",[product.id,product.id]);
    await assert.rejects(order({}),{status:400,message:/Online payment is required/});
    await assert.rejects(order({method:'cod',coupon:'HALF'}),{status:400});
    await assert.rejects(order({expectedTotal:0}),{status:409});
    await assert.rejects(shop.payments.start(cart,{...payload,method:'cod'}),{status:400});
    assert.deepEqual(await shop.cart(cart),payload.expectedCart);
    assert.equal((await shop.products()).find(p=>p.id===product.id).stock,product.stock);
    assert.equal((await db.sql('SELECT id FROM lead_mail')).length,1);
    for(const table of ['purchases','payment_attempts','customers','order_email_queue','owner_email_queue']){
      assert.equal((await db.sql('SELECT * FROM '+table)).length,0);
    }
    const free={coupon:'FREE',expectedTotal:0};
    const receipt=await order(free);
    assert.equal(receipt.total,0);
    assert.deepEqual({...await order(free)},receipt);
    const [saved]=await db.sql('SELECT shipping FROM purchases');
    assert.equal(JSON.parse(saved.shipping).method,'No payment required');
    assert.equal((await db.sql('SELECT id FROM lead_mail')).length,0);
    assert.equal((await shop.products()).find(p=>p.id===product.id).stock,product.stock-1);
  }finally{await db.close()}
});

test('UPI, PayU and semi-COD use signed PayU hosted checkout fields',async()=>{
  process.env.PAYu_Key='testkey';process.env.PAYu_Salt='testsalt';process.env.PAYU_MODE='test';
  const intent={id:'0123456789abcdef01234567',amount:12345,shipping:{name:'Test Buyer',email:'buyer@example.com',phone:'9876543210'}};
  for(const method of ['payu','upi','semi']){
    const {provider,url,fields}=await gateways.open({...intent,method});
    assert.equal(provider,'payu');
    assert.equal(url,'https://test.payu.in/_payment');
    assert.equal(fields.amount,'123.45');assert.equal(fields.enforce_paymethod,method==='upi'?'upi':undefined);
    assert.equal(fields.hash,createHash('sha512').update('testkey|'+intent.id+'|123.45|Quesec Rides order|Test|buyer@example.com|||||||||||testsalt').digest('hex'));
  }
});

test('captured Razorpay amount, currency, order and signature are verified',async t=>{
  process.env.RAZORPAY_API_key='test';process.env.RAZORPAY_Secret='secret';
  const payment={id:'pay_test',order_id:'order_test',currency:'INR',amount:2010,status:'authorized'};
  t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({items:[payment]})}));
  const attempt={method:'razorpay',amount:2010,gateway:{provider:'razorpay',order_id:'order_test'}};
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

test('semi-COD takes a 20% PayU advance after discounts and settles only once',async t=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    Object.assign(process.env,{PAYu_Key:'testkey',PAYu_Salt:'testsalt',PAYU_MODE:'test'});
    let captured=false;
    t.mock.method(globalThis,'fetch',async (url,{body})=>{
      assert.equal(new URL(url).hostname,'test.payu.in');
      const txnid=body.get('var1');
      assert.equal(txnid,opened.id);
      const detail={txnid,status:'success',unmappedstatus:'captured',amt:opened.gateway.fields.amount,mihpayid:'test-receipt'};
      return Response.json({transaction_details:captured?{[txnid]:detail}:{}});
    });
    const shop=commerce(db),{id:cart}=await shop.session();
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
    assert.equal(opened.gateway.provider,'payu');
    assert.equal(opened.gateway.fields.amount,((product.price-25)/5).toFixed(2));
    assert.equal((await shop.payments.start(cart,payload)).id,opened.id);
    await assert.rejects(shop.payments.check(opened.id,'other-cart'),/not found/);
    assert.equal((await shop.payments.check(opened.id,cart)).status,'pending');
    assert.deepEqual((await queued()).map(e=>e.event_name).sort(),['AddToCart','InitiateCheckout','ViewContent']);
    assert.equal((await db.sql('SELECT id FROM customers')).length,0);
    captured=true;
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
