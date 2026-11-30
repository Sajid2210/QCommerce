import sharp from 'sharp';
import test from 'node:test';
import assert from 'node:assert/strict';
import {sqlite,initialize} from './database.mjs';
import {listImages,conversionQueue,convertSiteImage} from './media-manager.mjs';
import {upload} from './content.mjs';

test('image library includes legacy storefront photos even before the first database upload',async()=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const initial=await listImages(db);
    for(const [filename,product] of [['product-0.jpg','Ridgeway 29'],['product-1.jpg','Veloce R1']]){
      const photo=initial.find(i=>i.url==='/media/'+filename);
      assert.equal(photo.source,'bundled');
      assert.ok(photo.uses.includes(product));
    }
    const png=await sharp({create:{width:2,height:3,channels:4,background:'#ff008080'}}).png().toBuffer();
    const image=await upload(db,{data:png.toString('base64')});
    const mixed=await listImages(db);
    assert.equal(mixed.length,initial.length+1);
    assert.equal(mixed.find(i=>i.url===image.url).source,'upload');
  }finally{await db.close()}
});

test('bulk WebP conversion replaces active assets, preserves shared references and skips completed work',async()=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const id='a'.repeat(64),url='/api/media/'+id;
    const png=await sharp({create:{width:3,height:2,channels:4,background:'#1238'}}).png().toBuffer();
    await db.sql('INSERT INTO store_media(id,mime,data) VALUES(?,?,?)',[id,'image/png',png.toString('base64')]);
    const read=async()=>JSON.parse((await db.sql('SELECT data FROM store_content WHERE id=1'))[0].data);
    const content=await read();
    content.logos={footerDesktop:url,footerMobile:url};
    content.promos[0].image=url;
    await db.sql('UPDATE store_content SET data=? WHERE id=1',[JSON.stringify(content)]);
    const queue=await conversionQueue(db);
    assert.equal(queue.filter(path=>path===url).length,1);
    assert.ok(queue.includes('/media/product-0.jpg'));
    assert.ok(!queue.includes('/media/whatsapp.svg'));
    for(const path of queue)assert.equal((await convertSiteImage(db,path)).converted,true);
    assert.deepEqual(await conversionQueue(db),[]);
    assert.equal((await convertSiteImage(db,url)).converted,false);
    const updated=await read();
    assert.deepEqual(updated.logos,content.logos);
    for(const family of ['categories','promos','blogs','banners']){
      for(const item of updated[family])for(const field of ['image','desktop','mobile']){
        if(item[field])assert.match(item[field],/^\/api\/media\/[a-f0-9]{64}$/);
      }
    }
    for(const row of await db.sql('SELECT id,data FROM products')){
      assert.match(JSON.parse(row.data).images[0],/^\/api\/media\//);
    }
    const [saved]=await db.sql('SELECT mime,data FROM store_media WHERE id=?',[id]);
    assert.equal(saved.mime,'image/webp');
    assert.equal((await sharp(Buffer.from(saved.data,'base64')).metadata()).format,'webp');
  }finally{await db.close()}
});
