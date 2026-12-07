import {RequestError} from './commerce.mjs';

const base = 'https://graph.facebook.com/v27.0/';
const idPattern = /^\d{1,30}$/;
const bad = message => { throw new RequestError(400,message); };
function config(name) {
  const id = String(process.env[name] || '').replace(/^act_/,'');
  if (!idPattern.test(id)) throw new RequestError(503,'Configure '+name+' on the admin server.');
  return id;
}
function account() { return 'act_'+config('META_AD_ACCOUNT_ID'); }

async function graph(path,params={},method='GET',request=fetch) {
  const token = process.env.META_ADS_ACCESS_TOKEN;
  if (!token) throw new RequestError(503,'Configure the Meta Ads token.');
  const form = new URLSearchParams();
  for (const [key,value] of Object.entries(params)) form.set(key,typeof value==='object'?JSON.stringify(value):String(value));
  const response = await request(base+path+(method==='GET'?'?'+form:''),{
    method,headers:{Authorization:'Bearer '+token},body:method==='GET'?undefined:form,signal:AbortSignal.timeout(30000)
  });
  const result = await response.json();
  if (!response.ok || result.error) { const error = new RequestError(502,String(result.error?.error_user_msg || result.error?.message || 'Meta request failed.').replaceAll(token,'[hidden]').slice(0,450)); error.metaRejected=response.status>=400 && response.status<500 && !!result.error; throw error; }
  return result;
}

async function list(path,params,request) {
  const rows=[], cursors=new Set();
  let after;
  do {
    const page=await graph(path,{...params,limit:100,...(after && {after})},'GET',request);
    if (!Array.isArray(page.data)) throw new RequestError(502,'Unexpected Meta list response.');
    rows.push(...page.data);
    if (!page.paging?.next) break;
    after=page.paging.cursors?.after;
    if (!after || cursors.has(after)) throw new RequestError(502,'Incomplete Meta results. Retry shortly.');
    cursors.add(after);
  } while (after);
  return rows;
}

function origin() { return new URL(process.env.CHECKOUT_PUBLIC_ORIGIN || 'https://quesecrides.com').origin; }
export async function catalogCsv(shop) {
  const {products}=await shop.storefront();
  const rows=[['id','title','description','availability','condition','price','link','image_link','brand','custom_label_0']];
  for (const p of products) {
    const image=p.images?.[0]?.src || p.images?.[0] || p.image || '/media/product-'+p.id+'.jpg';
    if (typeof image!=='string' || !image || !p.path || !(p.price>0)) continue;
    rows.push([p.id,p.name,typeof p.description==='string' && p.description || p.name,p.stock>0?'in stock':'out of stock','new',Number(p.price).toFixed(2)+' INR',new URL(p.path,origin()).href,new URL(image,origin()).href,'Quesec Bikes',p.categoryId]);
  }
  return rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
}

async function dashboard(db,body,request) {
  const days=Number(body.days || 30);
  if (![7,30,90].includes(days)) bad('Choose 7, 30 or 90 days.');
  // Same inclusive India calendar dates for store orders and this INR account's report.
  const end=new Date(Date.now()+19800000).toISOString().slice(0,10);
  const start=new Date(Date.parse(end)-(days-1)*86400000).toISOString().slice(0,10);
  const rows=new Map();
  function entry(campaign,set,ad,name,stage,campaignName) {
    if (!rows.has(ad)) rows.set(ad,{campaign,set,ad,name:name||ad,stage:stage||set,campaignName:campaignName||campaign,spend:0,purchases:0,value:0,placed:0,delivered:0,cancelled:0,deliveredValue:0,cod:0,semi:0});
    return rows.get(ad);
  }
  const insights=await list(account()+'/insights',{level:'ad',time_range:{since:start,until:end},fields:'ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,spend,actions,action_values'},request);
  const purchase=actions=>Number(actions?.find(a=>a.action_type==='offsite_conversion.fb_pixel_purchase')?.value || 0);
  for (const i of insights) {
    const r=entry(i.campaign_id,i.adset_id,i.ad_id,i.ad_name,i.adset_name,i.campaign_name);
    r.spend=Number(i.spend);r.purchases=purchase(i.actions);r.value=purchase(i.action_values);
  }
  const from=new Date(start+'T00:00:00+05:30').toISOString();
  const until=new Date(Date.parse(end+'T00:00:00+05:30')+86400000).toISOString();
  const orders=await db.sql("SELECT a.*,p.total,p.shipping,f.status FROM ad_order_sources a JOIN purchases p ON p.id=a.purchase LEFT JOIN fulfillment f ON f.purchase=p.id WHERE p.placed_at>=? AND p.placed_at<?",[from,until]);
  // A click may precede the report window even though the order falls inside it.
  const inventory=new Map();
  if(orders.some(o=>!rows.has(o.ad))){
    const ads=await list(account()+'/ads',{fields:'id,name,campaign{id,name},adset{id,name}'},request);
    for(const ad of ads)inventory.set(ad.id,ad);
  }
  for(const o of orders) {
    const method=JSON.parse(o.shipping).method;
    if(body.orderMethod==='cod' && method!=='COD' || body.orderMethod==='semi' && method!=='Semi cash on delivery' || body.orderMethod==='prepaid' && ['COD','Semi cash on delivery'].includes(method))continue;
    let r=rows.get(o.ad);
    if(!r){
      const ad=inventory.get(o.ad);
      if(!ad || ad.campaign?.id!==o.campaign || ad.adset?.id!==o.adset)continue;
      r=entry(o.campaign,o.adset,o.ad,ad.name,ad.adset.name,ad.campaign.name);
    }
    if(r.campaign!==o.campaign || r.set!==o.adset)continue;
    r.placed++;
    if(o.status==='Delivered'){r.delivered++;r.deliveredValue+=Number(o.total);}
    if(o.status==='Cancelled')r.cancelled++;
    if(method==='COD')r.cod++;
    if(method==='Semi cash on delivery')r.semi++;
  }
  return {rows:[...rows.values()],alerts:await db.sql('SELECT campaign,amount FROM ad_spend_alerts'),start,end};
}

async function ownedCampaign(db,id) {
  if (!idPattern.test(id||'') || !(await db.sql('SELECT id FROM central_ads WHERE campaign=?',[id])).length) bad('Select a Q-central campaign.');
}

const campaignFields='id,account_id,name,status,effective_status,objective,daily_budget,lifetime_budget,start_time,stop_time';
async function accountCampaign(id,request) {
  if(typeof id!=='string' || !idPattern.test(id)) bad('Choose a campaign.');
  const row=await graph(id,{fields:campaignFields},'GET',request);
  if(row.id!==id || row.account_id!==config('META_AD_ACCOUNT_ID') || !row.objective || !['ACTIVE','PAUSED'].includes(row.status))
    bad('Campaign unavailable in the connected ad account.');
  return row;
}

export async function adTool(db,shop,body,request=fetch) {
  const post=(path,params)=>graph(path,params,'POST',request);
  switch(body.action) {
    case 'campaign-list': {
      const [campaigns,info]=await Promise.all([
        list(account()+'/campaigns',{fields:'id,name,status,effective_status'},request),
        graph(account(),{fields:'currency'},'GET',request)
      ]);
      return {currency:info.currency,campaigns:campaigns.filter(c=>['ACTIVE','PAUSED'].includes(c.status))};
    }
    case 'campaign-detail': {
      const days=Number(body.days??30);
      if(![7,30,90].includes(days))bad('Choose 7, 30 or 90 days.');
      const campaign=await accountCampaign(body.campaign,request);
      const [sets,insights]=await Promise.allSettled([
        list(campaign.id+'/adsets',{fields:'id,name,status,effective_status,daily_budget,lifetime_budget,start_time,end_time'},request),
        list(campaign.id+'/insights',{level:'campaign',date_preset:'last_'+days+'d',
          fields:'date_start,date_stop,spend,impressions,reach,clicks,ctr,cpc,cpm,results,cost_per_result'},request)
      ]);
      return {campaign,sets:sets.value??[],insights:insights.value?.[0]??null,
        setsError:sets.reason?.message,insightsError:insights.reason?.message};
    }
    case 'campaign-status': {
      if(!['ACTIVE','PAUSED'].includes(body.status))bad('Choose active or paused.');
      const campaign=await accountCampaign(body.campaign,request);
      if(campaign.status!==body.status){
        const result=await post(campaign.id,{status:body.status});
        if(result.success!==true)throw new RequestError(502,'Meta did not confirm the status change. Refresh the campaign list.');
      }
      return {status:body.status};
    }
    case 'report': return dashboard(db,body,request);
    case 'regions': {
      const q=String(body.query||'').trim();
      if(q.length<2 || q.length>80) bad('Enter an Indian state name.');
      const response=await graph('search',{type:'adgeolocation',location_types:['region'],country_code:'IN',q},'GET',request);
      return response.data.filter(r=>r.country_code==='IN').map(({key,name})=>({key,name}));
    }
    case 'audience': {
      const {category,stage}=body;
      const days=Number(body.days);
      const {content}=await shop.storefront();
      const cat=content.categories.find(c=>c.id===category);
      if(!cat || !['view','cart','purchase'].includes(stage) || !Number.isInteger(days)||days<1||days>180) bad('Select a category, audience and retention of 1–180 days.');
      const events={view:['ViewContent'],cart:['AddToCart','InitiateCheckout'],purchase:['Purchase']}[stage];
      const categoryIds=new Set([category]);
      for(const item of content.categories)if(item.parent===category)categoryIds.add(item.id);
      const categoryFilters=[...categoryIds].map(id=>({field:'category_keys',operator:'i_contains',value:'|'+id+'|'}));
      const rules=events.flatMap(event=>(stage==='purchase'?[null]:categoryFilters).map(categoryFilter=>({event_sources:[{type:'pixel',id:config('META_PIXEL_ID')}],retention_seconds:days*86400,
        filter:{operator:'and',filters:[{field:'event',operator:'eq',value:event},...(categoryFilter?[categoryFilter]:[])]}})));
      const name='Quesec · '+(stage==='purchase'?'All purchasers':cat.title+' · '+(stage==='view'?'Viewers':'Cart or checkout'))+' · '+days+'d';
      const created=await post(account()+'/customaudiences',{name,subtype:'WEBSITE',rule:{inclusions:{operator:'or',rules}},prefill:true});
      return {id:created.id,name};
    }
    case 'catalog': {
      const catalog=config('META_CATALOG_ID'), url=origin()+'/api/meta/catalog.csv';
      const feeds=await list(catalog+'/product_feeds',{fields:'id,name,schedule'},request);
      const name='QCommerce storefront';
      const feed=feeds.find(f=>f.name===name);
      const schedule={interval:'DAILY',hour:2,url};
      if(feed) await post(feed.id,{schedule});
      const id=feed?.id || (await post(catalog+'/product_feeds',{name,schedule})).id;
      const result=await post(id+'/uploads',{url});
      return {feed:id,upload:result.id};
    }
    case 'category-set': {
      const catalog=config('META_CATALOG_ID');
      const {content}=await shop.storefront();
      const category=content.categories.find(c=>c.id===body.category);
      if(!category)bad('Choose a storefront category.');
      const name='QCommerce / '+category.title+' ('+category.id+')';
      const ids=[category.id,...content.categories.filter(c=>c.parent===category.id).map(c=>c.id)];
      const existing=(await list(catalog+'/product_sets',{fields:'id,name'},request)).find(s=>s.name===name);
      const filter={custom_label_0:{is_any:ids}};
      if(existing){await post(existing.id,{filter});return existing;}
      const created=await post(catalog+'/product_sets',{name,filter});
      return {id:created.id,name};
    }
    case 'sets': return list(config('META_CATALOG_ID')+'/product_sets',{fields:'id,name'},request);
    case 'inventory': {
      await ownedCampaign(db,body.campaign);
      const [campaign,sets,ads]=await Promise.all([graph(body.campaign,{fields:'id,name,status'},'GET',request),
        list(body.campaign+'/adsets',{fields:'id,name,status,daily_budget,end_time'},request),
        list(body.campaign+'/ads',{fields:'id,name,status,adset_id'},request)]);
      return {campaign,sets,ads};
    }
    case 'control': {
      await ownedCampaign(db,body.campaign);
      const {kind,id,operation,value}=body;
      if(!['campaign','adset','ad'].includes(kind)||!idPattern.test(id||'')) bad('Select a campaign object.');
      if(kind==='campaign'){if(id!==body.campaign)bad('Campaign mismatch.');}
      else if((await graph(id,{fields:'campaign_id'},'GET',request)).campaign_id!==body.campaign)bad('Campaign mismatch.');
      if(operation==='status' && ['ACTIVE','PAUSED'].includes(value)) return post(id,{status:value});
      if(operation==='budget' && kind==='adset' && Number.isSafeInteger(value) && value>0 && Number.isSafeInteger(value*100)) return post(id,{daily_budget:value*100});
      if(operation==='end' && kind==='adset' && Date.parse(value)>Date.now()) return post(id,{end_time:new Date(value).toISOString()});
      bad('Check the control value and selected object.');
      break;
    }
    case 'alert': {
      await ownedCampaign(db,body.campaign);
      if(!Number.isSafeInteger(body.amount)||body.amount<0)bad('Enter a whole-rupee spend threshold.');
      await db.sql('INSERT INTO ad_spend_alerts(campaign,amount) VALUES(?,?) ON CONFLICT(campaign) DO UPDATE SET amount=excluded.amount',[body.campaign,body.amount]);
      return {ok:true};
    }
    case 'studies': return db.sql('SELECT name,study,first_campaign,second_campaign,starts,ends FROM ad_experiments ORDER BY starts DESC LIMIT 100');
    case 'experiment': {
      const {first,second,name}=body;
      await ownedCampaign(db,first);await ownedCampaign(db,second);
      if(first===second || !String(name||'').trim() || name.length>125)bad('Choose two distinct campaigns and name the experiment.');
      const start=Math.floor(Date.parse(body.start)/1000),end=Math.floor(Date.parse(body.end)/1000);
      if(!(start>Date.now()/1000 && end>start))bad('Choose a future start and a later end.');
      const business=config('META_BUSINESS_ID');
      const signature=[...[first,second].sort(),start,end].join('-');
      const reservation=await db.sql('INSERT INTO ad_experiments(signature,name,first_campaign,second_campaign,starts,ends) VALUES(?,?,?,?,?,?) ON CONFLICT(signature) DO NOTHING RETURNING signature',[signature,name,first,second,start,end]);
      if(!reservation.length){
        const [existing]=await db.sql('SELECT study FROM ad_experiments WHERE signature=?',[signature]);
        if(existing?.study)return {id:existing.study};
        throw new RequestError(409,'Check the pending study in Meta Experiments before submitting again.');
      }
      let result;
      try {result=await post(business+'/ad_studies',{type:'SPLIT_TEST',name,start_time:start,end_time:end,
        cells:[{name:'A',campaigns:[first],treatment_percentage:50},{name:'B',campaigns:[second],treatment_percentage:50}]});
      }catch(error){
        if(error.metaRejected)await db.sql('DELETE FROM ad_experiments WHERE signature=?',[signature]);
        throw error;
      }
      if(!idPattern.test(result.id||''))throw new RequestError(502,'Check study creation in Meta Experiments.');
      await db.sql('UPDATE ad_experiments SET study=? WHERE signature=?',[result.id,signature]);
      return result;
    }
    default: bad('Unknown ads operation.');
  }
}

