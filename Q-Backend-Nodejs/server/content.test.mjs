import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {sqlite,initialize} from './database.mjs';
import {centralHandler} from './central.mjs';
import {commerce} from './commerce.mjs';
import {productReviews} from './products.mjs';

test('Q-central content edits persist, preserve PDP data and drive public catalog and checkout',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'qcms-')),file=join(dir,'test.sqlite');
  let db=await sqlite(file);
  try{
    let credentials,token;
    const origin='http://127.0.0.1:3100';
    const handler=await centralHandler(db,origin,c=>credentials=c);
    async function post(path,body,expected=200){
      const req=Object.assign(Readable.from([JSON.stringify(body)]),{method:'POST',url:'/admin/'+path,socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:3100',origin,'content-type':'application/json',authorization:'Bearer '+token}});
      const response={statusCode:200,setHeader(){},end(body){this.body=JSON.parse(body)}};
      await handler(req,response);assert.equal(response.statusCode,expected,JSON.stringify(response.body));return response.body;
    }
    token=(await post('login',credentials)).token;
    const save=(kind,id,fields,extra={})=>post('manage',{kind,id,fields,action:'save',...extra});
    let store=commerce(db),state=()=>store.storefront();
    const initial=await state(),p=initial.products[0],reviews=await productReviews(store,p);
    const imageBytes=await readFile(new URL('../../Q-Frontend-Nextjs/public/media/quesec-logo-footer.png',import.meta.url));
    const {url:image}=await post('upload',{data:imageBytes.toString('base64')});
    await store.media(image.split('/').pop(),{setHeader(){},end(bytes){assert.equal(bytes.toString('ascii',8,12),'WEBP')}});
    await save('categories',null,{title:'Touring',slug:'touring',parent:'',description:'Tour collections',image},{visible:true});
    let content=(await state()).content;
    const main=content.categories.at(-1);
    await save('categories',null,{title:'Weekend',slug:'weekend',parent:main.id,description:'',image},{visible:true});
    content=(await state()).content;
    const sub=content.categories.at(-1);
    await save('categories',main.id,{homeSlider:true});
    await save('categories',sub.id,{homeSlider:true});
    await save('categories',main.id,{homeSlider:false});
    const enabled=(await state()).content.categories.filter(c=>c.homeSlider);
    assert.deepEqual(enabled.map(c=>c.id),[sub.id]);
    await post('manage',{kind:'categories',action:'save',id:sub.id,fields:{homeSlider:'false'}},400);
    assert.deepEqual(content.homepageOrder.slice(-2),[main.id,sub.id]);
    const ids=[...content.homepageOrder].reverse();
    await post('manage',{kind:'homepageOrder',action:'order',previous:content.homepageOrder,ids});
    assert.deepEqual((await state()).content.homepageOrder,ids);
    await save('categories',main.id,{}, {visible:false});
    assert.ok(!(await state()).content.homepageOrder.includes(main.id));
    await post('manage',{kind:'categories',action:'save',id:main.id,fields:{parent:sub.id}},400);
    await post('manage',{kind:'categories',action:'save',id:sub.id,fields:{parent:sub.id}},400);
    await save('series',null,{name:'Test Series',tags:['One','Two','Three'],bullets:['Shared description'],specifications:[],faqs:[]});
    const seriesId=(await state()).content.series[0].id;
    const attributes={seriesId,sku:'TEST-1',boxDimensions:'50 x 40 x 30 cm',colors:p.colors};
    await save('products',null,{...attributes,name:'Weekend One',slug:'one',categoryId:sub.id,mrp:1500,sale:1200,stock:3,images:[image],featured:false,bestSeller:true});
    const fresh=(await state()).products.at(-1);
    assert.equal(fresh.path,'/touring/weekend/one');assert.equal(fresh.spec,'');assert.equal(fresh.price,1200);
    await save('products',fresh.id,{sale:1500});assert.equal((await state()).products.at(-1).price,1500);
    await post('manage',{kind:'products',id:fresh.id,action:'save',fields:{sale:2000}},400);
    await save('products',p.id,{seriesId,sku:'TEST-2',boxDimensions:'50 cm',name:'Updated model',slug:'updated-model',featured:false,images:[image,'/media/product-0.jpg']});
    const edited=(await state()).products[0];
    assert.equal(edited.bestSeller,true);assert.equal(edited.featured,false);
    for(const key of Object.keys(p).filter(k=>!['name','slug','path','featured','images','series'].includes(k)))assert.deepEqual(edited[key],p[key],key);
    assert.deepEqual(await productReviews(store,edited),reviews);
    assert.equal((await state()).content.redirects[p.path],edited.path);
    await save('products',p.id,{bestSeller:false});assert.equal((await state()).products[0].images[0],image);
    await save('categories',main.id,{slug:'touring-series'});
    assert.equal((await state()).products.at(-1).path,'/touring-series/weekend/one');
    const blog=initial.content.blogs[0];
    await save('blogs',blog.id,{featured:false});assert.ok((await state()).content.blogs.some(b=>b.id===blog.id&&!b.featured));
    await save('blogs',blog.id,{status:'Draft'});assert.ok(!(await state()).content.blogs.some(b=>b.id===blog.id));
    await post('manage',{kind:'blogs',action:'save',fields:{...Object.fromEntries(Object.entries(blog).filter(([k])=>!['id','mobile'].includes(k)))}},400);
    for(const kind of ['banners','promos']){
      const original=(await state()).content[kind],fields=kind==='banners'?{desktop:image,mobile:image,path:'/catalog',alt:'Latest'}:{title:'Latest',image,button:'Shop',description:'New arrivals',path:'/catalog',active:true};
      await save(kind,null,fields);const list=(await state()).content[kind],last=list.at(-1);
      await save(kind,last.id,{path:'/blog'});
      const previous=list.map(r=>r.id),order=[...previous].reverse();
      await post('manage',{kind,action:'order',previous,ids:order});
      assert.equal((await state()).content[kind][0].path,'/blog');
      if(kind==='promos'){await save(kind,last.id,{active:false});assert.equal((await state()).content.promos.length,original.length)}
      await post('manage',{kind,id:last.id,action:'delete'});
    }
    const {id:cart}=await store.session();await store.change(cart,fresh.id,1);
    const receipt=await store.checkout(cart,{name:'QA',address:'Test address',pin:'560001',requestKey:'phase2-checkout-test'});
    assert.equal(receipt.total,1500);
    for(const type of ['dirt','mountain','road','electric','city']){
      const slug=type+'-bikes';
      const result=await save('categories',null,{title:type+' bikes',slug,parent:'',description:'',image});
      assert.equal(result.adjustedPath,undefined);
      const category=(await state()).content.categories.at(-1);
      assert.equal(category.slug,slug);
      assert.equal(category.image,image);
      assert.equal(category.parent,'');
    }
    const reservedCategory={title:'Catalog',slug:'catalog',parent:'',description:'',image};
    assert.equal((await save('categories',null,reservedCategory)).adjustedPath,'/category-catalog');
    const saved=(await state()).content.categories.at(-1);
    assert.equal(saved.image,image);
    assert.equal(saved.title,reservedCategory.title);
    assert.equal(saved.slug,'category-catalog');
    await save('categories',saved.id,{slug:'off-road'});
    assert.equal((await save('categories',null,reservedCategory)).adjustedPath,'/category-catalog-2');
    assert.equal((await save('categories',null,reservedCategory)).adjustedPath,'/category-catalog-3');
    const nested=await save('categories',null,{...reservedCategory,parent:saved.id});
    assert.equal(nested.adjustedPath,undefined);
    const nestedCategory=(await state()).content.categories.at(-1);
    assert.equal(nestedCategory.slug,'catalog');
    assert.equal((await save('categories',nestedCategory.id,{parent:''})).adjustedPath,'/category-catalog-4');
    assert.equal((await state()).content.redirects['/off-road/catalog'],'/category-catalog-4');
    await db.close();db=await sqlite(file);await initialize(db);store=commerce(db);
    const persisted=await state();
    assert.equal(persisted.products.at(-1).stock,2);
    assert.equal(persisted.products[0].name,'Updated model');assert.equal(persisted.products[0].images[0],image);
    assert.equal(persisted.content.homepageOrder[0],sub.id);assert.equal(persisted.content.blogs.length,initial.content.blogs.length-1);
  }finally{await db.close();await rm(dir,{recursive:true,force:true})}
});
