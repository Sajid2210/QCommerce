import sharp from 'sharp';
import test from 'node:test';
import assert from 'node:assert/strict';
import {initialize,sqlite} from './database.mjs';
import {importDriveImage} from './drive-images.mjs';

test('Drive imports store image bytes and reject unavailable, invalid or oversized images',async()=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const link='https://drive.google.com/file/d/test_id/view?resourcekey=abc';
    const png=await sharp({create:{width:2,height:3,channels:4,background:'#ff008080'}}).png().toBuffer();
    const result=await importDriveImage(db,link,async url=>{
      assert.equal(url.hostname,'drive.usercontent.google.com');
      assert.equal(url.searchParams.get('resourcekey'),'abc');
      assert.equal(url.searchParams.get('id'),'test_id');
      return new Response(png);
    });
    const [media]=await db.sql('SELECT mime,data FROM store_media WHERE id=?',[result.url.split('/').pop()]);
    assert.equal(media.mime,'image/webp');
    const decoded=await sharp(Buffer.from(media.data,'base64')).metadata();
    assert.deepEqual([decoded.format,decoded.width,decoded.height,decoded.hasAlpha],['webp',2,3,true]);
    for(const response of [new Response('login',{headers:{'Content-Type':'text/html'}}),new Response('too large',{headers:{'Content-Length':'6000000'}}),new Response('not an image'),Response.redirect('https://example.org')]){
      await assert.rejects(importDriveImage(db,link,async()=>response),{status:400});
    }
    await assert.rejects(importDriveImage(db,'https://drive.google.com/drive/folders/abc',()=>assert.fail()),/individual/);
  }finally{await db.close()}
});
