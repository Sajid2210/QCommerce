import sharp from 'sharp';
import test from 'node:test';
import assert from 'node:assert/strict';
import {sqlite,initialize} from './database.mjs';
import {listImages} from './media-manager.mjs';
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
