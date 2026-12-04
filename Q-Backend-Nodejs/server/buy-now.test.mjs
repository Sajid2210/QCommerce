import test from 'node:test';
import assert from 'node:assert/strict';
import {initialize,sqlite} from './database.mjs';
import {commerce} from './commerce.mjs';

test('Buy now preserves quantities across retries and returns the correct destination',async()=>{
  const db=await sqlite(':memory:');
  try {
    await initialize(db);
    const store=commerce(db), {id}=await store.session();
    const product=(await store.products()).find(p=>p.colors?.some(c=>c.key));
    const color=product.colors.find(c=>c.key).key;
    const buy=()=>store.change(id,product.id,1,color,null,true);
    const results=await Promise.all([buy(),buy()]);
    assert.equal(results.filter(r=>r.added).length,1);
    assert.ok(results.every(r=>r.destination==='/cart'));
    await store.change(id,product.id,1,color);
    const delivery={name:'Test',email:'test@example.com',phone:'9876543210',address:'Test street',city:'Surat',state:'Gujarat',pin:'395004'};
    await store.saveAddress(id,delivery);
    assert.deepEqual(await buy(),{added:false,destination:'/checkout'});
    const summary=await store.purchaseSummary(id,true);
    assert.deepEqual(summary.cart,{[product.id+'~'+color]:2});
    assert.equal(summary.address.email,delivery.email);
    const guest=await store.session();
    assert.deepEqual(await store.purchaseSummary(guest.id,true),{cart:{},coupons:[],email:null,address:null});
    await store.importCart(guest.id,{[product.id]:3});
    assert.equal((await store.change(guest.id,product.id,1,product.colors[0].key,null,true)).added,false);
    assert.deepEqual(await store.cart(guest.id),{[product.id]:3});
  } finally {await db.close()}
});
