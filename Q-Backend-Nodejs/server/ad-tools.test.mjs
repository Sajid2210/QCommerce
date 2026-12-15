import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {initialize,sqlite} from './database.mjs';
import {paidStore,placePaidOrder} from './test-support/paid-order.mjs';
import {adTool,catalogCsv} from './ad-tools.mjs';
import {createPausedAd} from './meta-ads.mjs';

test('sales report includes manually created ads and matches tagged orders to the connected account',async()=>{
  Object.assign(process.env,{META_AD_ACCOUNT_ID:'100',META_ADS_ACCESS_TOKEN:'mock'});
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const shop=paidStore(db), [product]=await shop.products();
    for(const [ad,campaign] of [['701','700'],['702','700'],['701','999'],['999','999']]){
      const cart=await shop.session();
      await shop.change(cart.id,product.id,1);
      await placePaidOrder(shop,cart.id,{method:'semi',
        attribution:{campaign,adset:'710',ad,at:Date.now()}});
    }
    const request=async url=>{
      const path=new URL(url).pathname;
      if(path.endsWith('/act_100/insights'))return Response.json({data:[{
        ad_id:'701',ad_name:'Red bike',adset_id:'710',adset_name:'Bikes',campaign_id:'700',campaign_name:'Manual campaign',spend:'240',
        actions:[{action_type:'offsite_conversion.fb_pixel_purchase',value:'2'}]
      }]});
      assert.ok(path.endsWith('/act_100/ads'));
      return Response.json({data:[{id:'702',name:'Blue bike',campaign:{id:'700',name:'Manual campaign'},adset:{id:'710',name:'Bikes'}}]});
    };
    const report=await adTool(db,shop,{action:'report'},request);
    assert.deepEqual(report.rows.map(r=>[r.name,r.campaignName,r.spend,r.purchases,r.placed,r.semi]),[
      ['Red bike','Manual campaign',240,2,1,1],['Blue bike','Manual campaign',0,0,1,1]
    ]);
    const prepaid=await adTool(db,shop,{action:'report',orderMethod:'prepaid'},request);
    assert.deepEqual(prepaid.rows.map(r=>[r.spend,r.placed]),[[240,0]]);
  }finally{await db.close();}
});

test('lists Meta campaigns across pages and controls an external campaign only in the configured account',async()=>{
  Object.assign(process.env,{META_AD_ACCOUNT_ID:'100',META_ADS_ACCESS_TOKEN:'mock'});
  const campaign={id:'210',account_id:'100',name:'External campaign',status:'ACTIVE',objective:'OUTCOME_SALES',daily_budget:'50000'};
  const writes=[];
  const request=async(url,opts)=>{
    const {pathname,searchParams}=new URL(url);
    const edge=pathname.split('/').pop();
    if(opts.method==='POST'){
      writes.push([edge,opts.body.get('status')]);
      campaign.status=opts.body.get('status');
      return Response.json({success:true});
    }
    if(edge==='act_100')return Response.json({currency:'INR'});
    if(edge==='campaigns')return Response.json(searchParams.has('after')
      ? {data:[{id:'211',status:'PAUSED'},{id:'212',status:'ARCHIVED'}]}
      : {data:[campaign],paging:{next:'next',cursors:{after:'page2'}}});
    if(edge==='210')return Response.json(campaign);
    if(edge==='213')return Response.json({...campaign,id:'213',account_id:'999'});
    if(edge==='adsets')return Response.json({data:[{id:'310',daily_budget:'8000'}]});
    if(edge==='insights'){
      assert.equal(searchParams.get('date_preset'),'last_7d');
      assert.ok(searchParams.get('fields').includes('cost_per_result'));
      return Response.json({data:[{spend:'175',cost_per_result:[{indicator:'purchase',values:[{value:'35'}]}]}]});
    }
    assert.fail(pathname);
  };
  const run=(action,fields={})=>adTool(null,null,{action,campaign:'210',...fields},request);
  const list=await run('campaign-list');
  assert.deepEqual(list.campaigns.map(c=>c.id),['210','211']);assert.equal(list.currency,'INR');
  const detail=await run('campaign-detail',{days:7});
  assert.equal(detail.insights.cost_per_result[0].values[0].value,'35');
  assert.equal(detail.campaign.daily_budget,'50000');assert.equal(detail.sets.length,1);
  await assert.rejects(run('campaign-status',{campaign:'213',status:'ACTIVE'}),/unavailable/);
  await assert.rejects(run('campaign-status',{status:'ARCHIVED'}),/active or paused/);
  for(const status of ['PAUSED','PAUSED','ACTIVE'])await run('campaign-status',{status});
  assert.deepEqual(writes,[['210','PAUSED'],['210','ACTIVE']]);
});

test('catalog feed quotes fields, includes availability and shares product IDs with Meta events', async()=>{
  const feed=await catalogCsv({storefront:async()=>({products:[{id:23,name:'Bike "Pro"',price:28000,stock:0,path:'/bikes/atv/pro',images:['/api/media/test'],categoryId:'atv'}]})});
  assert.match(feed,/"23","Bike ""Pro"""/);
  assert.match(feed,/"out of stock","new","28000.00 INR"/);
  assert.match(feed,/"atv"$/);
});

test('catalog campaign, tracked semi-COD checkout, performance report, study retries and scoped controls',async()=>{
  Object.assign(process.env,{META_AD_ACCOUNT_ID:'100',META_CATALOG_ID:'101',META_PIXEL_ID:'102',META_BUSINESS_ID:'103',META_PAGE_ID:'104',META_ADS_ACCESS_TOKEN:'mock'});
  const db=await sqlite(':memory:');
  try{
    await initialize(db);
    const shop=paidStore(db);
    const [product]=await shop.products();
    const requests=[];
    const request=async(url,options)=>{
      const edge=new URL(url).pathname.split('/').pop();
      const body=Object.fromEntries(options.body||[]);
      requests.push({edge,body});
      const results={act_100:{currency:'INR'},product_sets:{data:[{id:'300',name:'Bikes'}]},campaigns:{id:'400'},adsets:{id:'401'},adcreatives:{id:'402'},ads:{id:'403'},
        insights:{data:[{campaign_id:'400',adset_id:'401',ad_id:'403',spend:'125',actions:[{action_type:'offsite_conversion.fb_pixel_purchase',value:'1'}]}]},
        ad_studies:{id:'500'},customaudiences:{id:'501'},'888':{campaign_id:'999'}};
      assert.ok(results[edge],edge);
      return Response.json(results[edge]);
    };
    const campaign=await createPausedAd(db,shop,{target:'product:'+product.id,name:'Catalog test',key:randomUUID(),productSet:'300',budget:300,message:'Shop',ageMin:32,ageMax:55,regions:['123']},request);
    assert.equal(campaign.state,'Paused');
    const set=requests.find(r=>r.edge==='adsets').body, creative=requests.find(r=>r.edge==='adcreatives').body;
    assert.equal(JSON.parse(set.promoted_object).product_set_id,'300');
    assert.equal(JSON.parse(set.targeting).age_max,55);
    assert.equal(JSON.parse(set.targeting).geo_locations.regions[0].key,'123');
    assert.match(creative.url_tags,/utm_content={{ad.id}}/);
    assert.ok(JSON.parse(creative.object_story_spec).template_data);
    const {id}=await shop.session();
    await shop.change(id,product.id,1);
    const order=await placePaidOrder(shop,id,{method:'semi',attribution:{campaign:'400',adset:'401',ad:'403',at:Date.now()}});
    await db.sql('INSERT INTO fulfillment(purchase,status) VALUES(?,?)',[order.id,'Delivered']);
    const tool=body=>adTool(db,shop,body,request);
    const report=await tool({action:'report',days:7});
    assert.equal(report.rows[0].delivered,1);
    assert.equal(report.rows[0].cod,0);
    assert.equal(report.rows[0].semi,1);
    assert.equal(report.rows[0].spend,125);
    assert.equal((await tool({action:'report',orderMethod:'semi'})).rows[0].placed,1);
    assert.equal((await tool({action:'report',orderMethod:'cod'})).rows[0].placed,0);
    await assert.rejects(tool({action:'control',kind:'ad',id:'888',campaign:'400',operation:'status',value:'ACTIVE'}),/mismatch/);
    await tool({action:'audience',stage:'cart',category:product.categoryId,days:14});
    const rule=JSON.parse(requests.at(-1).body.rule);
    assert.equal(rule.inclusions.rules[0].retention_seconds,14*86400);
    assert.match(JSON.stringify(rule),/InitiateCheckout/);
    let hasFeed=false,uploads=0;
    const catalogRequest=async(url,options)=>{
      const path=new URL(url).pathname;
      const body=Object.fromEntries(options.body||[]);
      if(path.endsWith('/product_feeds') && options.method==='GET')return Response.json({data:hasFeed?[{id:'701',name:'QCommerce storefront'}]:[]});
      if(path.endsWith('/product_feeds') || path.endsWith('/701')){
        const schedule=JSON.parse(body.schedule);
        assert.equal(schedule.interval,'DAILY');
        assert.ok(schedule.url.endsWith('/api/meta/catalog.csv'));
        hasFeed=true;
        return Response.json({id:'701'});
      }
      assert.ok(path.endsWith('/701/uploads'));uploads++;
      return Response.json({id:'702'});
    };
    await adTool(db,shop,{action:'catalog'},catalogRequest);
    await adTool(db,shop,{action:'catalog'},catalogRequest);
    assert.equal(uploads,2);
    await db.sql("INSERT INTO central_ads(id,name,state,created,campaign) VALUES('b','B','Paused',0,'410')");
    const experiment={action:'experiment',first:'400',second:'410',name:'Photo variants',start:new Date(Date.now()+86400000).toISOString(),end:new Date(Date.now()+86400000*5).toISOString()};
    await tool(experiment);await tool(experiment);
    assert.equal(requests.filter(r=>r.edge==='ad_studies').length,1);
    assert.equal((await tool({action:'studies'}))[0].study,'500');
  }finally{await db.close();}
});
