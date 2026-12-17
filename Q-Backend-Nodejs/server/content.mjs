import {randomUUID,createHash} from 'node:crypto';
import {readFile,stat} from 'node:fs/promises';
import {RequestError} from './commerce.mjs';

import {boxSizeCm,catalogCollections,saveCollection,saveIdentity} from './catalog-management.mjs';

const seed=JSON.parse(await readFile(new URL('./home-seed.json',import.meta.url),'utf8'));
const slugify=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const check=(ok,message)=>{if(!ok)throw new RequestError(400,message)};
const text=(s,max=180)=>typeof s==='string' && s.trim() && s.length<=max;
const media=s=>typeof s==='string' && /^\/(?:media\/[\w.-]+|payments\/[\w-]+\.(?:jpg|jpeg|png|webp|svg)|api\/media\/[a-f0-9]{64})$/.test(s);
const link=s=>typeof s==='string' && !/[\\\s\x00-\x1f]/.test(s) && (/^\/(?!\/)/.test(s)||/^https?:\/\/[^/]+/i.test(s));
const reserved=new Set(['search','catalog','cart','checkout','api','media','blog','blogs','payments','admin','central']);
export function categoryPath(c,categories){
  const parent=categories.find(row=>row.id===c.parent);
  return '/'+(parent?parent.slug+'/':'')+c.slug;
}
function resolveReservedCategorySlug(category,categories,redirects){
  if(category.parent || !reserved.has(category.slug))return;
  const base='category-'+category.slug;
  const taken=new Set(categories.filter(c=>!c.parent && c.id!==category.id).map(c=>c.slug));
  let slug=base, suffix=2;
  while(taken.has(slug) || Object.hasOwn(redirects,'/'+slug))slug=base+'-'+suffix++;
  category.slug=slug;
  return '/'+slug;
}
export async function initializeContent(sql,catalog){
  await sql('CREATE TABLE IF NOT EXISTS store_content (id INTEGER PRIMARY KEY, data TEXT NOT NULL)');
  await sql('CREATE TABLE IF NOT EXISTS store_media (id TEXT PRIMARY KEY, mime TEXT NOT NULL, data TEXT NOT NULL)');
  const claimed=await sql("INSERT INTO store_content(id,data) VALUES(1,'{}') ON CONFLICT(id) DO NOTHING RETURNING id");
  if(!claimed.length)return;
  const categories=[],homepageOrder=[],promos=[];
  const storedRows=await sql('SELECT id,data FROM products ORDER BY id');
  const existing=storedRows.map(row=>JSON.parse(row.data));
  const types=[...new Set([...existing,...catalog].map(p=>p.category))];
  for(const name of ['Bikes','Accessories',...types.filter(n=>n!=='Accessories'),'Gear']){
    const main=['Bikes','Accessories'].includes(name), accessory=['Gear','Accessories'].includes(name);
    const model=existing.find(p=>p.category===(accessory?'Accessories':name))||catalog[0];
    const id=slugify(name),slug=main||accessory?id:id+'-bikes';
    categories.push({id,title:name,slug,parent:main?'':accessory?'accessories':'bikes',image:'/media/product-'+model.id+'.jpg',description:''});
  }
  homepageOrder.push(...types.map(slugify));
  for(const [name,description] of [['Electric','A little assist for the miles ahead.'],['Mountain','Take the trail less travelled.'],['Road','Set your pace on the open road.']]){
    const c=categories.find(item=>item.title===name);
    promos.push({id:c.id,title:name+' Bikes',description,button:'Shop all '+name.toLowerCase()+' bikes',path:categoryPath(c,categories),image:c.image,active:true});
  }
  for(const row of storedRows){
    const p=JSON.parse(row.data);
    const updates={categoryId:p.category==='Accessories'?'gear':slugify(p.category),slug:slugify(p.name),reviewName:p.name,featured:true,bestSeller:true};
    await sql('UPDATE products SET data=? WHERE id=?',[JSON.stringify({...updates,...p}),row.id]);
  }
  await sql('UPDATE store_content SET data=? WHERE id=1',[JSON.stringify({categories,homepageOrder,promos,...seed})]);
}
export const defaultLogos={
  headerDesktop:'/media/quesec-logo-desktop.png',
  headerMobile:'/media/quesec-logo-mobile.png',
  footerDesktop:'/media/quesec-logo-footer.png',
  footerMobile:'/media/quesec-logo-footer.png'
};
export function setLogo(db,{slot,previous,data,url}){
  check(Object.hasOwn(defaultLogos,slot),'Choose a logo position.');
  return db.transaction(async sql=>{
    await sql('UPDATE store_content SET id=id WHERE id=1');
    const [row]=await sql('SELECT data FROM store_content WHERE id=1');
    const content=JSON.parse(row.data);
    const logos={...defaultLogos,...content.logos};
    if(logos[slot]!==previous)throw new RequestError(409,'This logo changed. Refresh before editing.');
    if(url!==undefined){
      check(media(url),'Choose a store image.');
      const exists=url.startsWith('/api/media/')
        ? (await sql('SELECT id FROM store_media WHERE id=?',[url.slice(11)])).length
        : /^\/(?:media|payments)\/[\w-]+\.(?:jpe?g|png|webp|svg)$/i.test(url) && await stat(new URL('../../Q-Frontend-Nextjs/public'+url,import.meta.url)).then(file=>file.isFile(),()=>false);
      check(exists,'Image was removed. Choose another image.');
      logos[slot]=url;
    }else logos[slot]=data===null?null:(await upload({sql},{data})).url;
    await sql('UPDATE store_content SET data=? WHERE id=1',[JSON.stringify({...content,logos})]);
    return {url:logos[slot]};
  });
}
export async function readContent(sql,admin=false){
  const [row]=await sql('SELECT data FROM store_content WHERE id=1');
  const c=JSON.parse(row.data);
  if(!admin){c.blogs=c.blogs.filter(b=>b.status==='Published');c.promos=c.promos.filter(p=>p.active)}
  return {...c,logos:{...defaultLogos,...c.logos},...await catalogCollections(sql)};
}
export function presentProduct(row,categories,series=[]){
  const p=JSON.parse(row.data), c=categories.find(v=>v.id===p.categoryId);
  const collectionPath=categoryPath(c,categories);
  const linked=series.find(s=>s.id===p.seriesId);
  if(linked || p.boxDimensions!=null)p.boxDimensions=linked?.boxDimensions??boxSizeCm(p.boxDimensions)??'';
  if(linked)p.emiAvailable=linked.emiAvailable===true;
  return {...p,...(linked?{series:linked.name}:{}),bikesSlug:categories.find(v=>v.id==='bikes')?.slug||'bikes',category:c.id==='gear' && c.title==='Gear'?(categories.find(v=>v.id===c.parent)?.title||c.title):c.title,collectionPath,path:collectionPath+'/'+p.slug,price:row.price,stock:row.stock};
}
const allowed={
  categories:['title','slug','image','description','parent','homeSlider'],
  banners:['desktop','mobile','path','alt'],
  promos:['title','description','button','path','image','active'],
  blogs:['title','slug','image','category','summary','details','status','featured'],
  products:['name','slug','categoryId','mrp','sale','stock','images','sku','seriesId','model','colors','featured','bestSeller']
};
function validatePaths(categories,products){
  const paths=new Set();
  for(const c of categories){
    check(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(c.slug),'Enter a valid category slug.');
    check(!c.parent || categories.some(p=>p.id===c.parent && !p.parent && p.id!==c.id),'Choose a main category.');
    check(c.parent || !reserved.has(c.slug),'This URL is reserved.');
    const path=categoryPath(c,categories);
    check(!paths.has(path),'This category URL already exists.');paths.add(path);
  }
  for(const p of products){
    const c=categories.find(item=>item.id===p.categoryId);
    check(c,'Choose an available category.');
    check(!p.seriesId || c.parent,'Products require a subcategory. Reassign linked products first.');
    const path=categoryPath(c,categories)+'/'+p.slug;
    check(!paths.has(path),'This product or category URL already exists.');paths.add(path);
  }
}
function validateItem(kind,r){
  if(kind==='categories' && 'homeSlider' in r)check(typeof r.homeSlider==='boolean','Choose whether to show the homepage product slider.');
  if(kind!=='banners')check(text(r.title||r.name),'Enter a title.');
  if(['categories','blogs','products'].includes(kind))check(text(r.slug)&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.slug),'Enter a valid slug.');
  if(['promos','categories','blogs'].includes(kind))check(media(r.image),'Choose an image.');
  if(kind==='banners')check(media(r.desktop)&&media(r.mobile),'Choose desktop and mobile images.');
  if(['promos','banners'].includes(kind))check(link(r.path),'Enter a valid destination link.');
  if(kind==='promos')check(text(r.description,4000)&&text(r.button)&&typeof r.active==='boolean','Complete the slide content.');
  if(kind==='blogs')check(text(r.category)&&text(r.details,100000)&&text(r.summary,2000)&&['Published','Draft'].includes(r.status)&&typeof r.featured==='boolean','Complete the article fields.');
}
export function importProducts(db,rows){
  check(Array.isArray(rows)&&rows.length>0&&rows.length<=250,'Import 1 to 250 products at a time.');
  return db.transaction(async sql=>{
    for(const entry of rows){
      check(Number.isSafeInteger(entry?.row)&&entry.row>=2,'Invalid worksheet row.');
      try{await mutateRecord(sql,{kind:'products',action:'save',fields:entry.fields})}
      catch(error){
        if(error instanceof RequestError)throw new RequestError(error.status,'Row '+entry.row+': '+error.message);
        throw error;
      }
    }
    return {count:rows.length};
  });
}
export function mutate(db,change){
  return db.transaction(sql=>mutateRecord(sql,change));
}
async function mutateRecord(sql,{kind,action,id,fields={},ids,previous,visible,inventory}){
    check(Object.hasOwn(allowed,kind)||['homepageOrder','groups','series'].includes(kind),'Unknown collection.');
    await sql('UPDATE store_content SET id=id WHERE id=1');
    const c=await readContent(sql,true);
    const rows=await sql('SELECT id,data,price,stock FROM products ORDER BY id');
    const products=rows.map(row=>JSON.parse(row.data));
    if(['groups','series'].includes(kind)){
      await saveCollection(sql,{kind,action,id,fields,previous},c,products);
      return {ok:true};
    }
    function routes(){
      return new Map([
        ...c.categories.map(v=>['category:'+v.id,categoryPath(v,c.categories)]),
        ...products.map(v=>['product:'+v.id,categoryPath(c.categories.find(cat=>cat.id===v.categoryId),c.categories)+'/'+v.slug])
      ]);
    }
    const oldRoutes=routes();
    let adjustedPath;
    if(action==='order'){
      check(['homepageOrder','promos','banners'].includes(kind),'Invalid list.');
      const current=kind==='homepageOrder'?c[kind]:c[kind].map(r=>r.id);
      check(Array.isArray(ids)&&JSON.stringify(current)===JSON.stringify(previous)&&ids.length===current.length&&new Set(ids).size===ids.length&&ids.every(id=>current.includes(id)),'List changed. Reload before reordering.');
      c[kind]=kind==='homepageOrder'?ids:ids.map(id=>c[kind].find(r=>r.id===id));
    }else if(action==='delete' && ['products','categories'].includes(kind)){
      const routeKey=(kind==='products'?'product:':'category:')+id;
      const removedPath=oldRoutes.get(routeKey);
      check(removedPath,'This item has already been deleted.');
      let destination='/catalog';
      if(kind==='products'){
        const product=products.find(p=>p.id===id);
        check(product,'Product unavailable.');
        destination=categoryPath(c.categories.find(cat=>cat.id===product.categoryId),c.categories);
        c.lastProductId=Math.max(c.lastProductId??-1,rows.at(-1).id);
        const group=c.groups.find(g=>g.ids.includes(id));
        await sql('DELETE FROM cart_items WHERE product=?',[id]);
        await sql('DELETE FROM cart_lines WHERE product=?',[id]);
        await sql('DELETE FROM product_identity WHERE product=?',[id]);
        if(group && group.ids.length<=2)await sql('DELETE FROM variation_groups WHERE id=?',[group.id]);
        await sql('DELETE FROM products WHERE id=?',[id]);
      }else{
        const cat=c.categories.find(item=>item.id===id);
        check(cat,'Category unavailable.');
        check(!c.categories.some(item=>item.parent===id),'Move or delete its subcategories first.');
        check(!products.some(p=>p.categoryId===id),'Move or delete products in this category first.');
        if(cat.parent)destination=categoryPath(c.categories.find(item=>item.id===cat.parent),c.categories);
        c.categories=c.categories.filter(item=>item.id!==id);
        c.homepageOrder=c.homepageOrder.filter(key=>key!==id);
        if(c.footerCategoryIds)c.footerCategoryIds=c.footerCategoryIds.filter(key=>key!==id);
        await sql('DELETE FROM cart_coupons WHERE category_id=?',[id]);
      }
      for(const slide of [...c.banners,...c.promos])if(slide.path===removedPath)slide.path=destination;
      for(const alias of Object.keys(c.redirects||{}))if(c.redirects[alias]===removedPath)delete c.redirects[alias];
    }else if(action==='delete'){
      check(['promos','banners'].includes(kind)&&c[kind].some(r=>r.id===id),'Slide unavailable.');
      c[kind]=c[kind].filter(r=>r.id!==id);
    }else{
      check(action==='save' && kind!=='homepageOrder' && fields && Object.keys(fields).every(k=>allowed[kind].includes(k)),'Invalid edited fields.');
      const mediaValues=[fields.image,fields.desktop,fields.mobile,...(Array.isArray(fields.images)?fields.images:[])];
      for(const image of new Set(mediaValues.map(v=>v?.src??v))){
        if(typeof image==='string' && image.startsWith('/api/media/')){
          check((await sql('SELECT id FROM store_media WHERE id=?',[image.slice(11)])).length,'Image was removed. Upload it again or choose another image.');
        }
      }
      if(kind==='products'){
        const old=rows.find(row=>row.id===id);
        check(id==null||old,'Product unavailable.');
        const original=old?JSON.parse(old.data):{id:Math.max(c.lastProductId??-1,rows.at(-1)?.id??-1)+1,spec:'',series:'',colors:[],featured:false,bestSeller:false};
        if(old && inventory){
          if('stock' in fields)check(inventory.stock===old.stock,'Stock changed. Reopen the product before saving stock.');
          if('sale' in fields||'mrp' in fields)check(inventory.price===old.price&&inventory.mrp===original.mrp,'Pricing changed. Reopen the product before saving prices.');
        }
        const p={...original,...fields};
        if(typeof p.model==='string')p.model=p.model.trim();
        validateItem(kind,p);
        check(text(p.sku),'Enter a unique SKU.');
        p.sku=p.sku.trim();
        check(!products.some(v=>v.id!==p.id && v.sku?.trim().toLowerCase()===p.sku.toLowerCase()),'This SKU already exists.');
        check(!products.some(v=>v.id!==p.id && v.slug===p.slug),'This product slug already exists.');
        check(c.series.some(s=>s.id===p.seriesId),'Select an existing Series.');
        check(c.categories.some(cat=>cat.parent && cat.id===p.categoryId),'Select a subcategory.');
        if(p.seriesId!==original.seriesId)delete p.boxDimensions;
        check(p.model==null || typeof p.model==='string' && p.model.length<=180,'Enter a valid model.');
        check(Array.isArray(p.colors)&&p.colors.length===1,'Choose exactly one color.');
        check(old || ['stock','mrp','sale','featured','bestSeller'].every(k=>Object.hasOwn(fields,k)),'Complete prices, stock and homepage settings.');
        check(!('sale' in fields)||Number.isSafeInteger(fields.sale),'Enter the sale price.');
        if(!('images' in fields) && !p.images && old)p.images=['/media/product-'+p.id+'.jpg'];
        check(Array.isArray(p.images)&&p.images.every(img=>media(img?.src??img)),'Enter valid gallery image paths or leave the gallery empty.');
        const priceTouched=!old||'mrp' in fields||'sale' in fields;
        const sale='sale' in fields?fields.sale:old?.price;
        const price=priceTouched?(sale??p.mrp):old.price;
        const stock='stock' in fields?fields.stock:old?.stock;
        check(Number.isSafeInteger(price)&&price>=0&&price<=10000000&&(!priceTouched||Number.isSafeInteger(p.mrp)&&p.mrp>=price&&p.mrp<=10000000),'Check regular and sale prices.');
        check(Number.isSafeInteger(stock)&&stock>=0&&stock<=100000,'Enter valid stock.');
        check(typeof p.featured==='boolean'&&typeof p.bestSeller==='boolean','Invalid homepage selection.');
        if('colors' in fields){
          check(p.colors.every(v=>v && typeof v.key==='string'&&/^[a-z0-9-]*$/.test(v.key)&&text(v.name)&&Array.isArray(v.paints)&&[1,2].includes(v.paints.length)&&v.paints.every(hex=>/^#[a-f0-9]{6}$/i.test(hex))),'Check colour names and paints.');
          p.legacyColors=[...new Map([...(original.legacyColors||[]),...(original.colors||[])].map(c=>[c.key,c])).values()];
        }
        if(!p.type)p.type='model-'+p.id;
        validatePaths(c.categories,[...products.filter(item=>item.id!==id),p]);
        if(old)products[products.findIndex(item=>item.id===id)]=p;else products.push(p);
        delete p.sale;
        if('stock' in fields)delete p.stock;
        if(priceTouched)p.price=price;
        if(!old || 'categoryId' in fields){
          const category=c.categories.find(v=>v.id===p.categoryId);
          p.category=category.id==='gear'?'Accessories':category.title;
        }
        if(old){
          const result=await sql('UPDATE products SET data=?,price=?,stock=? WHERE id=? AND price=? AND stock=? RETURNING id',[JSON.stringify(p),price,stock,id,old.price,old.stock]);
          check(result.length,'Inventory changed. Try again.');
        }else await sql('INSERT INTO products(id,data,price,stock) VALUES(?,?,?,?)',[p.id,JSON.stringify(p),price,stock]);
        await saveIdentity(sql,p,products,c);
      }else{
        const list=c[kind], old=list.find(r=>r.id===id);
        check(id==null||old,'Record unavailable.');
        const r={...(old||{id:randomUUID()}),...fields};
        validateItem(kind,r);
        if(kind==='categories')adjustedPath=resolveReservedCategorySlug(r,list,c.redirects||{});
        if(old)list[list.indexOf(old)]=r;else list.push(r);
        if(kind==='categories'){
          validatePaths(list,products);
          if(visible===true&&!c.homepageOrder.includes(r.id))c.homepageOrder.push(r.id);
          if(visible===false)c.homepageOrder=c.homepageOrder.filter(id=>id!==r.id);
        }
        if(kind==='blogs'){
          check(list.filter(b=>b.slug===r.slug).length===1,'This blog slug already exists.');
          if(old && r.image!==old.image)delete r.mobile;
        }
      }
    }
    if(action==='save' && ['categories','products'].includes(kind)){
      const redirects=c.redirects||{}, current=routes(), destinations=new Set(current.values());
      for(const [key,path] of oldRoutes){
        const next=current.get(key);
        if(path===next)continue;
        for(const alias of Object.keys(redirects))if(redirects[alias]===path)redirects[alias]=next;
        redirects[path]=next;
        for(const slide of [...c.banners,...c.promos])if(slide.path===path)slide.path=next;
      }
      for(const path of destinations)delete redirects[path];
      c.redirects=redirects;
    }
    delete c.series;delete c.groups;
    await sql('UPDATE store_content SET data=? WHERE id=1',[JSON.stringify(c)]);
    return adjustedPath?{ok:true,adjustedPath}:{ok:true};
}
export async function upload(db,{data}){
  check(typeof data==='string' && /^[A-Za-z0-9+/]+=*$/.test(data),'Invalid image.');
  const input=Buffer.from(data,'base64');
  check(input.length<=5900000,'Choose an image up to 5.9 MB.');
  return storeWebp(db.sql,await encodeWebp(input));
}
async function encodeWebp(input){
  const {default:sharp}=await import('sharp');
  let bytes;
  try{
    const options={limitInputPixels:64000000};
    const metadata=await sharp(input,options).metadata();
    const animated=metadata.pages>1 && ['gif','webp'].includes(metadata.format);
    const image=sharp(input,{...options,animated});
    if(!animated)image.autoOrient();
    bytes=await image.webp({quality:85,alphaQuality:100}).toBuffer();
  }catch{
    throw new RequestError(400,'Could not convert this image. Check the file or export it as JPEG or PNG and try again.');
  }
  return bytes;
}
async function storeWebp(sql,bytes){
  const id=createHash('sha256').update(bytes).digest('hex');
  await sql('INSERT INTO store_media(id,mime,data) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING',
    [id,'image/webp',bytes.toString('base64')]);
  return {url:'/api/media/'+id};
}
export async function serveMedia(db,id,res){
  const [row]=await db.sql('SELECT mime,data FROM store_media WHERE id=?',[id]);
  if(!row)throw new RequestError(404,'Image unavailable.');
  res.setHeader('Cache-Control','public, max-age=31536000, immutable');
  res.setHeader('Content-Type',row.mime);res.setHeader('X-Content-Type-Options','nosniff');
  res.end(Buffer.from(row.data,'base64'));
}
