import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {execFileSync} from 'node:child_process';
import {centralHandler} from './central.mjs';
import {commerce} from './commerce.mjs';
import {initialize,sqlite} from './database.mjs';
import {mutate} from './content.mjs';

async function catalog(db){
  await initialize(db);
  await mutate(db,{kind:'series',action:'save',fields:{name:'Test series',tags:['One','Two','Three'],
    boxDimensions:'90*18*68',bullets:['First','Second'],specifications:[{name:'Frame',value:'Steel'}],faqs:[]}});
  const shop=commerce(db),{content}=await shop.storefront(true);
  for(const sku of ['BIKE-1','00042']){
    await mutate(db,{kind:'products',action:'save',fields:{name:'Test '+sku,slug:'bike-'+sku.toLowerCase(),
      sku,seriesId:content.series[0].id,categoryId:'mountain',images:[],mrp:1000,sale:900,stock:1,
      colors:[{name:'Black',key:'black',paints:['#000000']}],featured:false,bestSeller:false}});
  }
  return shop;
}

test('bulk reviews validate all rows, preserve half stars and skip repeat imports',async t=>{
  const db=await sqlite(':memory:');t.after(()=>db.close());
  const shop=await catalog(db);
  const product=(await shop.products()).find(p=>p.sku==='BIKE-1').id;
  const valid=[' bike-1 ','Asha','3.5','Title','Text'];
  const rejected=['','0','0.5','-1','3.25','3.5001','4.9','5.5','6','not a number','0x4','2e0'];
  for(const rating of rejected){
    await assert.rejects(shop.importReviews([[2,valid],[7,['BIKE-1','Name',rating,'Title','Text']]]),/Row 7: .*rating/);
  }
  for(const [field,value] of [[0,''],[0,'unknown'],[1,' '],[1,'a'.repeat(81)],[3,''],[3,'a'.repeat(121)],[4,''],[4,'a'.repeat(2001)]]){
    await assert.rejects(shop.importReviews([[2,valid],[8,valid.with(field,value)]]),/Row 8:/);
  }
  await assert.rejects(shop.importReviews([]),/1 to 250/);
  await assert.rejects(shop.importReviews(Array(251).fill([2,valid])),/1 to 250/);
  assert.deepEqual(await shop.reviews(product),[]);
  const rows=Array.from({length:9},(_,i)=>[i+2,valid.with(2,String(1+i/2))]);
  assert.deepEqual(await shop.importReviews([...rows,[11,valid]]),{count:9,skipped:1});
  assert.deepEqual(await shop.importReviews(rows),{count:0,skipped:9});
  const reviews=await shop.reviews(product);
  assert.deepEqual(reviews.map(r=>r.half_stars).sort((a,b)=>a-b),[2,3,4,5,6,7,8,9,10]);
  assert.ok(reviews.every(r=>r.adminAdded&&!r.sample&&!r.customerConfirmed&&!r.verifiedSeller&&!r.verifiedPurchase));
  const full=Array.from({length:250},(_,i)=>[i+2,valid.with(1,'Name '+i)]);
  assert.deepEqual(await shop.importReviews(full),{count:250,skipped:0});
});

// Fill the downloaded Excel file using both inline text and numeric cells.
function fillTemplate(data,rows){
  const script=`
import base64, io, json, sys, zipfile, xml.etree.ElementTree as ET
data, rows = json.load(sys.stdin)
out = io.BytesIO()
with zipfile.ZipFile(io.BytesIO(base64.b64decode(data))) as src, zipfile.ZipFile(out, 'w') as dest:
    for path in src.namelist():
        raw = src.read(path)
        if path == 'xl/worksheets/sheet1.xml':
            sheet = ET.fromstring(raw)
            assert sheet.find('.//{*}formula1').text == '"1,1.5,2,2.5,3,3.5,4,4.5,5"'
            assert [t.text for t in sheet.iterfind('.//{*}t')] == ['SKU','Your Name','Rating','Review Title','Review Description']
            body = sheet.find('{*}sheetData')
            ns = body.tag.split('}')[0]+'}'
            for i, values in enumerate(rows, 2):
                row = ET.SubElement(body, ns+'row', r=str(i))
                for col, value in zip('ABCDE', values):
                    cell = ET.SubElement(row, ns+'c', r=col+str(i))
                    if isinstance(value, str):
                        cell.set('t','inlineStr')
                        ET.SubElement(ET.SubElement(cell, ns+'is'), ns+'t').text = value
                    else:
                        ET.SubElement(cell, ns+('f' if value is None else 'v')).text = str(value)
            raw = ET.tostring(sheet, encoding='utf-8')
        dest.writestr(path, raw)
print(base64.b64encode(out.getvalue()).decode())
`;
  return execFileSync(process.platform==='win32'?'python':'python3',['-X','utf8','-c',script],
    {input:JSON.stringify([data,rows]),encoding:'utf8',windowsHide:true}).trim();
}

test('admin Excel template round trip, access checks and atomic import',async t=>{
  const db=await sqlite(':memory:');t.after(()=>db.close());
  const shop=await catalog(db),origin='http://127.0.0.1:3100';
  let login,token;
  const handle=await centralHandler(db,origin,value=>login=value);
  async function call(path,body,status=200){
    const req=Readable.from(body?[JSON.stringify(body)]:[]);
    Object.assign(req,{method:body?'POST':'GET',url:'/admin/'+path,socket:{remoteAddress:'127.0.0.1'},
      headers:{host:'127.0.0.1:3100',origin,'content-type':'application/json',authorization:'Bearer '+token}});
    const res={statusCode:200,setHeader(){},end(data){this.body=JSON.parse(data)}};
    await handle(req,res);
    assert.equal(res.statusCode,status,res.body.message);
    return res.body;
  }
  await call('review-template',null,401);
  await call('import-reviews',{},401);
  await call('reviews/verified-seller',{changes:[]},401);
  token=(await call('login',login)).token;
  const {data}=await call('review-template');
  await call('import-reviews',{data},400);
  await call('import-reviews',{data:'bad file'},400);
  const headers=['Title','Slug','SKU','Category','Subcategory','Series','Featured','Best seller'];
  const productTemplate=await call('workbook-template',{headers,mains:[],series:[],notes:[]});
  const sheet=await call('workbook-read',productTemplate);
  assert.deepEqual(sheet.rows[0][1].slice(0,headers.length),headers);
  assert.match((await call('import-reviews',productTemplate,400)).message,/Reviews sheet/);
  const first=['BIKE-1','Asha',1,'Title','Line 1\nLine 2'],second=['00042','दिया',4.5,'Other','Text'];
  const upload=(rows,status)=>call('import-reviews',{data:fillTemplate(data,rows)},status);
  assert.match((await upload([first,[],second.with(2,null)],400)).message,/Cell C4/);
  assert.match((await upload([first,[],second.with(2,3.75)],400)).message,/Row 4: .*rating/);
  assert.equal((await call('reviews')).filter(r=>r.id.startsWith('admin-')).length,0);
  assert.deepEqual(await upload([first,[],second]),{count:2,skipped:0});
  const products=await shop.products();
  for(const [sku,name,rating,title,description] of [first,second]){
    const product=products.find(p=>p.sku===sku).id;
    assert.deepEqual(await shop.reviews(product),[{name,title,description,half_stars:rating*2,adminAdded:true,sample:false,customerConfirmed:false,verifiedSeller:false,verifiedPurchase:false}]);
  }
  const linked={data:fillTemplate(data,[first,first]),customerConfirmed:true};
  assert.deepEqual(await call('import-reviews',linked),{count:0,updated:1,skipped:1});
  assert.deepEqual(await call('import-reviews',linked),{count:0,skipped:2});
  const item=products.find(p=>p.sku===first[0]).id;
  const [confirmed]=await shop.reviews(item);
  assert.equal(confirmed.customerConfirmed,true);
  assert.equal(confirmed.verifiedPurchase,false);
  assert.equal(confirmed.verifiedSeller,false);
  const sellerUpload={data:linked.data,verifiedSeller:true};
  assert.deepEqual(await call('import-reviews',sellerUpload),{count:0,updated:1,skipped:1});
  assert.deepEqual(await call('import-reviews',{...sellerUpload,customerConfirmed:true}),{count:0,skipped:2});
  assert.deepEqual(await shop.reviews(item),[{...confirmed,verifiedSeller:true}]);
  const previous=(await call('reviews')).find(r=>r.product===item);
  assert.equal(previous.customer_confirmed,1);
  assert.equal(previous.verified_seller,1);
  await call('reviews',{action:'edit',id:previous.id,previous,product:item,name:first[1],rating:first[2],
    title:'Edited title',description:first[4],customerConfirmed:false,verifiedSeller:false});
  assert.deepEqual(await call('import-reviews',{...linked,verifiedSeller:true}),{count:0,skipped:2});
  const [edited]=await shop.reviews(item);
  assert.ok(!edited.customerConfirmed&&!edited.verifiedSeller);
  const newRow=first.with(1,'Other customer');
  await call('import-reviews',{data:fillTemplate(data,[newRow]),customerConfirmed:true,verifiedSeller:true});
  const imported=(await shop.reviews(item)).find(r=>r.name===newRow[1]);
  assert.ok(imported.customerConfirmed && imported.verifiedSeller && imported.adminAdded && !imported.verifiedPurchase);
  const records=(await call('reviews')).filter(r=>r.product===item);
  const changes=records.map(r=>({id:r.id,product:r.product,verifiedSeller:!r.verified_seller}));
  assert.deepEqual(await call('reviews/verified-seller',{changes}),{updated:2});
  const saved=await shop.reviews(item);
  assert.deepEqual(saved.find(r=>r.name===imported.name),{...imported,verifiedSeller:false});
  assert.deepEqual(saved.find(r=>r.name===edited.name),{...edited,verifiedSeller:true});
  await call('reviews/verified-seller',{changes},409);
  await call('reviews/verified-seller',{changes:[{...changes[0],verifiedSeller:1}]},400);
});

test('bulk seller changes are atomic across batches and restricted to matching store reviews',async t=>{
  const db=await sqlite(':memory:');t.after(()=>db.close());
  const shop=await catalog(db);
  const bike='BIKE-1',other='00042';
  const entries=Array.from({length:250},(_,i)=>[i+2,[bike,'Reviewer '+i,'4','Title','Text']]);
  await shop.importReviews(entries,true);
  await shop.importReviews([[2,[bike,'Last','3','Title','Text']],[3,[other,'Excluded','5','Title','Text']]]);
  const products=await shop.products();
  const product=products.find(p=>p.sku===bike).id;
  const excluded=products.find(p=>p.sku===other).id;
  const rows=await db.sql('SELECT id,product FROM product_reviews WHERE product=?',[product]);
  const changes=rows.map(row=>({...row,verifiedSeller:true}));
  const original=await shop.reviews(product);
  assert.equal(changes.length,251);
  for(const invalid of [[],[null],[changes[0],changes[0]],[{...changes[0],id:'sample-1'}],
    [{...changes[0],id:'customer-review'}],[{...changes[0],verifiedSeller:'true'}]]){
    await assert.rejects(shop.setReviewSellers(invalid),{status:400});
  }
  await assert.rejects(shop.setReviewSellers(changes.with(-1,{...changes.at(-1),product:excluded})),{status:409});
  assert.deepEqual(await shop.reviews(product),original);
  assert.deepEqual(await shop.setReviewSellers(changes),{updated:251});
  assert.deepEqual(await shop.reviews(product),original.map(r=>({...r,verifiedSeller:true})));
  assert.equal((await shop.reviews(excluded))[0].verifiedSeller,false);
  await shop.setReviewSellers(changes.map(r=>({...r,verifiedSeller:false})));
  assert.deepEqual(await shop.reviews(product),original);
});

test('Verified Seller can be set and removed independently on store reviews',async t=>{
  const db=await sqlite(':memory:');t.after(()=>db.close());
  const shop=await catalog(db);
  const product=(await shop.products()).find(p=>p.sku==='00042').id;
  const input={product,name:'Reviewer',rating:4,title:'Title',description:'Feedback'};
  const current=async()=> (await db.sql('SELECT * FROM product_reviews WHERE product=?',[product]))[0];
  await shop.manageReview({...input,action:'add',verifiedSeller:true});
  await initialize(db);
  const [review]=await shop.reviews(product);
  assert.ok(review.verifiedSeller&&!review.customerConfirmed&&!review.verifiedPurchase);
  const previous=await current();
  const edit={...input,action:'edit',id:previous.id,previous};
  await shop.manageReview({...edit,verifiedSeller:false});
  await assert.rejects(shop.manageReview({...edit,verifiedSeller:true}),/review changed/);
  await shop.manageReview({...edit,previous:await current(),customerConfirmed:true,verifiedSeller:true});
  await shop.manageReview({...edit,previous:await current(),customerConfirmed:true,verifiedSeller:false});
  assert.deepEqual(await shop.reviews(product),[{...review,customerConfirmed:true,verifiedSeller:false}]);
  await assert.rejects(shop.manageReview({...input,action:'add',verifiedSeller:'on'}),/Verified Seller/);
  await assert.rejects(shop.manageReview({...edit,id:'sample-1',verifiedSeller:true}),/Only store-added/);
  await assert.rejects(shop.importReviews([[2,['00042','Name','4','Title','Text']]],false,'yes'),/Verified Seller/);
});

test('confirmation follows store approval and never changes purchase verification',async t=>{
  const db=await sqlite(':memory:');t.after(()=>db.close());
  const shop=await catalog(db);
  const product=(await shop.products()).find(p=>p.sku==='00042').id;
  const input={product,name:'Customer',rating:4,title:'Title',description:'Customer feedback'};
  await shop.manageReview({...input,action:'add',customerConfirmed:true});
  await initialize(db);
  const [previous]=await db.sql('SELECT * FROM product_reviews WHERE product=?',[product]);
  const [approved]=await shop.reviews(product);
  assert.ok(approved.customerConfirmed && approved.adminAdded && !approved.verifiedPurchase);
  const edit={...input,action:'edit',id:previous.id,previous};
  await shop.manageReview({...edit,customerConfirmed:false});
  assert.equal((await shop.reviews(product))[0].customerConfirmed,false);
  await assert.rejects(shop.manageReview({...edit,customerConfirmed:true}),/review changed/);
  await assert.rejects(shop.manageReview({...input,action:'add',customerConfirmed:'yes'}),/Only store-added/);
  await assert.rejects(shop.manageReview({...edit,id:'sample-1',customerConfirmed:true}),/Only store-added/);
});
