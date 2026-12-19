import {gateways} from './gateways.mjs';
import {queueMetaEvent} from './meta-events.mjs';
import {paymentService} from './payments.mjs';
import {leadEmailDelayMs} from './order-mail.mjs';
import {customerAccounts,canonicalEmail,linkPurchase} from './customers.mjs';
import {attachProductCoupons,cartOffers} from './cart-offers.mjs';
import {readContent,presentProduct,serveMedia} from './content.mjs';
import {randomBytes,randomUUID,createHash} from 'node:crypto';

export class RequestError extends Error {
  constructor(status,message){super(message);this.status=status}
}
const reject=(status,message)=>{throw new RequestError(status,message)};
const digest=value=>createHash('sha256').update(value).digest('hex');
function reviewValues(body){
  const {product,rating}=body;
  if(!Number.isSafeInteger(product)||typeof rating!=='number'||!Number.isInteger(rating*2)||rating<0.5||rating>5)reject(400,'Choose a rating from 0.5 to 5 stars.');
  const fields=[['name',80],['title',120],['description',2000]];
  return fields.map(([field,limit])=>{
    const value=body[field];
    if(typeof value!=='string'||!value.trim()||value.length>limit)reject(400,'Enter a review '+field+' (1 to '+limit+' characters).');
    return value.trim();
  });
}
const cartItems=async(sql,cart)=>Object.fromEntries((await sql('SELECT product,color,quantity FROM cart_lines WHERE cart=? ORDER BY product',[cart])).map(r=>[r.color ? r.product+'~'+r.color : r.product,r.quantity]));
const orderRows=(sql,cart)=>sql('SELECT p.id,p.price,p.stock,p.data,c.color,c.quantity FROM products p JOIN cart_lines c ON c.product=p.id WHERE c.cart=? ORDER BY p.id',[cart]);
const lock=(sql,cart)=>sql('UPDATE carts SET id=id WHERE id=?',[cart]);

async function linkReviewPurchase(sql,review,product,customer){
  const orders=await sql(`SELECT p.id,p.items FROM customer_orders o
    JOIN purchases p ON p.id=o.purchase
    JOIN fulfillment f ON f.purchase=p.id AND f.status='Delivered'
    LEFT JOIN review_purchases v ON v.purchase=p.id AND v.product=?
    WHERE o.customer=? AND v.review IS NULL ORDER BY p.placed_at DESC`,[product,customer]);
  const order=orders.find(p=>JSON.parse(p.items).some(item=>item.id===product && item.quantity>0));
  if(order)await sql('INSERT INTO review_purchases(review,purchase,product) VALUES(?,?,?) ON CONFLICT(purchase,product) DO NOTHING',
    [review,order.id,product]);
}

async function readAddress(sql, cart){
  const [row]=await sql('SELECT data FROM delivery_addresses WHERE cart=?',[cart]);
  return row ? JSON.parse(row.data) : null;
}
async function buyDestination(sql,cart){
  const address=await readAddress(sql,cart);
  return ['name','phone','address','city','state','pin','email'].every(key=>address?.[key]?.trim())?'/checkout':'/cart';
}
function deliveryAddress(body){
  const result={};
  for(const [key,limit] of Object.entries({phone:20,name:100,email:254,address:500,pin:6,city:100,state:100})){
    const value=body?.[key];
    if(typeof value!=='string'||!value.trim()||value.trim().length>limit)reject(400,'Check your '+key+'.');
    result[key]=value.trim();
  }
  if(!/^(?:\+91[ -]?)?[0-9]{10}$/.test(result.phone))reject(400,'Enter a 10-digit Indian phone number.');
  if(!/^[1-9][0-9]{5}$/.test(result.pin)||result.address.length<5)reject(400,'Check the delivery address and PIN code.');
  if(!/^[^\s@]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/i.test(result.email))reject(400,'Enter a valid email address.');
  return result;
}

export function commerce(db,deliver,gateway=gateways) {
  const customers=customerAccounts(db,deliver);
  async function quote(sql,cart,body,token){
    const {name,address,pin}=body;
    let shipping;
    if(body.useSavedAddress){
      shipping=await readAddress(sql,cart);
      if(!shipping)reject(409,'Save your delivery address first.');
      if(!shipping.email)reject(409,'Add an email address to your saved delivery address.');
      const customer=await customers.read(sql,cart,token);
      if(customer&&customer.email!==canonicalEmail(shipping.email))reject(409,'Update your delivery address with your account email.');
      if(Object.keys(shipping).some(key=>shipping[key]!==body.delivery?.[key]))reject(409,'Your saved address changed. Reload checkout to review it.');
    }else{
      if(typeof name!=='string'||!name.trim()||name.length>100||typeof address!=='string'||address.trim().length<5||address.length>500||typeof pin!=='string'||!/^\d{6}$/.test(pin)||pin[0]==='0')reject(400,'Check the recipient, address and PIN code.');
      shipping={name:name.trim(),address:address.trim(),pin};
    }
    const rows=await orderRows(sql,cart);
    if(!rows.length)reject(409,'Your cart is empty.');
    if(body.expectedCart !== undefined){
      const expected=body.expectedCart;
      if(!expected || typeof expected!=='object' || Array.isArray(expected) ||
          Object.keys(expected).length!==rows.length || rows.some(row=>
            expected[row.color ? row.id+'~'+row.color : row.id]!==row.quantity)){
        reject(409,'Your cart changed. Reload checkout to review it.');
      }
    }
    const lines=[];let total=0;
    for(const row of rows){
      if(row.quantity>row.stock)reject(409,'Stock changed. Please adjust the quantity in your cart.');
      total+=row.price*row.quantity;
      const product=JSON.parse(row.data);
      const color=[...(product.colors||[]),...(product.legacyColors||[])].find(option=>option.key===row.color)?.name;
      lines.push({id:row.id,name:product.name+(color?' ('+color+')':''),color,unitPrice:row.price,quantity:row.quantity});
    }
    let coupon;
    if(body.coupon){
      coupon=(await cartOffers(sql,rows)).coupons.find(offer=>offer.code===body.coupon && offer.discount>0);
      if(!coupon)reject(409,'This coupon is no longer available for your cart.');
      total-=coupon.discount;
    }
    if(body.expectedTotal !== undefined && body.expectedTotal!==total){
      reject(409,'The order total changed. Reload checkout to review it.');
    }
    const click=body.attribution;
    const attributed=click && [click.campaign,click.adset,click.ad].every(id=>typeof id==='string' && /^\d{1,30}$/.test(id)) &&
      Number.isFinite(click.at) && click.at<=Date.now()+60000 && click.at>=Date.now()-7*86400000;
    return {lines,total,...(attributed && {attribution:{campaign:click.campaign,adset:click.adset,ad:click.ad}}),shipping:{...shipping,...(coupon && {coupon:coupon.code,discount:coupon.discount})},cart:await cartItems(sql,cart)};
  }
  async function record(sql,cart,requestKey,quote,payment,duplicate=false){
    // Only a server-calculated zero balance may skip gateway verification.
    if(!payment && quote.total!==0)reject(400,'Online payment is required. Choose an online method or semi cash on delivery.');
    await sql('UPDATE carts SET id=id WHERE id=?',[cart]);
    const [lead]=await sql('DELETE FROM checkout_leads WHERE cart=? RETURNING id',[cart]);
    if(lead)await sql('DELETE FROM lead_mail WHERE id=?',[lead.id]);
    const {shipping,lines,total}=quote,id=randomUUID();
    const quantities=new Map();
    for(const line of lines)quantities.set(line.id,(quantities.get(line.id)||0)+line.quantity);
    let review=duplicate;
    for(const [product,quantity] of [...quantities].sort((a,b)=>a[0]-b[0])){
      const [row]=await sql('UPDATE products SET stock=stock WHERE id=? RETURNING stock',[product]);
      if(!row||row.stock<quantity)review=true;
    }
    if(review&&!payment)reject(409,'Stock changed. Please adjust the quantity in your cart.');
    if(!review)for(const [product,qty] of quantities)await sql('UPDATE products SET stock=stock-? WHERE id=?',[qty,product]);
    const details={...shipping,...(payment??{method:'No payment required'})};
    await sql('INSERT INTO purchases(id,cart,request_key,placed_at,total,shipping,items) VALUES(?,?,?,?,?,?,?)',[id,cart,requestKey,new Date().toISOString(),total,JSON.stringify(details),JSON.stringify(lines)]);
    if(quote.attribution){
      const {campaign,adset,ad}=quote.attribution;
      // Keep validated click IDs even when the creative was made in Ads Manager.
      // The report matches them against the connected account before counting orders.
      await sql('INSERT INTO ad_order_sources(purchase,campaign,adset,ad) VALUES(?,?,?,?)',[id,campaign,adset,ad]);
    }
    if(payment && !review)await queueMetaEvent(sql,quote.meta,'Purchase',lines,total,id);
    if(review)await sql('INSERT INTO fulfillment(purchase,status) VALUES(?,?)',[id,duplicate?'Paid - duplicate payment review':'Paid - stock review']);
    await sql('INSERT INTO owner_email_queue(purchase,next_attempt) VALUES(?,?)',[id,Date.now()]);
    if(shipping.email){
      await linkPurchase(sql,id,shipping.email);
      await sql('INSERT INTO order_email_queue(purchase,next_attempt) VALUES(?,?)',[id,Date.now()]);
    }
    const current=await cartItems(sql,cart);
    if(!duplicate && Object.keys(current).length===Object.keys(quote.cart).length && Object.entries(current).every(([k,v])=>quote.cart[k]===v))await sql('DELETE FROM cart_lines WHERE cart=?',[cart]);
    return {id,total};
  }
  return {
    payments:paymentService(db,quote,record,gateway),
    customers,
    async trackView(product,context){
      if(!Number.isSafeInteger(product))reject(400,'Invalid product.');
      const [row]=await db.sql('SELECT id,price,data FROM products WHERE id=?',[product]);
      if(row)await queueMetaEvent(db.sql,context,'ViewContent',[{id:row.id,category:JSON.parse(row.data).categoryId,unitPrice:row.price,quantity:1}],row.price);
      return {};
    },
    trackCheckout(cart,code,context){
      return db.transaction(async sql=>{
        const rows=await orderRows(sql,cart);
        const lines=rows.map(r=>({id:r.id,category:JSON.parse(r.data).categoryId,unitPrice:r.price,quantity:r.quantity}));
        const subtotal=lines.reduce((sum,r)=>sum+r.unitPrice*r.quantity,0);
        const coupon=code && (await cartOffers(sql,rows)).coupons.find(c=>c.code===code);
        await queueMetaEvent(sql,context,'InitiateCheckout',lines,subtotal-(coupon?.discount||0));
        return {};
      });
    },
    async captureLead(cart,body){
      const name=typeof body?.name==='string'?body.name.trim():'';
      const phone=typeof body?.phone==='string'?body.phone.trim().replace(/^\+91[ -]?/,''):'';
      if(!name || name.length>100 || !/^\d{10}$/.test(phone))reject(400,'Check the name and phone number.');
      return db.transaction(async sql=>{
        await sql('UPDATE carts SET id=id WHERE id=?',[cart]);
        const rows=await orderRows(sql,cart);
        if(!rows.length)return {};
        const items=rows.map(row=>{
          const p=JSON.parse(row.data);
          const variant=[...(p.colors||[]),...(p.legacyColors||[])].find(c=>c.key===row.color)?.name||row.color;
          return {name:p.name+(variant?' ('+variant+')':''),qty:row.quantity,price:row.price};
        });
        const id=randomUUID(),created=Date.now(),snapshot=JSON.stringify(items);
        const [lead]=await sql(`INSERT INTO checkout_leads(id,cart,name,phone,items,created) VALUES(?,?,?,?,?,?)
          ON CONFLICT(cart) DO UPDATE SET name=excluded.name,phone=excluded.phone,items=excluded.items
          WHERE checkout_leads.name<>'' RETURNING id`,[id,cart,name,phone,snapshot,created]);
        if(!lead)return {}; // Manually deleted in Q-central.
        const text=['You got a new checkout lead.',name,phone,...items.map(i=>i.qty+' x '+i.name+' - INR '+i.price*i.qty)].join('\n');
        if(lead.id===id){
          await sql('INSERT INTO lead_mail(id,body,next_attempt) VALUES(?,?,?)',[id,text,created+leadEmailDelayMs]);
        }else{
          // Keep the first deadline and a stable payload for retries after a send attempt.
          await sql('UPDATE lead_mail SET body=? WHERE id=? AND attempts=0',[text,lead.id]);
        }
        return {};
      });
    },
    async session(cookie) {
      const key=(cookie??'').match(/(?:^|;\s*)quesec_cart=([0-9a-f]{64})(?:;|$)/)?.[1];
      if(key && (await db.sql('SELECT id FROM carts WHERE id=?',[digest(key)])).length) return {id:digest(key)};
      const token=randomBytes(32).toString('hex');
      await db.sql('INSERT INTO carts(id) VALUES(?)',[digest(token)]);
      return {id:digest(token),token};
    },
    content:()=>readContent(db.sql),
    storefront:(admin=false)=>db.transaction(async sql=>{
      const content=await readContent(sql,admin);
      const rows=await sql('SELECT data,price,stock FROM products ORDER BY id');
      const products=rows.map(r=>presentProduct(r,content.categories,content.series));
      return {content,products:admin?products:await attachProductCoupons(sql,products,content.categories)};
    }),
    media:(id,res)=>serveMedia(db,id,res),
    async products(){return db.transaction(async sql=>{
      const {categories,series}=await readContent(sql);
      return (await sql('SELECT data,price,stock FROM products ORDER BY id')).map(row=>presentProduct(row,categories,series));
    })},
    offers(id){return db.transaction(async sql=>cartOffers(sql,await orderRows(sql,id)))},
    purchaseSummary(id,checkout,token){return db.transaction(async sql=>{
      await lock(sql,id);
      const rows=await orderRows(sql,id);
      const cart=Object.fromEntries(rows.map(r=>[r.color?r.id+'~'+r.color:r.id,r.quantity]));
      const {coupons}=rows.length?await cartOffers(sql,rows):{coupons:[]};
      if(!checkout)return {cart,coupons};
      return {cart,coupons,address:await readAddress(sql,id),email:(await customers.read(sql,id,token))?.email||null};
    })},
    cart:id=>cartItems(db.sql,id),
    async addQuestion(body){
      const {product,requestKey,name,phone,question}=body??{};
      if(!Number.isSafeInteger(product)||typeof requestKey!=='string'||!/^[-a-f0-9]{36}$/i.test(requestKey))reject(400,'Invalid question reference.');
      if(typeof name!=='string'||!name.trim()||name.length>80)reject(400,'Enter your name.');
      const number=typeof phone==='string' ? phone.trim().replace(/[ ()-]/g,'') : '';
      if(!/^\+?\d{7,15}$/.test(number))reject(400,'Enter a valid phone number, including your country code if needed.');
      if(typeof question!=='string'||!question.trim()||question.length>2000)reject(400,'Enter a question of up to 2,000 characters.');
      return db.transaction(async sql=>{
        if(!(await sql('SELECT id FROM products WHERE id=?',[product])).length)reject(404,'Product unavailable.');
        await sql('INSERT INTO product_questions(id,product,name,phone,question,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING',[requestKey,product,name.trim(),number,question.trim(),new Date().toISOString()]);
        return {saved:true};
      });
    },
    async reviews(product){
      const rows=await db.sql(`SELECT r.id,r.name,r.title,r.description,r.half_stars,r.customer_confirmed,r.verified_seller,
        CASE WHEN f.status='Delivered' THEN 1 ELSE 0 END AS verified
        FROM product_reviews r
        LEFT JOIN review_purchases v ON v.review=r.id AND v.product=r.product
        LEFT JOIN fulfillment f ON f.purchase=v.purchase
        WHERE r.product=? ORDER BY r.created_at DESC,r.id DESC`,[product]);
      return rows.map(({id,verified,customer_confirmed,verified_seller,...review})=>({...review,sample:id.startsWith('sample-'),
        adminAdded:id.startsWith('admin-'),customerConfirmed:customer_confirmed===1,
        verifiedSeller:verified_seller===1,verifiedPurchase:verified===1}));
    },
    async importReviews(rows,customerConfirmed=false,verifiedSeller=false){
      if(!Array.isArray(rows)||!rows.length||rows.length>250)reject(400,'Enter 1 to 250 reviews in the workbook.');
      if(typeof customerConfirmed!=='boolean')reject(400,'Invalid review confirmation.');
      if(typeof verifiedSeller!=='boolean')reject(400,'Invalid Verified Seller selection.');
      return db.transaction(async sql=>{
        // Serialize SKU lookup with catalog edits, including product removal and SKU changes.
        await sql('UPDATE store_content SET id=id WHERE id=1');
        const products=new Map((await sql('SELECT sku_key,product FROM product_identity')).map(p=>[p.sku_key,p.product]));
        const records=[],errors=[],created=new Date().toISOString();
        for(const [row,[sku,name,stars,title,description]] of rows){
          if(!Number.isSafeInteger(row)||row<2)reject(400,'Invalid worksheet row.');
          try{
            if(!sku.trim())reject(400,'Enter a product SKU.');
            const product=products.get(sku.trim().toLowerCase());
            if(product===undefined)reject(400,'Unknown product SKU "'+sku.slice(0,80)+'".');
            const rating=Number(stars);
            if(!/^[1-5](?:\.[05]0*)?$/.test(stars)||rating>5)reject(400,'Choose a rating from 1 to 5 in steps of 0.5.');
            const values=reviewValues({product,rating,name,title,description});
            const fields=[product,...values,rating*2];
            // The same row can be safely retried without replacing a review edited in Q-central.
            records.push(['admin-import-'+digest(JSON.stringify(fields)),...fields,created,Number(customerConfirmed),Number(verifiedSeller)]);
          }catch(error){
            if(!(error instanceof RequestError))throw error;
            errors.push('Row '+row+': '+error.message);
          }
        }
        if(errors.length)reject(400,['No reviews imported.',...errors.slice(0,8),
          ...(errors.length>8?['And '+(errors.length-8)+' more invalid rows.']:[])].join('\n'));
        const inserted=await sql('INSERT INTO product_reviews(id,product,name,title,description,half_stars,created_at,customer_confirmed,verified_seller) VALUES '+
          records.map(()=>'(?,?,?,?,?,?,?,?,?)').join(',')+' ON CONFLICT(id) DO NOTHING RETURNING id',records.flat());
        let updated=0;
        if((customerConfirmed||verifiedSeller) && inserted.length<records.length){
          // Re-import only adds selected badges to unchanged rows. Removing a badge requires Edit.
          const badges=[];
          if(customerConfirmed)badges.push('customer_confirmed');
          if(verifiedSeller)badges.push('verified_seller');
          const set=badges.map(column=>column+'=1').join(',');
          const missing=badges.map(column=>column+'=0').join(' OR ');
          const seen=new Set(inserted.map(r=>r.id));
          for(const [id,product,name,title,description,stars] of records){
            if(seen.has(id))continue;
            seen.add(id);
            const linked=await sql(`UPDATE product_reviews SET ${set}
              WHERE id=? AND product=? AND name=? AND title=? AND description=? AND half_stars=?
              AND (${missing}) RETURNING id`,[id,product,name,title,description,stars]);
            updated+=linked.length;
          }
        }
        return {count:inserted.length,skipped:rows.length-inserted.length-updated,...(updated?{updated}:{})};
      });
    },
    async setReviewSellers(changes){
      if(!Array.isArray(changes)||!changes.length)reject(400,'Select at least one seller badge to change.');
      const seen=new Set(),groups=[[],[]];
      for(const change of changes){
        const {id,product,verifiedSeller}=change??{};
        if(typeof id!=='string'||!id.startsWith('admin-')||seen.has(id)||
           !Number.isSafeInteger(product)||typeof verifiedSeller!=='boolean'){
          reject(400,'Choose distinct store-added reviews and a valid Verified Seller status.');
        }
        seen.add(id);
        groups[Number(verifiedSeller)].push([id,product]);
      }
      return db.transaction(async sql=>{
        // Only changed rows are submitted. Match the original product and opposite badge state.
        for(const [status,group] of groups.entries()){
          for(let start=0;start<group.length;start+=250){
            const batch=group.slice(start,start+250);
            const pairs=batch.map(()=>'(?,CAST(? AS INTEGER))').join(',');
            const updated=await sql(`UPDATE product_reviews SET verified_seller=?
              WHERE verified_seller=? AND (id,product) IN (VALUES ${pairs}) RETURNING id`,
              [status,1-status,...batch.flat()]);
            if(updated.length!==batch.length)reject(409,'A review changed. No badges were saved. Refresh the list and try again.');
          }
        }
        return {updated:changes.length};
      });
    },
    async manageReview(body){
      const {action,id,product,rating,previous,customerConfirmed=false,verifiedSeller=false}=body;
      if(!['add','edit','delete'].includes(action))reject(400,'Unknown review action.');
      const storeAdded=action==='add'||String(id).startsWith('admin-');
      if(typeof customerConfirmed!=='boolean'||(customerConfirmed&&!storeAdded))reject(400,'Only store-added reviews can be marked Customer Confirmed.');
      if(typeof verifiedSeller!=='boolean'||(verifiedSeller&&!storeAdded))reject(400,'Only store-added reviews can be marked Verified Seller.');
      const badges=[Number(customerConfirmed),Number(verifiedSeller)];
      const values=action==='delete'?[]:reviewValues(body);
      return db.transaction(async sql=>{
        if(action!=='delete'&&!(await sql('SELECT id FROM products WHERE id=?',[product])).length)reject(404,'Product unavailable.');
        if(action==='add'){
          await sql('INSERT INTO product_reviews(id,product,name,title,description,half_stars,created_at,customer_confirmed,verified_seller) VALUES(?,?,?,?,?,?,?,?,?)',
            ['admin-'+randomUUID(),product,...values,rating*2,new Date().toISOString(),...badges]);
        }else{
          if(!previous||typeof id!=='string')reject(400,'Select a review.');
          const match=' WHERE id=? AND product=? AND name=? AND title=? AND description=? AND half_stars=? AND customer_confirmed=? AND verified_seller=? RETURNING id';
          const expected=[id,previous.product,previous.name,previous.title,previous.description,previous.half_stars,previous.customer_confirmed??0,previous.verified_seller??0];
          const rows=action==='delete'?await sql('DELETE FROM product_reviews'+match,expected):
            await sql('UPDATE product_reviews SET product=?,name=?,title=?,description=?,half_stars=?,customer_confirmed=?,verified_seller=?'+match,[product,...values,rating*2,...badges,...expected]);
          if(!rows.length)reject(409,'This review changed. Refresh before trying again.');
          // A store edit must not carry the buyer's badge over to different review content.
          if(action==='edit' && [product,...values,rating*2].some((value,i)=>value!==expected[i+1])){
            await sql('DELETE FROM review_purchases WHERE review=?',[id]);
          }
        }
        return {saved:true};
      });
    },
    async addReview(body,cart,token){
      const {product,rating,requestKey}=body??{};

      if(typeof requestKey!=='string'||!/^[-a-f0-9]{36}$/i.test(requestKey))reject(400,'Invalid review reference.');
      const values=reviewValues(body);
      return db.transaction(async sql=>{
        if(!(await sql('SELECT id FROM products WHERE id=?',[product])).length)reject(404,'Product unavailable.');
        const inserted=await sql('INSERT INTO product_reviews(id,product,name,title,description,half_stars,created_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING RETURNING id',[requestKey,product,...values,rating*2,new Date().toISOString()]);
        if(inserted.length && token){
          const buyer=await customers.read(sql,cart,token);
          if(buyer)await linkReviewPurchase(sql,requestKey,product,buyer.id);
        }
        return {saved:true};
      });
    },
    importCart(cart,items){
      if(!items || typeof items!=='object' || Array.isArray(items) || Object.keys(items).length>200)reject(400,'Invalid saved cart.');
      return db.transaction(async sql=>{
        await lock(sql,cart);
        const first=await sql('INSERT INTO cart_imports(cart) VALUES(?) ON CONFLICT(cart) DO NOTHING RETURNING cart',[cart]);
        if(first.length)for(const [key,value] of Object.entries(items)){
          if(!/^\d{1,8}$/.test(key)||!Number.isInteger(value)||value<=0)continue;
          const [p]=await sql('SELECT stock FROM products WHERE id=?',[Number(key)]);
          const count=Math.min(value,99,p?.stock??0);
          if(count)await sql('INSERT INTO cart_lines(cart,product,quantity) VALUES(?,?,?) ON CONFLICT(cart,product,color) DO NOTHING',[cart,Number(key),count]);
        }
        return cartItems(sql,cart);
      });
    },
    change(cart,id,delta,color='',meta=null,buyNow=false){
      if(!Number.isSafeInteger(id)||![1,-1].includes(delta))reject(400,'Invalid cart adjustment.');
      return db.transaction(async sql=>{
        await lock(sql,cart);
        const [p]=await sql('SELECT stock,data,price FROM products WHERE id=?',[id]);
        if(!p)reject(404,'Product unavailable.');
        const product=JSON.parse(p.data);
        if(delta>0 && color !== '' && !product.colors?.some(option=>option.key===color))reject(400,'Unknown colour.');
        const key=color ? id+'~'+color : id;
        const items=await cartItems(sql,cart);
        const legacyDefault=items[id] && color===product.colors?.[0]?.key;
        if(buyNow && (items[key] || legacyDefault))return {added:false,destination:await buyDestination(sql,cart)};
        const total=Object.entries(items).reduce((sum,[k,n])=>sum+(Number(k.split('~')[0])===id?n:0),0);
        const quantity=Math.max(0,(items[key]??0)+delta);
        if(delta>0 && (total+delta>p.stock||quantity>99))reject(409,'Available quantity exceeded.');
        if(quantity)await sql('INSERT INTO cart_lines(cart,product,color,quantity) VALUES(?,?,?,?) ON CONFLICT(cart,product,color) DO UPDATE SET quantity=excluded.quantity',[cart,id,color,quantity]);
        else await sql('DELETE FROM cart_lines WHERE cart=? AND product=? AND color=?',[cart,id,color]);
        if(delta>0)await queueMetaEvent(sql,meta,'AddToCart',[{id,category:product.categoryId,unitPrice:p.price,quantity:1}],p.price);
        if(buyNow)return {added:true,destination:await buyDestination(sql,cart)};
        return cartItems(sql,cart);
      });
    },
    address:cart=>readAddress(db.sql,cart),
    async saveAddress(cart,body,token){
      const address=deliveryAddress(body);
      return db.transaction(async sql=>{
        const customer=await customers.read(sql,cart,token);
        address.email=canonicalEmail(address.email);
        if(customer && customer.email!==address.email)reject(409,'Use your account email for this order.');
        await sql('INSERT INTO delivery_addresses(cart,data) VALUES(?,?) ON CONFLICT(cart) DO UPDATE SET data=excluded.data',[cart,JSON.stringify(address)]);
        return address;
      });
    },
    async receipt(cart,id){
      const [receipt]=await db.sql('SELECT id,total,shipping,items FROM purchases WHERE id=? AND cart=?',[id,cart]);
      if(!receipt)reject(404,'Order confirmation unavailable.');
      const {shipping,items,...result}=receipt;
      result.items=JSON.parse(items);
      const details=JSON.parse(shipping);
      return details.paidPaise!=null?{...result,paidPaise:details.paidPaise,method:details.method}:result;
    },
    async history(cart){return db.sql("SELECT p.id,p.total,p.placed_at,COALESCE(f.status,'Placed') AS status FROM purchases p LEFT JOIN fulfillment f ON p.id=f.purchase WHERE p.cart=? ORDER BY p.placed_at DESC",[cart])},
    checkout(cart,body,token) {
      const {requestKey}=body??{};
      if(typeof requestKey!=='string'||!/^\w[\w-]{15,63}$/.test(requestKey))reject(400,'Invalid checkout reference.');
      return db.transaction(async sql=>{
        await lock(sql,cart);
        const [existing]=await sql('SELECT id,total FROM purchases WHERE cart=? AND request_key=?',[cart,requestKey]);
        if(existing)return existing;
        return record(sql,cart,requestKey,await quote(sql,cart,body,token));
      });
    }
  };
}
