import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {centralHandler} from './central.mjs';
import {initialize,sqlite} from './database.mjs';
import {paidStore,placePaidOrder} from './test-support/paid-order.mjs';

test('two independent database connections share the catalog and fulfillment queue',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'q-central-')),file=join(dir,'store.sqlite');
 const storeDb=await sqlite(file),adminDb=await sqlite(file);
 try{
  await initialize(storeDb);const store=paidStore(storeDb),{id:cart}=await store.session();
  const origin='http://127.0.0.1:3100';let login;
  const handle=await centralHandler(adminDb,origin,value=>login=value);
  const call=async(path,body,token='',source=origin)=>{
   const req=Readable.from(body?[JSON.stringify(body)]:[]);
   Object.assign(req,{method:body?'POST':'GET',url:path,socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:3100',origin:source,'content-type':'application/json',authorization:'Bearer '+token}});
   const r={statusCode:200,setHeader(){},end(data){this.body=String(data)}};
   await handle(req,r);return r;
  };
  assert.match((await call('/')).body,/Q-central/);
  assert.equal((await call('/admin/data')).statusCode,401);
  assert.equal((await call('/admin/login',login,'','http://127.0.0.1:3000')).statusCode,403);
  assert.equal((await call('/admin/login',{...login,password:'wrong'})).statusCode,401);
  const {token}=JSON.parse((await call('/admin/login',login)).body);
  assert.ok(token);
  await centralHandler(adminDb,origin,()=>assert.fail('Admin credentials were regenerated'));
  const get=async()=>JSON.parse((await call('/admin/data',null,token)).body);
  const p=(await get()).products[0];
  const edit={id:p.id,price:11990,stock:4,oldPrice:p.price,oldStock:p.stock};
  assert.equal((await call('/admin/product',edit,token)).statusCode,200);
  assert.equal((await store.products())[0].price,11990);
  const flags={featured:!!p.featured,bestSeller:!!p.bestSeller};
  const quick={id:p.id,oldPrice:11990,oldStock:4,price:11989,stock:5,
    featured:!flags.featured,bestSeller:!flags.bestSeller,previousFlags:flags};
  const otherProducts=(await store.products()).filter(item=>item.id!==p.id);
  assert.equal((await call('/admin/product',quick,token)).statusCode,200);
  const updated=(await store.products()).find(item=>item.id===p.id);
  assert.deepEqual([updated.price,updated.stock,updated.featured,updated.bestSeller],[11989,5,quick.featured,quick.bestSeller]);
  assert.deepEqual((await store.products()).filter(item=>item.id!==p.id),otherProducts);
  const restore={...quick,oldPrice:11989,oldStock:5,price:11990,stock:4,...flags};
  assert.equal((await call('/admin/product',restore,token)).statusCode,409);
  restore.previousFlags={featured:quick.featured,bestSeller:quick.bestSeller};
  assert.equal((await call('/admin/product',{...restore,bestSeller:'yes'},token)).statusCode,400);
  assert.equal((await call('/admin/product',restore,token)).statusCode,200);
  await store.change(cart,p.id,1);
  const receipt=await placePaidOrder(store,cart);
  const data=await get();assert.equal(data.products[0].stock,3);
  assert.equal(data.orders[0].total,11990);assert.equal(data.orders[0].id,receipt.id);assert.equal(data.orders[0].shipping.name,'Test');
  assert.equal((await call('/admin/product',edit,token)).statusCode,409);
  for(const archived of [true,true,false]){
    assert.equal((await call('/admin/archive-order',{id:receipt.id,archived},token)).statusCode,200);
    const snapshot=await get();
    assert.equal(snapshot.orders[0].archived,archived);
    assert.equal(snapshot.products[0].stock,3);
    assert.equal((await store.history(cart))[0].status,'Placed');
    if(archived)assert.equal((await call('/admin/fulfill',{id:receipt.id,status:'Packed'},token)).statusCode,409);
  }
  assert.equal((await call('/admin/fulfill',{id:receipt.id,status:'Delivered'},token)).statusCode,409);
  for(const status of ['Packed','Shipped','Delivered']){
   assert.equal((await call('/admin/fulfill',{id:receipt.id,status},token)).statusCode,200);
   assert.equal((await store.history(cart))[0].status,status);
  }
  const shipping={name:'Test Buyer',email:'buyer@example.com',phone:'9876543210',address:'Test street',city:'Surat',state:'Gujarat',pin:'395004'};
  for(const name of ['Test Buyer','Gift Recipient']){
    const delivery=await store.saveAddress(cart,{...shipping,name});
    await store.change(cart,p.id,1);
    await placePaidOrder(store,cart,{delivery});
  }
  const directory=await get();
  const cancelId=directory.orders.find(o=>o.status==='Placed').id;
  const stockBefore=directory.products.find(item=>item.id===p.id).stock;
  assert.equal((await call('/admin/fulfill',{id:cancelId,status:'Cancelled'},token)).statusCode,409);
  for(let attempt=0;attempt<2;attempt++){
    assert.equal((await call('/admin/fulfill',{id:cancelId,status:'Cancelled',refundHandled:true},token)).statusCode,200);
  }
  assert.equal((await get()).products.find(item=>item.id===p.id).stock,stockBefore+1);
  assert.equal((await call('/admin/fulfill',{id:receipt.id,status:'Cancelled'},token)).statusCode,409);
  const [customer]=await storeDb.sql('SELECT id FROM customers WHERE email=?',[shipping.email]);
  assert.deepEqual(directory.customers,[{id:customer.id,email:shipping.email,firstName:'Test'}]);
  assert.deepEqual(directory.admins,[{id:1,username:login.username}]);
  await call('/admin/logout',{},token);
  assert.equal((await call('/admin/data',null,token)).statusCode,401);
 }finally{await storeDb.close();await adminDb.close();await rm(dir,{recursive:true,force:true})}
});
