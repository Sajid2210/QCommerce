import {readdir} from 'node:fs/promises';
import sharp from 'sharp';
import test from 'node:test';
import assert from 'node:assert/strict';
import {sqlite,initialize} from './database.mjs';
import {deleteImage,listImages} from './media-manager.mjs';
import {upload,setLogo,defaultLogos} from './content.mjs';

test('image library includes legacy storefront photos even before the first database upload',async()=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const initial=await listImages(db);
    const files=await readdir(new URL('../../Q-Frontend-Nextjs/public/media/',import.meta.url));
    assert.ok(initial.some(i=>i.url==='/media/quesec-logo-footer.png' && i.source==='bundled'));
    for(const [filename,product] of [['product-0.jpg','Ridgeway 29'],['product-1.jpg','Veloce R1']]){
      const photo=initial.find(i=>i.url==='/media/'+filename);
      if(!files.includes(filename)){assert.equal(photo,undefined);continue}
      assert.equal(photo.source,'bundled');
      assert.ok(photo.uses.includes(product));
    }
    const png=await sharp({create:{width:2,height:3,channels:4,background:'#ff008080'}}).png().toBuffer();
    const image=await upload(db,{data:png.toString('base64')});
    const mixed=await listImages(db);
    assert.equal(mixed.length,initial.length+1);
    assert.equal(mixed.find(i=>i.url===image.url).source,'upload');
    const id=image.url.split('/').pop();
    const [row]=await db.sql('SELECT data FROM store_content WHERE id=1');
    for(const slot of ['footerDesktop','footerMobile']){
      assert.deepEqual(await setLogo(db,{slot,previous:defaultLogos[slot],url:image.url}),{url:image.url});
    }
    assert.equal((await listImages(db)).length,mixed.length);
    await assert.rejects(deleteImage(db,id,true),{status:409});
    await db.sql('UPDATE store_content SET data=? WHERE id=1',[row.data]);
    await deleteImage(db,id,true);
    assert.equal((await db.sql('SELECT id FROM store_media WHERE id=?',[id])).length,0);
  }finally{await db.close()}
});
