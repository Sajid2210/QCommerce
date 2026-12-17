import test from 'node:test';
import assert from 'node:assert/strict';
import {initialize,sqlite} from './database.mjs';
import {mutate,importProducts} from './content.mjs';
import {commerce} from './commerce.mjs';

test('bulk product creation rolls back invalid rows and keeps both paint codes',async()=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    await mutate(db,{kind:'series',action:'save',fields:{name:'Bulk series',tags:['One','Two','Three'],boxDimensions:'90*18*68',bullets:['First','Second'],specifications:[{name:'Frame',value:'Steel'}],faqs:[]}});
    const shop=commerce(db),before=await shop.storefront(true);
    const fields={name:'Bulk bike',slug:'bulk-bike',sku:'BULK-1',seriesId:before.content.series[0].id,categoryId:'mountain',
      colors:[{name:'White and blue',key:'white-and-blue',paints:['#FFFFFF','#0000FF']}],images:['/media/product-0.jpg'],
      mrp:1000,sale:900,stock:4,featured:false,bestSeller:false};
    const first={row:2,fields};
    await assert.rejects(importProducts(db,[first,{row:5,fields}]),/Row 5: This SKU already exists/);
    assert.equal((await shop.storefront(true)).products.length,before.products.length);
    const single={row:5,fields:{...fields,images:[],slug:'bulk-single',sku:'BULK-2',colors:[{name:'Black',key:'black',paints:['#000000']}]}};
    assert.deepEqual(await importProducts(db,[first,single]),{count:2});
    const after=await shop.storefront(true);
    assert.ok(after.products.slice(-2).every(p=>p.boxDimensions==='90 × 18 × 68 cm'));
    assert.deepEqual(after.products.find(p=>p.sku===single.fields.sku).images,[]);
    for(const entry of [first,single])assert.deepEqual(after.products.find(p=>p.sku===entry.fields.sku).colors,entry.fields.colors);
  }finally{await db.close()}
});
