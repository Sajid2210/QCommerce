import {mutate,upload,serveMedia} from './content.mjs';
import {localDatabasePath} from './paths.mjs';
import http from 'node:http';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdir,readFile } from 'node:fs/promises';
import { dirname,resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initialize,postgres,sqlite } from './database.mjs';
import { commerce,RequestError } from './commerce.mjs';
import { failure } from './http.mjs';

const bad=(status,message)=>{throw new RequestError(status,message)};
const steps=['Placed','Packed','Shipped','Delivered'];
async function account(db,show){
  await db.transaction(async sql=>{
    await sql('CREATE TABLE IF NOT EXISTS central_account (id INTEGER PRIMARY KEY, username TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL)');
    if((await sql('SELECT id FROM central_account WHERE id=1')).length)return;
    const username='qc-'+randomBytes(5).toString('hex'),password=randomBytes(18).toString('base64url');
    const salt=randomBytes(16).toString('hex');
    const hash=scryptSync(password,salt,64).toString('hex');
    const rows=await sql('INSERT INTO central_account(id,username,salt,hash) VALUES(1,?,?,?) ON CONFLICT(id) DO NOTHING RETURNING id',[username,salt,hash]);
    if(rows.length)return {username,password};
  }).then(credentials=>{if(credentials)show(credentials)});
}
const assets=new Map([['/management.js',['management.js','text/javascript']],['/',['index.html','text/html']],['/central.css',['central.css','text/css']],['/central.js',['central.js','text/javascript']]]);
async function saveCoupon(db,body){
  const code=typeof body.code==='string'?body.code.trim().toUpperCase():'';
  const {scope,target,kind,amount}=body;
  if(!/^[A-Z0-9_-]{1,80}$/.test(code))bad(400,'Use letters, numbers, hyphens or underscores for the coupon code.');
  if(!['flat','percent'].includes(kind)||!Number.isSafeInteger(amount)||amount<=0||(kind==='percent'&&amount>100))bad(400,'Enter a positive whole discount. Percentage discounts can be at most 100%.');
  return db.transaction(async sql=>{
    if(scope==='product'){
      if(!Number.isSafeInteger(target)||!(await sql('SELECT id FROM products WHERE id=?',[target])).length)bad(400,'Choose an existing product.');
    }else if(scope==='category'){
      const [content]=await sql('SELECT data FROM store_content WHERE id=1');
      if(!JSON.parse(content.data).categories.some(c=>c.id===target))bad(400,'Choose an existing category.');
    }else bad(400,'Choose a coupon scope.');
    if(body.previous!==undefined){
      const previous=body.previous;
      if(!previous || typeof previous.code!=='string')bad(400,'Invalid coupon reference.');
      // Removing the original and claiming the new code are one transaction.
      // A duplicate code rolls back both operations.
      const removed=await sql("DELETE FROM cart_coupons WHERE code=? AND kind=? AND amount=? AND COALESCE(product_id,-1)=? AND COALESCE(category_id,'')=? RETURNING code",[previous.code,previous.kind,previous.amount,previous.product_id??-1,previous.category_id??'']);
      if(!removed.length)bad(409,'This coupon changed. Reopen it before saving.');
    }
    const inserted=await sql('INSERT INTO cart_coupons(code,product_id,category_id,kind,amount) VALUES(?,?,?,?,?) ON CONFLICT(code) DO NOTHING RETURNING code',[code,scope==='product'?target:null,scope==='category'?target:null,kind,amount]);
    if(!inserted.length)bad(409,'This coupon code already exists.');
    return {ok:true};
  });
}
export async function centralHandler(db,origin,onCreate){
  await initialize(db);
  await account(db,onCreate);
  const sessions=new Map(),attempts=new Map(),shop=commerce(db);
  const host=new URL(origin).host;
  return async(req,res)=>{
    try{
      res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
      res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'");
      if(req.headers.host!==host)bad(403,'Unknown admin host.');
      const path=new URL(req.url,origin).pathname;
      if(req.method==='GET' && assets.has(path)){
        const [file,mime]=assets.get(path);res.setHeader('Content-Type',mime+'; charset=utf-8');res.end(await readFile(new URL('../central/'+file,import.meta.url)));return;
      }
      if(req.method==='GET' && /^\/media\/[\w-]+\.jpg$/.test(path)){
        res.setHeader('Content-Type','image/jpeg');
        res.end(await readFile(new URL('../../Q-Frontend-Nextjs/public'+path,import.meta.url)));return;
      }
      if(req.method==='GET' && /^\/api\/media\/[a-f0-9]{64}$/.test(path)){await serveMedia(db,path.slice(11),res);return}
      let body={};
      if(req.method==='POST'){
        if(req.headers.origin!==origin || req.headers['content-type']?.split(';')[0]!=='application/json')bad(403,'Invalid request origin.');
        let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>(path==='/admin/upload'?8000000:path==='/admin/manage'?600000:8192))bad(413,'Request too large.')}
        try{body=JSON.parse(raw)}catch{bad(400,'Invalid JSON.')}
        if(!body || typeof body!=='object')bad(400,'Invalid request.');
      }
      const now=Date.now();
      for(const [k,t] of sessions)if(t<=now)sessions.delete(k);
      for(const [k,a] of attempts)if(a.until<=now)attempts.delete(k);
      const token=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
      let result;
      if(path==='/admin/login' && req.method==='POST'){
        const ip=req.socket.remoteAddress;
        const a=attempts.get(ip)??{count:0,until:now+300000};
        if(a.count>=8)bad(429,'Please try again in five minutes.');
        a.count++;attempts.set(ip,a);
        const [user]=await db.sql('SELECT * FROM central_account WHERE id=1');
        const hash=scryptSync(String(body.password??''),user.salt,64);
        if(!timingSafeEqual(hash,Buffer.from(user.hash,'hex'))||user.username!==body.username)bad(401,'Incorrect ID or password.');
        attempts.delete(ip);
        const key=randomBytes(32).toString('hex');sessions.set(key,now+4*3600000);result={token:key};
      }else{
        if(!sessions.has(token))bad(401,'Sign in to Q-central.');
        if(req.method==='GET' && path==='/admin/data'){
          const {content,products}=await shop.storefront(true);
          const rows=await db.sql("SELECT co.customer,p.id,p.placed_at,p.total,p.shipping,p.items,COALESCE(f.status,'Placed') AS status FROM purchases p LEFT JOIN customer_orders co ON co.purchase=p.id LEFT JOIN fulfillment f ON p.id=f.purchase ORDER BY p.placed_at DESC,p.id DESC");
          const coupons=await db.sql('SELECT code,product_id,category_id,kind,amount FROM cart_coupons ORDER BY code');
          const orders=rows.map(r=>({...r,shipping:JSON.parse(r.shipping),items:JSON.parse(r.items)}));
          const firstNames=new Map();
          // Orders are newest first. Keep the name from the customer's first checkout.
          for(const order of orders){
            const name=order.shipping.name?.trim();
            if(order.customer && name)firstNames.set(order.customer,name.split(/\s+/)[0]);
          }
          const customers=(await db.sql('SELECT id,email FROM customers ORDER BY email')).map(c=>({...c,firstName:firstNames.get(c.id)||''}));
          const admins=await db.sql('SELECT id,username FROM central_account ORDER BY id');
          result={...content,products,coupons,orders,customers,admins};
        }else if(req.method==='POST' && path==='/admin/coupons'){result=await saveCoupon(db,body);
        }else if(req.method==='POST' && path==='/admin/manage'){result=await mutate(db,body);
        }else if(req.method==='POST' && path==='/admin/upload'){result=await upload(db,body);
        }else if(req.method==='POST' && path==='/admin/product'){
          const {id,price,stock,oldPrice,oldStock}=body;
          if(![id,price,stock,oldPrice,oldStock].every(Number.isSafeInteger) || price<0 || price>10000000 || stock<0 || stock>100000)bad(400,'Enter a valid whole price and stock count.');
          await db.transaction(async sql=>{
            const [p]=await sql('SELECT data FROM products WHERE id=?',[id]);
            if(p && price>JSON.parse(p.data).mrp)bad(400,'Sale price exceeds regular price.');
            const rows=await sql('UPDATE products SET price=?,stock=? WHERE id=? AND price=? AND stock=? RETURNING id',[price,stock,id,oldPrice,oldStock]);
            if(!rows.length)bad(409,'This product changed. Refresh before editing.');
          });
          result={ok:true};
        }else if(req.method==='POST' && path==='/admin/fulfill'){
          const {id,status}=body,idx=steps.indexOf(status);
          if(idx<1 || typeof id!=='string')bad(400,'Invalid fulfillment update.');
          await db.transaction(async sql=>{
            const rows=await sql('UPDATE purchases SET id=id WHERE id=? RETURNING id',[id]);if(!rows.length)bad(404,'Order missing.');
            const [f]=await sql('SELECT status FROM fulfillment WHERE purchase=?',[id]);
            if((f?.status??'Placed')!==steps[idx-1])bad(409,'Order status changed. Refresh and try again.');
            await sql('INSERT INTO fulfillment(purchase,status) VALUES(?,?) ON CONFLICT(purchase) DO UPDATE SET status=excluded.status',[id,status]);
          });result={ok:true};
        }else if(req.method==='POST' && path==='/admin/logout'){sessions.delete(token);result={ok:true}}
        else bad(404,'Unknown admin route.');
      }
      res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));
    }catch(e){failure(res,e)}
  };
}
export async function startCentral(){
  const port=Number(process.env.CENTRAL_PORT??3100);
  const origin=process.env.CENTRAL_ORIGIN??'http://127.0.0.1:'+port;
  const filename=localDatabasePath();
  if(!process.env.DATABASE_URL)await mkdir(dirname(resolve(filename)),{recursive:true});
  const db=process.env.DATABASE_URL?await postgres(process.env.DATABASE_URL):await sqlite(filename);
  const handler=await centralHandler(db,origin,({username,password})=>console.log('\nSave your Q-central login now.\nAdmin ID: '+username+'\nPassword: '+password+'\n'));
  const server=http.createServer(handler);
  await new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(port,'127.0.0.1',resolve);
  }).catch(async error=>{
    await db.close();
    throw error;
  });
  console.log('Q-central: '+origin);
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url))await startCentral();
