import test from 'node:test';
import assert from 'node:assert/strict';
import {initialize,sqlite} from './database.mjs';
import {commerce} from './commerce.mjs';

test('scoped cart offers and checkout use only eligible lines',async()=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const shop=commerce(db),items=await shop.products();
    const bike=items.find(p=>p.categoryId==='mountain'),gear=items.find(p=>p.categoryId==='gear');
    await db.sql("INSERT INTO cart_coupons(code,product_id,kind,amount) VALUES(?,?,'flat',?)",['ONEBIKE',bike.id,500]);
    await db.sql("INSERT INTO cart_coupons(code,product_id,kind,amount) VALUES(?,?,'percent',?)",['ONEBIKE7',bike.id,7]);
    const listing=(await shop.storefront()).products;
    assert.deepEqual(listing.find(p=>p.id===bike.id).coupons.map(c=>c.code),['ONEBIKE','ONEBIKE7','TRAIL5']);
    assert.deepEqual(listing.find(p=>p.id===gear.id).coupons.map(c=>c.code),['GEAR10']);
    const {id}=await shop.session();
    const quote=async()=>Object.fromEntries((await shop.offers(id)).coupons.map(c=>[c.code,c.discount]));
    await shop.change(id,bike.id,1);
    await shop.change(id,bike.id,1);
    await shop.change(id,gear.id,1);
    const offers=await quote();
    assert.equal(offers.ONEBIKE,500);
    assert.equal(offers.ONEBIKE7,Math.round(bike.price*2*0.07));
    assert.equal(offers.TRAIL5,Math.round(bike.price*2*0.05));
    assert.equal(offers.GEAR10,Math.round(gear.price*0.1));
    assert.equal(offers.CITY350,0);
    assert.ok(!Object.hasOwn(offers,'RIDE100'));
    await shop.change(id,bike.id,-1);
    await shop.change(id,bike.id,-1);
    assert.equal((await quote()).ONEBIKE,0);
    const delivery={name:'Tester',address:'Test address',pin:'560001',requestKey:'scoped-offer-test-order'};
    await assert.rejects(shop.checkout(id,{...delivery,coupon:'ONEBIKE'}),/coupon/i);
    const total=gear.price-offers.GEAR10;
    assert.equal((await shop.checkout(id,{...delivery,coupon:'GEAR10',expectedTotal:total})).total,total);
  }finally{await db.close()}
});
