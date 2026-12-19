import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {initialize,sqlite} from './database.mjs';
import {api} from './http.mjs';
import {paidStore,placePaidOrder} from './test-support/paid-order.mjs';

test('only a signed-in buyer with a matching delivered item gets a verified review',async t=>{
  const db=await sqlite(':memory:');t.after(()=>db.close());
  await initialize(db);
  let code;
  const shop=paidStore(db,async(_email,otp)=>{code=otp});
  const [bike,other]=await shop.products();
  const buyer=await shop.session(),visitor=await shop.session();
  await shop.change(buyer.id,bike.id,1);
  const order=await placePaidOrder(shop,buyer.id);
  const email='buyer@example.com';
  await shop.customers.issue(buyer.id,null,email,'local');
  const {token}=await shop.customers.verify(buyer.id,null,{email,code},'local');
  const cookie='quesec_cart='+buyer.token+'; quesec_customer='+token;
  const submit=(body,credentials=cookie)=>api(shop,{headers:{cookie:credentials,'content-type':'application/json'}},
    {setHeader(){}},'POST','/reviews',body);
  const review=(title,product=bike.id)=>({product,name:'Buyer',title,description:'Test text',rating:4.5,
    requestKey:randomUUID(),verifiedPurchase:true,customerConfirmed:true,purchase:order.id});
  const list=()=>shop.reviews(bike.id);
  const verified=async()=> (await list()).filter(r=>r.verifiedPurchase);

  await submit({...review('Before delivery'),verifiedSeller:true});
  await db.sql("INSERT INTO fulfillment(purchase,status) VALUES(?,'Delivered')",[order.id]);
  await submit(review('Wrong product',other.id));
  assert.ok((await shop.reviews(other.id)).every(r=>!r.verifiedPurchase));
  await submit(review('Wrong session'),'quesec_cart='+visitor.token+'; quesec_customer='+token);
  const guest=review('Guest');
  await submit(guest,'quesec_cart='+buyer.token);
  await submit(guest); // A retry cannot attach the buyer's order to an existing review.
  await shop.manageReview({...review('Store entry'),action:'add',customerConfirmed:false});
  assert.deepEqual(await verified(),[]);
  assert.ok((await list()).every(r=>!r.customerConfirmed&&!r.verifiedSeller));

  const original=review('Delivered item');
  await submit({...original,verifiedSeller:true});
  await submit(original);
  await submit(review('Same purchase again'));
  assert.deepEqual(await verified(),[{name:'Buyer',title:original.title,description:'Test text',
    half_stars:9,sample:false,adminAdded:false,customerConfirmed:false,verifiedSeller:false,verifiedPurchase:true}]);

  await db.sql("UPDATE fulfillment SET status='Cancelled' WHERE purchase=?",[order.id]);
  assert.deepEqual(await verified(),[]);
  await db.sql("UPDATE fulfillment SET status='Delivered' WHERE purchase=?",[order.id]);
  const [previous]=await db.sql('SELECT * FROM product_reviews WHERE id=?',[original.requestKey]);
  await assert.rejects(shop.manageReview({...original,action:'edit',id:previous.id,previous,customerConfirmed:false,verifiedSeller:true}),/Only store-added/);
  await assert.rejects(shop.manageReview({...original,action:'edit',id:previous.id,previous}),/Only store-added/);
  await shop.manageReview({...original,action:'edit',id:previous.id,previous,title:'Store edit',customerConfirmed:false});
  assert.deepEqual(await verified(),[]);
});
