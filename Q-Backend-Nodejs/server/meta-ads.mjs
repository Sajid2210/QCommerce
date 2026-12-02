import './environment.mjs';
import {readFile} from 'node:fs/promises';
import sharp from 'sharp';
import {bundledImageType} from './media-manager.mjs';

async function adImageBytes(db, image) {
  const path = new URL(image).pathname;
  const uploaded = /^\/api\/media\/([a-f0-9]{64})$/.exec(path);
  let source;
  if (uploaded) {
    const [row] = await db.sql('SELECT data FROM store_media WHERE id=?', [uploaded[1]]);
    if (row) source = Buffer.from(row.data, 'base64');
  } else if (bundledImageType(path)) {
    source = await readFile(new URL('../../Q-Frontend-Nextjs/public' + path, import.meta.url));
  }
  if (!source) throw new Error('The selected image is missing. Choose another image in the catalog.');
  const jpeg = await sharp(source).rotate().resize({width:2048,height:2048,fit:'inside',withoutEnlargement:true})
    .flatten({background:'#ffffff'}).jpeg({quality:90}).toBuffer();
  return jpeg.toString('base64');
}

import {adTool} from './ad-tools.mjs';
import {categoryPath} from './content.mjs';
import {RequestError} from './commerce.mjs';

export async function adTargets(shop) {
  const {products, content: {categories}} = await shop.storefront();
  const origin = new URL(process.env.CHECKOUT_PUBLIC_ORIGIN || 'https://quesecrides.com').origin;
  function target(key, name, path, image, category) {
    return {key, name, category, link: new URL(path, origin).href, image: image ? new URL(image, origin).href : ''};
  }
  return [
    ...products.filter(p => p.stock > 0).map(p => target('product:' + p.id, p.name, p.path,
      p.images?.[0]?.src || p.images?.[0] || p.image || '/media/product-' + p.id + '.jpg', p.categoryId)),
    ...categories.map(c => target('category:' + c.id, c.title, categoryPath(c, categories), c.image, c.id))
  ];
}

const stageNames = {discover:'New customers', view:'Product viewers', cart:'Cart and checkout'};
const numericId = value => typeof value === 'string' && /^\d{1,30}$/.test(value);
const invalid = message => { throw new RequestError(400,message); };

async function audienceQuery(edge, query, request) {
  const account = process.env.META_AD_ACCOUNT_ID?.replace(/^act_/, '');
  const token = process.env.META_ADS_ACCESS_TOKEN;
  if (!numericId(account) || !token) throw new RequestError(503,'Configure the Meta ad account.');
  const url = 'https://graph.facebook.com/v27.0/act_' + account + '/' + edge + '?' + new URLSearchParams(query);
  const response = await request(url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});
  const result = await response.json();
  if (!response.ok || !Array.isArray(result.data)) throw new RequestError(502,'Could not verify targeting with Meta. Check ad account access and retry.');
  return result;
}

export async function accountAudiences(request = fetch) {
  const audiences = [];
  const query = {fields:'id,name',limit:'100'};
  const cursors = new Set();
  while (true) {
    const page = await audienceQuery('customaudiences',query,request);
    audiences.push(...page.data.map(({id,name})=>({id,name})));
    if (!page.paging?.next) return audiences;
    const cursor = page.paging.cursors?.after;
    if (!cursor || cursors.has(cursor)) throw new RequestError(502,'Meta returned an incomplete audience list. Retry shortly.');
    cursors.add(cursor);
    query.after = cursor;
  }
}

async function verifyPreset(preset,request) {
  const names = {view:'Category viewers',cart:'Cart / checkout',purchase:'Purchasers'};
  const fields = Object.keys(names).filter(field=>preset[field]);
  if (fields.length) {
    const ids = new Set((await accountAudiences(request)).map(a=>a.id));
    for (const field of fields) {
      if (!ids.has(preset[field])) invalid(names[field]+' audience is unavailable. Select an audience from this ad account and save the preset.');
    }
  }
  if (preset.interest) {
    const {data} = await audienceQuery('targetingvalidation',{id_list:JSON.stringify([preset.interest])},request);
    if (!data.some(item=>String(item.id)===preset.interest && item.valid)) invalid('Choose a valid Meta interest ID or leave it blank for broad targeting.');
  }
}

export async function saveAudience(db,shop,body,request = fetch) {
  const {content} = await shop.storefront();
  if (!content.categories.some(c => c.id === body.category)) invalid('Choose an existing category.');
  const preset = {};
  for (const field of ['interest','view','cart','purchase']) {
    const id = String(body[field] || '').trim();
    if (id && !numericId(id)) invalid('Use numeric Meta audience or interest IDs.');
    preset[field] = id;
  }
  if(body.targeting){
    const {min,max,regions}=body.targeting;
    if(![min,max].every(Number.isInteger) || min<18 || max>65 || min>max ||
      !Array.isArray(regions) || regions.length>50 || regions.some(r=>!numericId(r?.key)||typeof r.name!=='string'||r.name.length>150)) invalid('Choose valid ages and delivery states.');
    preset.targeting={min,max,regions:regions.map(({key,name})=>({key,name}))};
  }
  const ids = [preset.view,preset.cart,preset.purchase].filter(Boolean);
  if (new Set(ids).size !== ids.length) invalid('Use separate audiences for viewers, cart and purchasers.');
  await verifyPreset(preset,request);
  await db.sql('INSERT INTO central_ad_presets(category,data) VALUES(?,?) ON CONFLICT(category) DO UPDATE SET data=excluded.data',[body.category,JSON.stringify(preset)]);
  return preset;
}

export async function uploadAdMedia(req,request=fetch) {
  const mime = req.headers['content-type'];
  const video = mime === 'video/mp4';
  if (!video && !['image/jpeg','image/png','image/webp'].includes(mime)) invalid('Choose JPG, PNG, WebP or MP4.');
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 32 * 1024 * 1024) throw new RequestError(413,'Choose a file up to 32 MB.');
    chunks.push(chunk);
  }
  const buffer = Buffer.concat(chunks);
  const form = new FormData();
  if (video) {
    if (buffer.toString('ascii',4,8) !== 'ftyp') invalid('Choose an MP4 video.');
    form.set('source',new Blob([buffer],{type:mime}),'video.mp4');
  } else {
    let image;
    try { image = await sharp(buffer).rotate().resize({width:2048,height:2048,fit:'inside',withoutEnlargement:true}).flatten({background:'#fff'}).jpeg().toBuffer(); }
    catch { invalid('The image could not be opened.'); }
    form.set('bytes',image.toString('base64'));
  }
  const token = process.env.META_ADS_ACCESS_TOKEN;
  const account = process.env.META_AD_ACCOUNT_ID?.replace(/^act_/,'');
  if (!token || !numericId(account)) throw new RequestError(503,'Configure the Meta ad account.');
  const response = await request('https://graph.facebook.com/v27.0/act_'+account+'/'+(video?'advideos':'adimages'),{
    method:'POST',headers:{Authorization:'Bearer '+token},body:form,signal:AbortSignal.timeout(120000)});
  const result = await response.json();
  const id = video ? result.id : Object.values(result.images || {})[0]?.hash;
  if (!response.ok || !(video ? numericId(id) : /^[a-f0-9]{32}$/i.test(id || ''))) {
    throw new RequestError(502,String(result.error?.error_user_msg || result.error?.message || 'Media upload failed.').replaceAll(token,'[hidden]'));
  }
  return {type:video?'video':'image',id};
}

function campaignStages(input,preset) {
  const rows = input.stages ?? [{stage:'discover',message:input.message,budget:input.budget}];
  if (!Array.isArray(rows) || !rows.length || rows.length>3 || new Set(rows.map(r=>r?.stage)).size !== rows.length) invalid('Select distinct funnel stages.');
  return rows.map(row=>{
    if (!row || !Object.hasOwn(stageNames,row.stage) || typeof row.message !== 'string' || !row.message.trim() || row.message.length>1500 ||
      !Number.isSafeInteger(row.budget) || row.budget<1 || !Number.isSafeInteger(row.budget*100)) invalid('Enter ad text and a whole-rupee budget for each stage.');
    const media = row.media ?? [];
    if (!Array.isArray(media) || media.length>10 || media.some(m=> !m || !(m.type==='image' ? /^[a-f0-9]{32}$/i.test(m.id || '') : m.type==='video' && numericId(m.id)))) invalid('Choose up to ten valid media files per stage.');
    const cold = row.stage==='discover';
    const min=input.ageMin??25, max=input.ageMax??65;
    if (![min,max].every(Number.isInteger) || min<18 || max>65 || max<min) invalid('Choose ages from 18 to 65+.');
    const regions=input.regions??[];
    if(!Array.isArray(regions)||regions.length>50 || !regions.every(numericId)) invalid('Choose valid delivery regions.');
    const geo=regions.length?{regions:regions.map(key=>({key}))}:{countries:['IN']};
    const targeting = {age_min:min,geo_locations:geo,targeting_automation:{advantage_audience:cold && min<=25 && max===65?1:0}};
    if(max<65)targeting.age_max=max;
    if (!cold) {
      if (!preset[row.stage] || !preset.purchase) invalid('Link the stage audience and purchaser exclusion in the category preset first.');
      targeting.custom_audiences = [{id:preset[row.stage]}];
    } else if (preset.interest) targeting.flexible_spec = [{interests:[{id:preset.interest}]}];
    const excluded = [cold && preset.view,row.stage!=='cart' && preset.cart,preset.purchase].filter(Boolean);
    if (excluded.length) targeting.excluded_custom_audiences = excluded.map(id=>({id}));
    return {...row,media,targeting};
  });
}

export async function createPausedAd(db, shop, input, request = fetch) {
  const token = process.env.META_ADS_ACCESS_TOKEN;
  const account = process.env.META_AD_ACCOUNT_ID?.replace(/^act_/, '');
  const page = process.env.META_PAGE_ID;
  const pixel = process.env.META_PIXEL_ID;
  if (!token || ![account,page,pixel].every(id => /^\d+$/.test(id || '')))
    throw new RequestError(503, 'Configure the backend Meta Ads token, ad account, Page and dataset.');
  const target = (await adTargets(shop)).find(t => t.key === input.target);
  const name = String(input.name || '').trim();

  if (!target || (!target.image && !input.productSet) || !name || name.length > 125 ||
      !/^[a-f0-9-]{36}$/i.test(input.key || ''))
    throw new RequestError(400, 'Choose a product or category with an image, enter ad text and a whole-rupee daily budget.');
  const [saved] = await db.sql('SELECT data FROM central_ad_presets WHERE category=?',[target.category]);
  const preset = saved ? JSON.parse(saved.data) : {};
  const stages = campaignStages(input,preset);
  await verifyPreset(preset,request);
  const setId=input.productSet || '';
  if(setId){
    if(!numericId(setId) || stages.some(s=>s.media.length))invalid('Catalog ads use product-set images. Remove custom media.');
    if(!(await adTool(db,shop,{action:'sets'},request)).some(s=>s.id===setId))invalid('Select a product set from the configured catalog.');
  }
  const endpoint = 'https://graph.facebook.com/v27.0/act_' + account;
  const headers = {Authorization: 'Bearer ' + token};
  const accountResponse = await request(endpoint + '?fields=currency', {headers, signal: AbortSignal.timeout(15000)});
  const info = await accountResponse.json();
  if (!accountResponse.ok || info.currency !== 'INR') throw new RequestError(400, 'Check access to the configured INR ad account.');
  for (const id of new Set(stages.flatMap(s=>s.media.filter(m=>m.type==='video').map(m=>m.id)))) {
    const response = await request('https://graph.facebook.com/v27.0/'+id+'?fields=status',{headers,signal:AbortSignal.timeout(15000)});
    const result = await response.json();
    if (!response.ok || result.status?.video_status !== 'ready') invalid('Check the video in Meta. If it is still processing, retry this form shortly.');
  }
  const inserted = await db.sql("INSERT INTO central_ads(id,name,state,created) VALUES(?,?,'Creating',?) ON CONFLICT(id) DO NOTHING RETURNING id",
    [input.key,name,Date.now()]);
  if (!inserted.length) {
    const [prior] = await db.sql('SELECT * FROM central_ads WHERE id=?',[input.key]);
    if (prior.state === 'Paused') return prior;
    throw new RequestError(409, 'This request already exists. Check campaign history and Ads Manager before creating another.');
  }
  let stage = 'image upload';
  async function post(edge, params) {
    const form = new URLSearchParams();
    for (const [k,v] of Object.entries(params)) form.set(k,typeof v === 'object' ? JSON.stringify(v) : String(v));
    const response = await request(endpoint + '/' + edge,{method:'POST',headers,body:form,signal:AbortSignal.timeout(20000)});
    const result = await response.json();
    const value = edge === 'adimages' ? Object.values(result.images || {})[0]?.hash : result.id;
    if (!response.ok || !(edge === 'adimages' ? /^[a-f0-9]{32}$/i : /^\d+$/).test(value || '')) {
      const reason = result.error?.error_user_msg || result.error?.message || 'Unexpected Meta response';
      throw new Error(String(reason).replaceAll(token,'[hidden]').slice(0,400));
    }
    return value;
  }
  try {
    const needsCover = !setId && stages.some(row => !row.media.length || row.media.some(asset => asset.type === 'video'));
    const hash = needsCover ? await post('adimages', {bytes:await adImageBytes(db, target.image)}) : null;
    stage = 'campaign';
    const campaign = await post('campaigns',{name,objective:'OUTCOME_SALES',...(setId && {promoted_object:{product_catalog_id:process.env.META_CATALOG_ID}}),status:'PAUSED',special_ad_categories:[],is_adset_budget_sharing_enabled:false});
    await db.sql('UPDATE central_ads SET campaign=? WHERE id=?',[campaign,input.key]);
    let ad;
    for (const row of stages) {
      const setName = input.stages ? name+' - '+stageNames[row.stage] : name;
      stage = 'ad set';
      const adset = await post('adsets',{name:setName,campaign_id:campaign,status:'PAUSED',daily_budget:row.budget*100,
        billing_event:'IMPRESSIONS',optimization_goal:'OFFSITE_CONVERSIONS',destination_type:'WEBSITE',
        bid_strategy:'LOWEST_COST_WITHOUT_CAP',promoted_object:{pixel_id:pixel,custom_event_type:'PURCHASE',...(setId && {product_set_id:setId})},
        targeting:row.targeting});
      const assets = row.media.length ? row.media : [{type:'image',id:hash}];
      for (const [index,asset] of assets.entries()) {
        stage = 'creative';
        const call_to_action = {type:'SHOP_NOW',value:{link:target.link}};
        const story = setId ? {template_data:{link:target.link,name:'{{product.name}}',message:row.message,call_to_action:{type:'SHOP_NOW'}}} : asset.type==='video' ?
          {video_data:{video_id:asset.id,image_hash:hash,title:name,message:row.message,call_to_action}} :
          {link_data:{name,message:row.message,link:target.link,image_hash:asset.id,call_to_action}};
        const adName = assets.length>1 ? setName+' - '+(index+1) : setName;
        const creative = await post('adcreatives',{name:adName,url_tags:'utm_source=meta&utm_medium=paid_social&utm_campaign={{campaign.id}}&utm_term={{adset.id}}&utm_content={{ad.id}}',...(setId && {product_set_id:setId}),object_story_spec:{page_id:page,...story}});
        stage = 'ad';
        ad = await post('ads',{name:adName,adset_id:adset,creative:{creative_id:creative},status:'PAUSED'});
        await db.sql('INSERT INTO ad_creative_ids(ad,adset,campaign) VALUES(?,?,?) ON CONFLICT(ad) DO NOTHING',[ad,adset,campaign]);
      }
    }
    await db.sql("UPDATE central_ads SET state='Paused',ad=? WHERE id=?",[ad,input.key]);
    return {campaign,ad,state:'Paused'};
  } catch (error) {
    const detail = 'Check ' + stage + ' in Ads Manager: ' + error.message;
    await db.sql("UPDATE central_ads SET state='Needs review',detail=? WHERE id=?",[detail,input.key]);
    throw new RequestError(502,detail);
  }
}
