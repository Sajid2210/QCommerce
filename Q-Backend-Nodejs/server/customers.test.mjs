import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {initialize,sqlite} from './database.mjs';
import {commerce} from './commerce.mjs';
import {paidStore,placePaidOrder} from './test-support/paid-order.mjs';
import {customerAccounts} from './customers.mjs';

test('guest orders link across devices; history and email changes require verified ownership',async()=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const codes=new Map();
    const mail=async(email,code)=>{codes.set(email,code)};
    const shop=paidStore(db,mail),ip='test';
    let time=Date.now();
    const auth=customerAccounts(db,mail,()=>time);
    const email='buyer@example.com',next='new@example.com';
    const address={email,phone:'9876543210',name:'Buyer',address:'Test street',city:'Surat',state:'Gujarat',pin:'395004'};
    const product=(await shop.products()).find(p=>p.stock>=2);
    const first=(await shop.session()).id,second=(await shop.session()).id;
    assert.equal((await auth.lookup(email,ip,first)).exists,false);
    await auth.issue(first,null,'unknown@example.com',ip);
    assert.equal(codes.size,0);
    const place=async(cart,name)=>{
      const delivery=await shop.saveAddress(cart,{...address,name,email:email.toUpperCase()});
      await shop.change(cart,product.id,1);
      const data={requestKey:randomUUID(),delivery};
      const order=await placePaidOrder(shop,cart,data);
      assert.deepEqual(await placePaidOrder(shop,cart,data),order);
      return order;
    };
    const a=await place(first,'First recipient'),b=await place(second,'Second recipient');
    const receipt=await shop.receipt(first,a.id);
    assert.deepEqual(receipt,a);
    const {items}=receipt;
    assert.equal(items[0].id,product.id);
    assert.equal(items[0].quantity,1);
    await assert.rejects(shop.receipt(first,b.id),/unavailable/);
    assert.equal((await db.sql('SELECT id FROM customers')).length,1);
    assert.equal((await auth.lookup(email,ip,second)).exists,true);
    await assert.rejects(auth.orders(first,null),/Log in/);
    await auth.issue(second,null,email,ip);
    await assert.rejects(auth.issue(second,null,email,ip),/wait/);
    const login={email,code:codes.get(email)};
    await assert.rejects(auth.verify(first,null,login,ip),/Invalid/);
    const {token}=await auth.verify(second,null,login,ip);
    await assert.rejects(auth.verify(second,null,login,ip),/Invalid/);
    assert.equal((await auth.orders(second,token)).length,2);
    await assert.rejects(auth.orders(first,token),/Log in/);
    await assert.rejects(shop.saveAddress(second,{...address,email:next},token),/account email/);
    await auth.issue(second,token,next,ip,true);
    await assert.rejects(auth.verify(second,token,{email:next,code:codes.get(email),newCode:'000000'},ip,true),/Invalid/);
    const changed=await auth.verify(second,token,{email:next,code:codes.get(email),newCode:codes.get(next)},ip,true);
    assert.equal((await auth.orders(second,changed.token)).length,2);
    assert.equal(await auth.current(second,token),null);
    assert.equal((await auth.lookup(email,ip,first)).exists,false);
    const shipping=(await db.sql('SELECT shipping FROM purchases WHERE id=?',[b.id]))[0].shipping;
    assert.equal(JSON.parse(shipping).name,'Second recipient');
    assert.equal(JSON.parse(shipping).email,email);
    await auth.logout(second,changed.token);
    assert.equal(await auth.current(second,changed.token),null);
    time+=61000;
    await auth.issue(first,null,next,ip);
    for(let i=0;i<5;i++)await assert.rejects(auth.verify(first,null,{email:next,code:'000000'},ip),/Invalid/);
    await assert.rejects(auth.verify(first,null,{email:next,code:codes.get(next)},ip),/Invalid/);
    time+=61000;
    await auth.issue(first,null,next,ip);
    time+=10*60000;
    await assert.rejects(auth.verify(first,null,{email:next,code:codes.get(next)},ip),/Invalid/);
  }finally{await db.close()}
});

test('failed checkout creates no account and migration links only orders with usable email',async()=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const shop=commerce(db),{id}=await shop.session();
    const delivery=await shop.saveAddress(id,{email:'before@example.com',phone:'9876543210',name:'Recipient',address:'Test street',city:'Surat',state:'Gujarat',pin:'395004'});
    await assert.rejects(shop.checkout(id,{requestKey:randomUUID(),useSavedAddress:true,delivery}),/empty/);
    assert.equal((await db.sql('SELECT id FROM customers')).length,0);
    for(const email of ['Archive@Example.com','archive@example.com',null]){
      await db.sql('INSERT INTO purchases(id,cart,request_key,placed_at,total,shipping,items) VALUES(?,?,?,?,?,?,?)',[randomUUID(),id,randomUUID(),new Date().toISOString(),100,JSON.stringify({email}),'[]']);
    }
    await db.sql("DELETE FROM store_migrations WHERE name='purchase-customers-v1'");
    await initialize(db);await initialize(db);
    assert.equal((await db.sql('SELECT id FROM customers')).length,1);
    assert.equal((await db.sql('SELECT purchase FROM customer_orders')).length,2);
    assert.equal((await db.sql('SELECT id FROM purchases')).length,3);
  }finally{await db.close()}
});
