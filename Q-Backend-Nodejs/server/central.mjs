import {adTool} from './ad-tools.mjs';
import {adTargets,createPausedAd,uploadAdMedia,saveAudience,accountAudiences} from './meta-ads.mjs';
import {setLogo} from './content.mjs';
import {listImages,deleteImage,bundledImageType} from './media-manager.mjs';
import {importDriveImage} from './drive-images.mjs';
import {importProducts,mutate,upload,serveMedia} from './content.mjs';
import {localDatabasePath} from './paths.mjs';
import {execFile} from 'node:child_process';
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
    await sql('CREATE UNIQUE INDEX IF NOT EXISTS central_username ON central_account(username)');
    if((await sql('SELECT id FROM central_account LIMIT 1')).length)return;
    const username='qc-'+randomBytes(5).toString('hex'),password=randomBytes(18).toString('base64url');
    const salt=randomBytes(16).toString('hex');
    const hash=scryptSync(password,salt,64).toString('hex');
    const rows=await sql('INSERT INTO central_account(id,username,salt,hash) VALUES(1,?,?,?) ON CONFLICT(id) DO NOTHING RETURNING id',[username,salt,hash]);
    if(rows.length)return {username,password};
  }).then(credentials=>{if(credentials)show(credentials)});
}
const assets=new Map([['/ad-workspace.js',['ad-workspace.js','text/javascript']],['/ads.js',['ads.js','text/javascript']],['/images.js',['images.js','text/javascript']],['/reviews.js',['reviews.js','text/javascript']],['/bulk.js',['bulk.js','text/javascript']],['/paint.js',['paint.js','text/javascript']],['/management.js',['management.js','text/javascript']],['/',['index.html','text/html']],['/central.css',['central.css','text/css']],['/central.js',['central.js','text/javascript']]]);
function workbook(operation,body){
  const script=fileURLToPath(new URL('./product-workbook.py',import.meta.url));
  return new Promise((resolve,reject)=>{
    const processName=process.platform==='win32'?'python':'python3';
    const child=execFile(processName,['-X','utf8',script,operation],{timeout:20000,maxBuffer:16000000,windowsHide:true},(err,output)=>{
      if(err)return reject(new RequestError(err.code==='ENOENT'?503:400,err.code==='ENOENT'?'Install Python 3 on the admin server for Excel support.':'Unable to process this workbook.'));
      try{
        const result=JSON.parse(output);
        if(result.error)throw new RequestError(400,result.error);
        resolve(result);
      }catch(error){reject(error)}
    });
    child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify(body));
  });
}
export function isAdminAsset(path){return assets.has(path)}
async function removeCoupon(sql,previous){
  if(!previous || typeof previous.code!=='string')bad(400,'Invalid coupon reference.');
  const removed=await sql(`DELETE FROM cart_coupons WHERE code=? AND kind=? AND amount=?
    AND COALESCE(product_id,-1)=? AND COALESCE(category_id,'')=?
    AND COALESCE(starts_at,'')=? AND COALESCE(ends_at,'')=? RETURNING code`,
    [previous.code,previous.kind,previous.amount,previous.product_id??-1,previous.category_id??'',previous.starts_at??'',previous.ends_at??'']);
  if(!removed.length)bad(409,'This coupon changed. Refresh before editing.');
  return {ok:true};
}
async function saveCoupon(db,body){
  const code=typeof body.code==='string'?body.code.trim().toUpperCase():'';
  const {scope,target,kind,amount,starts_at=null,ends_at=null}=body;
  for(const value of [starts_at,ends_at]){
    if(value!==null && (typeof value!=='string'||!Number.isFinite(Date.parse(value))||new Date(value).toISOString()!==value))bad(400,'Enter a valid schedule.');
  }
  if(starts_at && ends_at && ends_at<=starts_at)bad(400,'End time must be after the start time.');
  if(!/^[A-Z0-9_-]{1,80}$/.test(code))bad(400,'Use letters, numbers, hyphens or underscores for the coupon code.');
  if(!['flat','percent'].includes(kind)||!Number.isSafeInteger(amount)||amount<=0||(kind==='percent'&&amount>100))bad(400,'Enter a positive whole discount. Percentage discounts can be at most 100%.');
  return db.transaction(async sql=>{
    if(scope==='product'){
      if(!Number.isSafeInteger(target)||!(await sql('SELECT id FROM products WHERE id=?',[target])).length)bad(400,'Choose an existing product.');
    }else if(scope==='category'){
      const [content]=await sql('SELECT data FROM store_content WHERE id=1');
      if(!JSON.parse(content.data).categories.some(c=>c.id===target))bad(400,'Choose an existing category.');
    }else bad(400,'Choose a coupon scope.');
    if(body.previous!==undefined)await removeCoupon(sql,body.previous);
    const inserted=await sql('INSERT INTO cart_coupons(code,product_id,category_id,kind,amount,starts_at,ends_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(code) DO NOTHING RETURNING code',[code,scope==='product'?target:null,scope==='category'?target:null,kind,amount,starts_at,ends_at]);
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
      res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' blob:; media-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'");
      if(req.headers.host!==host)bad(403,'Unknown admin host.');
      const path=new URL(req.url,origin).pathname;
      if(req.method==='GET' && assets.has(path)){
        const [file,mime]=assets.get(path);res.setHeader('Content-Type',mime+'; charset=utf-8');res.end(await readFile(new URL('../central/'+file,import.meta.url)));return;
      }
      if(req.method==='GET' && bundledImageType(path)){
        res.setHeader('Content-Type',bundledImageType(path));
        res.end(await readFile(new URL('../../Q-Frontend-Nextjs/public'+path,import.meta.url)));return;
      }
      if(req.method==='GET' && /^\/api\/media\/[a-f0-9]{64}$/.test(path)){await serveMedia(db,path.slice(11),res);return}
      let body={};
      if(req.method==='POST' && path!=='/admin/ad-media'){
        if(req.headers.origin!==origin || req.headers['content-type']?.split(';')[0]!=='application/json')bad(403,'Invalid request origin.');
        const isWorkbook=['/admin/workbook-read','/admin/import-reviews'].includes(path);
        let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>(['/admin/ads','/admin/reviews'].includes(path)?32000:isWorkbook?11000000:['/admin/upload','/admin/logos','/admin/reviews/verified-seller'].includes(path)?8000000:['/admin/manage','/admin/import-products','/admin/workbook-template'].includes(path)?600000:8192))bad(413,'Request too large.')}
        try{body=JSON.parse(raw)}catch{bad(400,'Invalid JSON.')}
        if(!body || typeof body!=='object')bad(400,'Invalid request.');
      }
      const now=Date.now();
      for(const [k,t] of sessions)if(t.expires<=now)sessions.delete(k);
      for(const [k,a] of attempts)if(a.until<=now)attempts.delete(k);
      const token=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
      let result;
      if(path==='/admin/login' && req.method==='POST'){
        const ip=req.socket.remoteAddress;
        const a=attempts.get(ip)??{count:0,until:now+300000};
        if(a.count>=8)bad(429,'Please try again in five minutes.');
        a.count++;attempts.set(ip,a);
        const [user]=await db.sql('SELECT * FROM central_account WHERE username=?',[String(body.username??'')]);
        const hash=scryptSync(String(body.password??''),user?.salt??'unknown-account',64);
        if(!user||!timingSafeEqual(hash,Buffer.from(user.hash,'hex')))bad(401,'Incorrect ID or password.');
        attempts.delete(ip);
        const key=randomBytes(32).toString('hex');sessions.set(key,{id:user.id,salt:user.salt,expires:now+4*3600000});result={token:key};
      }else{
        const session=sessions.get(token);
        if(!session||!(await db.sql('SELECT id FROM central_account WHERE id=? AND salt=?',[session.id,session.salt])).length)bad(401,'Sign in to Q-central.');
        if (req.method==='GET' && path==='/admin/ads') {
          result={presets:Object.fromEntries((await db.sql('SELECT category,data FROM central_ad_presets')).map(r=>[r.category,JSON.parse(r.data)])),targets:await adTargets(shop),campaigns:await db.sql("SELECT name,campaign FROM central_ads WHERE campaign IS NOT NULL AND state='Paused' ORDER BY created DESC"),history:await db.sql('SELECT * FROM central_ads ORDER BY created DESC LIMIT 50')};
        } else if(req.method==='POST' && path==='/admin/ad-tools'){
          result=await adTool(db,shop,body);
        } else if (req.method==='GET' && path==='/admin/ad-audiences') {
          result=await accountAudiences();
        } else if (req.method==='POST' && path==='/admin/ad-media') {
          if(req.headers.origin!==origin)bad(403,'Invalid request origin.');
          result=await uploadAdMedia(req);
        } else if (req.method==='POST' && path==='/admin/ad-preset') {
          result=await saveAudience(db,shop,body);
        } else if (req.method==='POST' && path==='/admin/ads') {
          result=await createPausedAd(db,shop,body);
        } else if(req.method==='POST' && path==='/admin/delete-lead'){
          await db.transaction(async sql=>{
            await sql("UPDATE checkout_leads SET name='',phone='',items='[]' WHERE id=?",[body.id]);
            await sql('DELETE FROM lead_mail WHERE id=?',[body.id]);
          });
          result={ok:true};
        } else if(req.method==='GET' && path==='/admin/data'){
          const {content,products}=await shop.storefront(true);
          const rows=await db.sql("SELECT co.customer,p.id,p.placed_at,p.total,p.shipping,p.items,a.purchase AS archived,COALESCE(f.status,'Placed') AS status FROM purchases p LEFT JOIN customer_orders co ON co.purchase=p.id LEFT JOIN fulfillment f ON p.id=f.purchase LEFT JOIN archived_orders a ON a.purchase=p.id ORDER BY p.placed_at DESC,p.id DESC");
          const coupons=await db.sql('SELECT code,product_id,category_id,kind,amount,starts_at,ends_at FROM cart_coupons ORDER BY code');
          const orders=rows.map(r=>({...r,archived:!!r.archived,shipping:JSON.parse(r.shipping),items:JSON.parse(r.items)}));
          const firstNames=new Map();
          // Orders are newest first. Keep the name from the customer's first checkout.
          for(const order of orders){
            const name=order.shipping.name?.trim();
            if(order.customer && name)firstNames.set(order.customer,name.split(/\s+/)[0]);
          }
          const customers=(await db.sql('SELECT id,email FROM customers ORDER BY email')).map(c=>({...c,firstName:firstNames.get(c.id)||''}));
          const admins=await db.sql('SELECT id,username FROM central_account ORDER BY id');
          const leads=await db.sql("SELECT id,name,phone,items,created FROM checkout_leads WHERE name<>'' ORDER BY created DESC");
          result={...content,products,coupons,orders,customers,admins,leads:leads.map(l=>({...l,items:JSON.parse(l.items)})),currentAdmin:session.id};
        }else if(req.method==='POST' && path==='/admin/accounts'){
          result=await db.transaction(async sql=>{
            await sql('UPDATE store_content SET id=id WHERE id=1');
            if(!(await sql('SELECT id FROM central_account WHERE id=? AND salt=?',[session.id,session.salt])).length)bad(401,'Sign in to Q-central.');
            if(body.action==='delete'){
              if(!Number.isSafeInteger(body.id)||body.id===session.id)bad(400,'Sign in as another admin to delete this account.');
              const removed=await sql('DELETE FROM central_account WHERE id=? AND username=? RETURNING id',[body.id,body.username]);
              if(!removed.length)bad(409,'Admin user changed. Refresh the list.');
            }else{
              const username=String(body.username??'').trim();
              if(body.action!=='add'||!username||username.length>80||typeof body.password!=='string'||body.password.length<8||body.password.length>256)bad(400,'Enter a username and a password of 8 to 256 characters.');
              const salt=randomBytes(16).toString('hex'),hash=scryptSync(body.password,salt,64).toString('hex');
              const [row]=await sql('SELECT MAX(id) AS last FROM central_account');
              const added=await sql('INSERT INTO central_account(id,username,salt,hash) VALUES(?,?,?,?) ON CONFLICT(username) DO NOTHING RETURNING id',[Number(row.last)+1,username,salt,hash]);
              if(!added.length)bad(409,'Username already exists.');
            }
            return {ok:true};
          });
        }else if(req.method==='POST' && path==='/admin/logos'){result=await setLogo(db,body);
        }else if(req.method==='GET' && path==='/admin/images'){result=await listImages(db);
        }else if(req.method==='POST' && path==='/admin/images/delete'){result=await deleteImage(db,body.id,body.unusedOnly===true);
        }else if(req.method==='GET' && path==='/admin/reviews'){result=await db.sql('SELECT id,product,name,title,description,half_stars,created_at,customer_confirmed,verified_seller FROM product_reviews ORDER BY created_at DESC,id DESC');
        }else if(req.method==='POST' && path==='/admin/reviews'){result=await shop.manageReview(body);
        }else if(req.method==='POST' && path==='/admin/reviews/verified-seller'){result=await shop.setReviewSellers(body.changes);
        }else if(req.method==='GET' && path==='/admin/review-template'){result=await workbook('review-template',{});
        }else if(req.method==='POST' && path==='/admin/import-reviews'){
          if(typeof body.data!=='string'||!body.data||body.data.length>10666668)bad(400,'Choose an .xlsx workbook up to 8 MB.');
          const {rows}=await workbook('read-reviews',{data:body.data});
          result=await shop.importReviews(rows,body.customerConfirmed,body.verifiedSeller);
        }else if(req.method==='POST' && path==='/admin/coupons/delete'){result=await db.transaction(sql=>removeCoupon(sql,body.previous));
        }else if(req.method==='POST' && path==='/admin/coupons'){result=await saveCoupon(db,body);
        }else if(req.method==='POST' && path==='/admin/manage'){result=await mutate(db,body);
        }else if(req.method==='POST' && path==='/admin/import-products'){result=await importProducts(db,body.rows);
        }else if(req.method==='POST' && path==='/admin/drive-image'){result=await importDriveImage(db,body.link);
        }else if(req.method==='POST' && path==='/admin/workbook-template'){result=await workbook('template',body);
        }else if(req.method==='POST' && path==='/admin/workbook-read'){result=await workbook('read',body);
        }else if(req.method==='POST' && path==='/admin/upload'){result=await upload(db,body);
        }else if(req.method==='POST' && path==='/admin/product'){
          const {id,price,stock,oldPrice,oldStock}=body;
          if(![id,price,stock,oldPrice,oldStock].every(Number.isSafeInteger) || price<0 || price>10000000 || stock<0 || stock>100000)bad(400,'Enter a valid whole price and stock count.');
          const flags=['featured','bestSeller'];
          const editFlags=flags.some(key=>key in body) || 'previousFlags' in body;
          if(editFlags && !flags.every(key=>typeof body[key]==='boolean' && typeof body.previousFlags?.[key]==='boolean'))bad(400,'Choose Featured and Best Seller settings.');
          await db.transaction(async sql=>{
            await sql('UPDATE store_content SET id=id WHERE id=1');
            const [p]=await sql('SELECT data FROM products WHERE id=?',[id]);
            if(!p)bad(404,'Product unavailable.');
            const product=JSON.parse(p.data);
            if(price>product.mrp)bad(400,'Sale price exceeds regular price.');
            if(editFlags){
              if(flags.some(key=>!!product[key]!==body.previousFlags[key]))bad(409,'Product settings changed. Refresh before saving.');
              for(const key of flags)product[key]=body[key];
            }
            const rows=await sql('UPDATE products SET price=?,stock=?,data=? WHERE id=? AND price=? AND stock=? AND data=? RETURNING id',[price,stock,JSON.stringify(product),id,oldPrice,oldStock,p.data]);
            if(!rows.length)bad(409,'This product changed. Refresh before editing.');
          });
          result={ok:true};
        }else if(req.method==='POST' && path==='/admin/archive-order'){
          const {id,archived}=body;
          if(typeof id!=='string' || typeof archived!=='boolean')bad(400,'Choose an order to archive or restore.');
          await db.transaction(async sql=>{
            if(!(await sql('UPDATE purchases SET id=id WHERE id=? RETURNING id',[id])).length)bad(404,'Order missing.');
            if(archived)await sql('INSERT INTO archived_orders(purchase) VALUES(?) ON CONFLICT(purchase) DO NOTHING',[id]);
            else await sql('DELETE FROM archived_orders WHERE purchase=?',[id]);
          });
          result={ok:true};
        }else if(req.method==='POST' && path==='/admin/fulfill'){
          const {id,status}=body,idx=steps.indexOf(status);
          if((idx<1 && status!=='Cancelled') || typeof id!=='string')bad(400,'Invalid fulfillment update.');
          await db.transaction(async sql=>{
            const rows=await sql('UPDATE purchases SET id=id WHERE id=? RETURNING id,items,shipping',[id]);if(!rows.length)bad(404,'Order missing.');
            if((await sql('SELECT purchase FROM archived_orders WHERE purchase=?',[id])).length)bad(409,'Restore this archived order before updating fulfillment.');
            const [f]=await sql('SELECT status FROM fulfillment WHERE purchase=?',[id]);
            const previous=f?.status??'Placed';
            if(status==='Cancelled'){
              if(previous==='Cancelled')return;
              if(!['Placed','Packed'].includes(previous))bad(409,'Only orders awaiting dispatch can be cancelled.');
              if(JSON.parse(rows[0].shipping).paidPaise>0 && body.refundHandled!==true)bad(409,'Confirm the payment refund before recording cancellation.');
              for(const item of JSON.parse(rows[0].items).sort((a,b)=>a.id-b.id)){
                await sql('UPDATE products SET stock=stock+? WHERE id=?',[item.quantity,item.id]);
              }
            }else if(previous!==steps[idx-1])bad(409,'Order status changed. Refresh and try again.');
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
