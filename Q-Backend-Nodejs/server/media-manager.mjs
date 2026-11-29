import {RequestError} from './commerce.mjs';

const mediaPrefix='/api/media/';
const storefrontImageFields={categories:['image'],blogs:['image','mobile'],banners:['desktop','mobile'],promos:['image']};
const placeholder='/media/quesec-logo-desktop.png';
const imagePath=image=>typeof image==='string'?image:image?.src;

export async function listImages(db){
  const images=await db.sql('SELECT id,mime FROM store_media ORDER BY id');
  const uses=new Map(images.map(image=>[mediaPrefix+image.id,new Set()]));
  for(const row of await db.sql('SELECT data FROM products')){
    const p=JSON.parse(row.data);
    for(const image of p.images||[])uses.get(imagePath(image))?.add(p.name);
  }
  const [row]=await db.sql('SELECT data FROM store_content WHERE id=1');
  const content=JSON.parse(row.data);
  for(const [kind,fields] of Object.entries(storefrontImageFields)){
    for(const item of content[kind]||[])for(const field of fields)uses.get(item[field])?.add(item.title||item.alt||item.description||kind);
  }
  return images.map(image=>({...image,uses:[...uses.get(mediaPrefix+image.id)]}));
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
    for(const [kind,fields] of Object.entries(storefrontImageFields)){
      for(const item of content[kind]||[])for(const field of fields){
        if(item[field]===path){item[field]=placeholder;changed=true}
      }
    }
    if(changed)await sql('UPDATE store_content SET data=? WHERE id=1',[JSON.stringify(content)]);
    return {ok:true};
  });
}
