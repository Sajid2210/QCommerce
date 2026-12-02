import test from 'node:test';
import assert from 'node:assert/strict';
import {initialize, sqlite} from './database.mjs';
import {commerce} from './commerce.mjs';
import {adTargets, createPausedAd} from './meta-ads.mjs';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';

function testJpeg() {
  return sharp({create:{width:8,height:8,channels:3,background:'#ffffff'}}).jpeg().toBuffer();
}

async function seedAdImages(db) {
  const imageId = 'a'.repeat(64);
  const image = '/api/media/' + imageId;
  await db.sql('INSERT INTO store_media(id,mime,data) VALUES(?,?,?)',[imageId,'image/jpeg',(await testJpeg()).toString('base64')]);
  const [product] = await db.sql('SELECT id,data FROM products WHERE stock>0 ORDER BY id LIMIT 1');
  await db.sql('UPDATE products SET data=? WHERE id=?',[JSON.stringify({...JSON.parse(product.data),images:[image]}),product.id]);
  const [row] = await db.sql('SELECT data FROM store_content WHERE id=1');
  const content = JSON.parse(row.data);
  content.categories[0].image = image;
  await db.sql('UPDATE store_content SET data=? WHERE id=1',[JSON.stringify(content)]);
  return image;
}

test('product and category sales ads use the selected destination and stay paused across retries', async () => {
  Object.assign(process.env, {META_AD_ACCOUNT_ID:'100', META_ADS_ACCESS_TOKEN:'test-token', META_PIXEL_ID:'200', META_PAGE_ID:'300'});
  const db = await sqlite(':memory:');
  try {
    await initialize(db);
    const shop = commerce(db);
    const image = await seedAdImages(db);
    const targets = await adTargets(shop);
    for (const prefix of ['product:', 'category:']) {
      const target = targets.find(row => row.key.startsWith(prefix) && row.image.endsWith(image));
      const form = {target:target.key, name:'Test',message:'Shop bikes',budget:300,key:randomUUID()};
      const calls = [];
      const request = async (url,options) => {
        if (!options.method) return Response.json({currency:'INR'});
        calls.push(Object.fromEntries(options.body));
        if (url.endsWith('/adimages')) {
          assert.equal(Buffer.from(calls.at(-1).bytes,'base64').readUInt16BE(),0xffd8);
          return Response.json({images:{bytes:{hash:'b'.repeat(32)}}});
        }
        return Response.json({id:String(calls.length)});
      };
      const result = await createPausedAd(db,shop,form,request);
      assert.equal(result.state,'Paused');
      const [,campaign,set,creative,ad] = calls;
      assert.deepEqual([campaign.status,set.status,ad.status],['PAUSED','PAUSED','PAUSED']);
      assert.equal(JSON.parse(creative.object_story_spec).link_data.image_hash,'b'.repeat(32));
      assert.equal(set.daily_budget,'30000');
      assert.equal(JSON.parse(creative.object_story_spec).link_data.link,target.link);
      assert.equal(JSON.parse(set.promoted_object).custom_event_type,'PURCHASE');
      await createPausedAd(db,shop,form,request);
      assert.equal(calls.length,5);
      const partial = {...form,key:randomUUID()};
      let posts = 0;
      const failSet = (url,options) => {
        if (options.method && ++posts === 3) return Response.json({error:{message:'Budget rejected'}},{status:400});
        return request(url,options);
      };
      await assert.rejects(createPausedAd(db,shop,partial,failSet),/Budget rejected/);
      await assert.rejects(createPausedAd(db,shop,partial,failSet),/already exists/);
      assert.equal(posts,3);
      const [row] = await db.sql('SELECT * FROM central_ads WHERE id=?',[partial.key]);
      assert.ok(row.campaign);
      assert.equal(row.state,'Needs review');
    }
  } finally { await db.close(); }
});

test('three-stage funnel enforces audience exclusions, age floor and per-stage budget for mixed media', async () => {
  const {saveAudience} = await import('./meta-ads.mjs');
  Object.assign(process.env,{META_AD_ACCOUNT_ID:'100',META_ADS_ACCESS_TOKEN:'test',META_PIXEL_ID:'200',META_PAGE_ID:'300'});
  const db = await sqlite(':memory:');
  try {
    await initialize(db);
    const shop = commerce(db);
    const image = await seedAdImages(db);
    const target = (await adTargets(shop)).find(t=>t.key.startsWith('product:') && t.image.endsWith(image));
    const stages = ['discover','view','cart'].map(stage=>({stage,budget:100,message:'Visit the store',media:[
      {type:'image',id:'a'.repeat(32)},{type:'video',id:'1234'}]}));
    const input = {key:randomUUID(),target:target.key,name:'Sales funnel',stages};
    const posts = [];
    let ready = false;
    async function meta(url,options) {
      if (url.includes('/customaudiences?')) return Response.json({data:['101','102','103'].map(id=>({id,name:id}))});
      if (!options.method) return Response.json(url.endsWith('fields=status')?{status:{video_status:ready?'ready':'processing'}}:{currency:'INR'});
      const edge = new URL(url).pathname.split('/').pop();
      posts.push({edge,params:Object.fromEntries(options.body)});
      return Response.json(edge==='adimages'?{images:{uploaded:{hash:'b'.repeat(32)}}}:{id:String(posts.length)});
    }
    await assert.rejects(createPausedAd(db,shop,input,meta),/Link the stage/);
    const preset = {category:target.category,view:'101',cart:'102',purchase:'103'};
    await assert.rejects(saveAudience(db,shop,{...preset,view:'121321'},meta),/Category viewers audience is unavailable/);
    await db.sql('INSERT INTO central_ad_presets(category,data) VALUES(?,?)',[target.category,JSON.stringify({...preset,purchase:'13213'})]);
    await assert.rejects(createPausedAd(db,shop,input,meta),/Purchasers audience is unavailable/);
    assert.equal(posts.length,0);
    await saveAudience(db,shop,preset,meta);
    await assert.rejects(createPausedAd(db,shop,input,meta),/processing/);
    assert.equal(posts.length,0);
    ready=true;
    await createPausedAd(db,shop,input,meta);
    const sets=posts.filter(p=>p.edge==='adsets');
    assert.deepEqual(sets.map(p=>p.params.daily_budget),['10000','10000','10000']);
    const targeting=sets.map(p=>JSON.parse(p.params.targeting));
    assert.ok(targeting.every(t=>t.age_min===25));
    assert.deepEqual(targeting.map(t=>t.excluded_custom_audiences.map(a=>a.id)),[['101','102','103'],['102','103'],['103']]);
    assert.deepEqual(targeting.slice(1).map(t=>t.custom_audiences[0].id),['101','102']);
    const creatives=posts.filter(p=>p.edge==='adcreatives').map(p=>JSON.parse(p.params.object_story_spec));
    assert.equal(creatives.filter(p=>p.video_data?.video_id==='1234').length,3);
    assert.equal(creatives.filter(p=>p.link_data?.image_hash==='a'.repeat(32)).length,3);
    assert.equal(posts.filter(p=>p.edge==='ads' && p.params.status==='PAUSED').length,6);
    await createPausedAd(db,shop,input,meta);
    assert.equal(posts.filter(p=>p.edge==='campaigns').length,1);
  } finally {await db.close();}
});

test('media uploader forwards a JPEG or MP4 to the matching Meta endpoint', async()=>{
  const {uploadAdMedia} = await import('./meta-ads.mjs');
  const {Readable} = await import('node:stream');
  const jpeg=await testJpeg();
  for(const [mime,bytes,edge] of [['image/jpeg',jpeg,'adimages'],['video/mp4',Buffer.from('0000ftypisom'),'advideos']]){
    const incoming=Object.assign(Readable.from([bytes]),{headers:{'content-type':mime}});
    const result=await uploadAdMedia(incoming,async(url,options)=>{
      assert.ok(url.endsWith('/'+edge));
      if(edge==='advideos'){
        assert.deepEqual(Buffer.from(await options.body.get('source').arrayBuffer()),bytes);
        return Response.json({id:'42'});
      }
      assert.ok(options.body.get('bytes').length>0);
      return Response.json({images:{file:{hash:'c'.repeat(32)}}});
    });
    assert.equal(result.type,edge==='advideos'?'video':'image');
  }
});
