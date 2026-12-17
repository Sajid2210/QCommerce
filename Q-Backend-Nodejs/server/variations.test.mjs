import test from 'node:test';
import assert from 'node:assert/strict';
import {initialize,sqlite} from './database.mjs';
import {mutate} from './content.mjs';
import {commerce} from './commerce.mjs';
import {variationChoices} from '../../Q-Frontend-Nextjs/lib/variations.mjs';
import {photo,searchProducts} from '../../Q-Frontend-Nextjs/lib/catalog.mjs';

test('series migrate matching box sizes, retain different sizes and persist benefit changes',async()=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const shop=commerce(db);
    const base={name:'Trail',tags:['One','Two','Three'],bullets:[],specifications:[],faqs:[]};
    for(const id of ['shared','mixed']){
      await db.sql('INSERT INTO catalog_series(id,data) VALUES(?,?)',[id,JSON.stringify({...base,name:id})]);
    }
    const sizes=['120 x 19 x 73 cm','120*19*73','130 × 21 × 80 cm','137*18*68'];
    const rows=await db.sql('SELECT id,data FROM products ORDER BY id LIMIT 4');
    const unassigned={...JSON.parse(rows[0].data),boxDimensions:'99*20*70'};
    delete unassigned.seriesId;
    await db.sql('UPDATE products SET data=? WHERE id=?',[JSON.stringify(unassigned),rows[0].id]);
    assert.equal((await shop.products())[0].boxDimensions,'99 × 20 × 70 cm');
    for(const [i,row] of rows.entries()){
      const product={...JSON.parse(row.data),seriesId:i<2?'shared':'mixed',boxDimensions:sizes[i]};
      await db.sql('UPDATE products SET data=? WHERE id=?',[JSON.stringify(product),row.id]);
    }
    await db.sql("DELETE FROM store_migrations WHERE name='series-box-dimensions'");
    await initialize(db);
    const sizeList=async()=>(await shop.products()).slice(0,4).map(p=>p.boxDimensions);
    assert.equal((await shop.content()).series.find(s=>s.id==='shared').boxDimensions,'120 × 19 × 73 cm');
    assert.deepEqual(await sizeList(),['120 × 19 × 73 cm','120 × 19 × 73 cm','130 × 21 × 80 cm','137 × 18 × 68 cm']);
    const save=fields=>mutate(db,{kind:'series',id:'mixed',action:'save',fields:{...base,...fields}});
    for(const fields of [{warranty:1},{freeShipping:'false'},{emiAvailable:1},{boxDimensions:'20 in'},{boxDimensions:'12 x -1 x 0'}])
      await assert.rejects(save(fields),{status:400});
    await save({warranty:' 2 Years ',freeShipping:true,emiAvailable:true});
    assert.deepEqual((await sizeList()).slice(2),['130 × 21 × 80 cm','137 × 18 × 68 cm']);
    await save({boxDimensions:'132.5 cm x 20 cm x 75 CM'});
    await initialize(db);
    const mixed=(await shop.content()).series.find(s=>s.id==='mixed');
    assert.deepEqual([mixed.warranty,mixed.freeShipping,mixed.emiAvailable],['2 Years',true,true]);
    assert.deepEqual((await sizeList()).slice(2),['132.5 × 20 × 75 cm','132.5 × 20 × 75 cm']);
    await save({boxDimensions:'',warranty:'  ',freeShipping:false,emiAvailable:false});
    const updated=await shop.storefront();
    assert.equal(updated.content.series.find(s=>s.id==='mixed').warranty,'');
    assert.ok(updated.products.slice(2,4).every(p=>p.emiAvailable===false&&p.boxDimensions===''));
  }finally{await db.close()}
});

test('completed products, ordered series content and SKU groups share a transactional catalog',async()=>{
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const shop=commerce(db),state=()=>shop.storefront();
    const save=(kind,fields,id)=>mutate(db,{kind,action:'save',fields,id});
    const remove=(kind,id)=>mutate(db,{kind,id,action:'delete'});
    const series={name:'Test',tags:['One','Two','Three'],bullets:['First','Second'],specifications:[{name:'Frame',value:'Steel'},{name:'Wheels',value:'29'}],faqs:[{question:'Q?',answer:'A'}]};
    for(const tags of [undefined,['One','Two'],['One','Two',' '],['1','2','3','4']])
      await assert.rejects(save('series',{...series,tags}),/three/);
    await save('series',series);
    const seriesId=(await state()).content.series[0].id;
    const colors=name=>[{key:name.toLowerCase(),name,paints:['#333333']}];
    const base={name:'Bike',slug:'test-bike',sku:'TEST-A',seriesId,colors:colors('Black'),categoryId:'mountain',mrp:100,sale:100,stock:5,images:['/media/product-0.jpg','/media/product-1.jpg'],bestSeller:false,featured:true};
    for(const field of Object.keys(base)){
      const partial={...base};delete partial[field];
      await assert.rejects(save('products',partial),{status:400},field);
    }
    for(const fields of [{mrp:-1},{sale:-1},{stock:1.5},{stock:null},{stock:-1},{sale:null},{colors:[]},{colors:[...base.colors,...colors('Red')]},{seriesId:'missing'},{categoryId:'bikes'}])
      await assert.rejects(save('products',{...base,...fields}),{status:400});
    for(const [suffix,color] of [['a','Black'],['b','Red'],['c','Black']]){
      await save('products',{...base,sku:'Test-'+suffix,slug:'sku-'+suffix,colors:colors(color)});
    }
    const [a,b,c]=(await state()).products.slice(-3);
    const edit=(p,fields)=>save('products',fields,p.id);
    await assert.rejects(edit(b,{sku:' TEST-A '}),/SKU/);
    await assert.rejects(edit(b,{slug:a.slug}),/slug/);
    await assert.rejects(remove('series',seriesId),/Reassign/);
    await save('series',{...series,name:'Renamed',specifications:series.specifications.toReversed(),faqs:[]},seriesId);
    const updated=await state();
    assert.ok(updated.products.slice(-3).every(p=>p.series==='Renamed'&&p.seriesId===seriesId));
    assert.equal(updated.content.series[0].specifications[0].name,'Wheels');
    assert.deepEqual(updated.content.series[0].faqs,[]);
    const create=(mode,ids)=>save('groups',{name:'Set',mode,ids});
    const ids=[a.id,b.id];
    await assert.rejects(create('model',ids),/model/);
    await assert.rejects(create('color_model',ids),/model/);
    await assert.rejects(create('color',[a.id,c.id]),/Duplicate/);
    await create('color',ids);
    const group=(await state()).content.groups[0],groupId=group.id;
    const manage=(mode,ids)=>save('groups',{name:'Renamed group',mode,ids},groupId);
    await assert.rejects(create('color',[b.id]),/already belongs to Set/);
    await assert.rejects(edit(b,{colors:colors('Black')}),/conflicts/);
    await edit(a,{model:'27.5T',sku:'NEW-SKU',sale:0,images:base.images.toReversed()});
    await edit(b,{model:'27.5T'});await edit(c,{model:'29T'});
    await assert.rejects(manage('model',ids),/Duplicate/);
    await manage('model',[a.id,c.id]);
    const choices=async()=>{
      const {products,content}=await state();
      return variationChoices(products.find(p=>p.id===a.id),content.groups[0],products);
    };
    assert.equal((await choices()).models.length,2);assert.equal((await choices()).colors.length,0);
    await manage('color_model',[...ids,c.id]);
    await assert.rejects(edit(c,{model:'27.5t'}),/conflicts/);
    await assert.rejects(edit(c,{model:''}),/model/);
    const options=await choices();
    assert.deepEqual(options.colors.map(p=>p.path),[a.path,b.path]);
    assert.equal(options.models[1].path,c.path);
    assert.deepEqual(variationChoices(options.models[1],{mode:'color_model',ids:[...ids,c.id]},(await state()).products).colors.map(p=>p.id),[c.id]);
    await edit(b,{stock:0});assert.equal((await choices()).colors.length,1);
    await edit(b,{stock:3});assert.equal((await choices()).colors.length,2);
    await edit(a,{stock:0});await edit(b,{stock:0});await edit(c,{stock:0});
    assert.deepEqual(await choices(),{models:[],colors:[]});
    assert.equal((await state()).content.groups[0].ids.length,3);
    await manage('color_model',[a.id,c.id]);await remove('groups',groupId);
    const final=await state(),product=final.products.find(p=>p.id===a.id);
    assert.equal(final.content.groups.length,0);assert.equal(final.products.length,updated.products.length);
    assert.equal(product.price,0);assert.equal(product.stock,0);assert.equal(product.sku,'NEW-SKU');
    assert.deepEqual(product.images,base.images.toReversed());assert.equal(photo(product),base.images[1]);
    assert.equal(searchProducts(final.products,'new sku')[0].path,a.path);
    await save('series',{...series,name:'Unused'});await remove('series',(await state()).content.series.find(s=>s.name==='Unused').id);
  }finally{await db.close()}
});
