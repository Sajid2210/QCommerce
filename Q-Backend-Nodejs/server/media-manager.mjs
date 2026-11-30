import {readdir,readFile} from 'node:fs/promises';
import {RequestError} from './commerce.mjs';

import {defaultLogos,encodeWebp,storeWebp} from './content.mjs';

const mediaPrefix='/api/media/';
const storefrontImageFields={categories:['image'],blogs:['image','mobile'],banners:['desktop','mobile'],promos:['image']};
const placeholder='/media/quesec-logo-desktop.png';
const imagePath=image=>typeof image==='string'?image:image?.src;

const publicFolders=['media','payments'];
const imageTypes={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',svg:'image/svg+xml'};

export function bundledImageType(path){
  const match=/^\/(media|payments)\/[\w-]+\.(jpg|jpeg|png|webp|svg)$/i.exec(path);
  return match && imageTypes[match[2].toLowerCase()];
}

async function bundledImages(){
  const images=[];
  for(const folder of publicFolders){
    const directory=new URL('../../Q-Frontend-Nextjs/public/'+folder+'/',import.meta.url);
    for(const file of await readdir(directory,{withFileTypes:true})){
      const url='/'+folder+'/'+file.name;
      const mime=bundledImageType(url);
      if(file.isFile() && mime)images.push({url,mime,name:file.name,source:'bundled'});
    }
  }
  return images.sort((a,b)=>a.url.localeCompare(b.url));
}

export async function listImages(db){
  const images=await db.sql('SELECT id,mime FROM store_media ORDER BY id');
  const entries=[...images.map(image=>({...image,url:mediaPrefix+image.id,name:image.id.slice(0,10),source:'upload'})),...await bundledImages()];
  const uses=new Map(entries.map(image=>[image.url,new Set()]));
  for(const row of await db.sql('SELECT data FROM products')){
    const p=JSON.parse(row.data);
    const gallery=p.images??['/media/product-'+p.id+'.jpg'];
    for(const image of gallery.length?gallery:[placeholder])uses.get(imagePath(image))?.add(p.name);
  }
  const [row]=await db.sql('SELECT data FROM store_content WHERE id=1');
  const content=JSON.parse(row.data);
  for(const [slot,url] of Object.entries({...defaultLogos,...content.logos})){
    uses.get(url)?.add(slot.replace(/(Mobile|Desktop)/,' $1')+' logo');
  }
  for(const [kind,fields] of Object.entries(storefrontImageFields)){
    for(const item of content[kind]||[])for(const field of fields)uses.get(item[field])?.add(item.title||item.alt||item.description||kind);
  }
  return entries.map(image=>({...image,uses:[...uses.get(image.url)]}));
}

export async function deleteImage(db,id){
  if(typeof id!=='string'||!/^([a-f0-9]{64})$/.test(id))throw new RequestError(400,'Select a stored image.');
  return db.transaction(async sql=>{
    await sql('UPDATE store_content SET id=id WHERE id=1');
    const removed=await sql('DELETE FROM store_media WHERE id=? RETURNING id',[id]);
    if(!removed.length)throw new RequestError(404,'Image already removed.');
    const path=mediaPrefix+id;
    for(const row of await sql('SELECT id,data FROM products WHERE data LIKE ?',['%'+path+'%'])){
      const p=JSON.parse(row.data);
      if(!p.images?.some(image=>imagePath(image)===path))continue;
      p.images=p.images.filter(image=>imagePath(image)!==path);
      await sql('UPDATE products SET data=? WHERE id=?',[JSON.stringify(p),row.id]);
    }
    const [row]=await sql('SELECT data FROM store_content WHERE id=1');
    const content=JSON.parse(row.data);
    let changed=false;
    for(const [slot,url] of Object.entries(content.logos||{})){
      if(url===path){content.logos[slot]=null;changed=true}
    }
    for(const [kind,fields] of Object.entries(storefrontImageFields)){
      for(const item of content[kind]||[])for(const field of fields){
        if(item[field]===path){item[field]=placeholder;changed=true}
      }
    }
    if(changed)await sql('UPDATE store_content SET data=? WHERE id=1',[JSON.stringify(content)]);
    return {ok:true};
  });
}

async function siteImageReferences(sql){
  const [row]=await sql('SELECT data FROM store_content WHERE id=1');
  const content=JSON.parse(row.data);
  const references=new Map();
  function add(url,replace){
    if(!url)return;
    if(!references.has(url))references.set(url,[]);
    references.get(url).push(replace);
  }
  for(const [kind,fields] of Object.entries(storefrontImageFields)){
    for(const item of content[kind]||[])for(const field of fields){
      add(item[field],url=>{item[field]=url});
    }
  }
  for(const slot of ['footerDesktop','footerMobile']){
    const logos={...defaultLogos,...content.logos};
    add(logos[slot],url=>{content.logos={...content.logos,[slot]:url}});
  }
  const changedProducts=new Map();
  for(const row of await sql('SELECT id,data FROM products')){
    const product=JSON.parse(row.data);
    const images=product.images??['/media/product-'+row.id+'.jpg'];
    images.forEach((image,index)=>add(imagePath(image),url=>{
      product.images??=images;
      product.images[index]=typeof image==='string'?url:{...image,src:url};
      changedProducts.set(row.id,product);
    }));
  }
  return {references,content,changedProducts};
}

export async function conversionQueue(db){
  const {references}=await siteImageReferences(db.sql);
  const mime=new Map((await db.sql('SELECT id,mime FROM store_media')).map(row=>[mediaPrefix+row.id,row.mime]));
  return [...references.keys()].filter(url=>(mime.get(url)||bundledImageType(url))!=='image/webp');
}

export async function convertSiteImage(db,url){
  if(typeof url!=='string')throw new RequestError(400,'Choose a site image.');
  const id=/^\/api\/media\/([a-f0-9]{64})$/.exec(url)?.[1];
  const bundled=url.startsWith('/media/') && bundledImageType(url);
  if(!id && !bundled)throw new RequestError(400,'Unsupported image location.');
  return db.transaction(async sql=>{
    await sql('UPDATE store_content SET id=id WHERE id=1');
    const {references,content,changedProducts}=await siteImageReferences(sql);
    const uses=references.get(url);
    if(!uses || bundled==='image/webp')return {converted:false};
    if(id){
      const [row]=await sql('SELECT mime,data FROM store_media WHERE id=?',[id]);
      if(!row)throw new RequestError(404,'Original image is missing.');
      if(row.mime==='image/webp')return {converted:false};
      const bytes=await encodeWebp(Buffer.from(row.data,'base64'));
      // Preserve every existing link while replacing the original bytes.
      await sql('UPDATE store_media SET mime=?,data=? WHERE id=?',['image/webp',bytes.toString('base64'),id]);
    }else{
      const file=new URL('../../Q-Frontend-Nextjs/public'+url,import.meta.url);
      const replacement=await storeWebp(sql,await encodeWebp(await readFile(file)));
      for(const replace of uses)replace(replacement.url);
      for(const [id,product] of changedProducts){
        await sql('UPDATE products SET data=? WHERE id=?',[JSON.stringify(product),id]);
      }
      await sql('UPDATE store_content SET data=? WHERE id=1',[JSON.stringify(content)]);
    }
    return {converted:true};
  });
}
