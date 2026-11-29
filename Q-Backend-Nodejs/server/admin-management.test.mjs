import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {sqlite} from './database.mjs';
import {centralHandler} from './central.mjs';
import {commerce} from './commerce.mjs';
import {api} from './http.mjs';

test('admin accounts and catalog deletion preserve order history and revoke deleted logins',async()=>{
 const db=await sqlite(':memory:');
 try{
  let owner;const origin='http://127.0.0.1:3100',handle=await centralHandler(db,origin,c=>owner=c);
  async function call(path,body,token='',code=200){
   const req=Object.assign(Readable.from(body?[JSON.stringify(body)]:[]),{url:'/admin/'+path,method:body?'POST':'GET',headers:{host:'127.0.0.1:3100',origin,'content-type':'application/json',authorization:'Bearer '+token},socket:{remoteAddress:'test'}});
   const res={statusCode:200,setHeader(){},end(v){this.body=JSON.parse(v)}};
   await handle(req,res);assert.equal(res.statusCode,code,JSON.stringify(res.body));return res.body;
  }
  const {token}=await call('login',owner),credentials={username:'second',password:'another-password'};
  await call('accounts',{action:'add',...credentials},token);
  const secondary=(await call('login',credentials)).token;
  const directory=await call('data',null,secondary),id=directory.currentAdmin;
  await call('accounts',{action:'delete',id,username:'second'},secondary,400);
  await call('accounts',{action:'delete',id,username:'second'},token);
  await call('data',null,secondary,401);
  await call('login',credentials,'',401);

  const store=commerce(db),cart=(await store.session()).id,p=directory.products[0];
  await store.change(cart,p.id,1);
  const order=await store.checkout(cart,{name:'Buyer',address:'Test road',pin:'395004',requestKey:'delete-history-test-0001'});
  await store.change(cart,p.id,1);
  await call('manage',{kind:'products',id:p.id,action:'delete'},token);
  assert.equal((await store.history(cart))[0].id,order.id);
  assert.ok(!(await store.products()).some(v=>v.id===p.id));
  assert.deepEqual(await store.cart(cart),{});
  await call('manage',{kind:'categories',action:'save',fields:{title:'Test category',slug:'test-category',image:'/media/product-0.jpg'}},token);
  const parent=(await store.content()).categories.find(c=>c.slug==='test-category');
  await call('manage',{kind:'categories',action:'save',fields:{title:'Test child',slug:'test-child',parent:parent.id,image:'/media/product-0.jpg'}},token);
  const child=(await store.content()).categories.find(c=>c.slug==='test-child');
  await call('manage',{kind:'categories',action:'delete',id:parent.id},token,400);
  for(const category of [child,parent])await call('manage',{kind:'categories',action:'delete',id:category.id},token);
 }finally{await db.close()}
});

test('PIN lookup returns the matching city and state and handles provider failures',async t=>{
 const lookup=()=>api({}, {}, {setHeader(){}},'GET','/pincode/201301');
 const provider=t.mock.method(globalThis,'fetch',async()=>Response.json([{Pincode:'201301',City:'Noida',State:'Uttar Pradesh'}]));
 assert.deepEqual(await lookup(),{city:'Noida',state:'Uttar Pradesh'});
 provider.mock.mockImplementation(async()=>Response.json([]));
 await assert.rejects(lookup(),{status:404});
 provider.mock.mockImplementation(async()=>{throw Error('offline')});
 await assert.rejects(lookup(),{status:503});
});
