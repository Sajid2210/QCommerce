import {randomUUID} from 'node:crypto';
import {RequestError} from './commerce.mjs';

export function requireValue(ok,message){
  if(!ok)throw new RequestError(400,message);
}
const validText=(s,max=180)=>typeof s==='string' && s.trim().length>0 && s.length<=max;
const normalize=s=>s.trim().toLowerCase();

// Keep one unit on the entire measurement. Older product records used x, * or ×.
export function boxSizeCm(value){
  if(typeof value!=='string'||value.length>80)return null;
  if(!value.trim())return '';
  const parts=value.split(/[x×*]/i).map(s=>s.trim().replace(/\s*cm$/i,''));
  if(parts.length>3||parts.some(s=>!/^\d+(?:\.\d+)?$/.test(s)||Number(s)<=0))return null;
  const size=parts.join(' × ')+' cm';
  return size.length<=80?size:null;
}

async function migrateSeriesBoxes(sql){
  const migration=await sql("INSERT INTO store_migrations(name) VALUES('series-box-dimensions') ON CONFLICT(name) DO NOTHING RETURNING name");
  if(!migration.length)return;
  const sizes=new Map();
  for(const row of await sql('SELECT data FROM products')){
    const {seriesId,boxDimensions}=JSON.parse(row.data);
    if(!seriesId||!boxDimensions)continue;
    if(!sizes.has(seriesId))sizes.set(seriesId,new Set());
    sizes.get(seriesId).add(boxSizeCm(boxDimensions));
  }
  for(const {id,data} of await sql('SELECT id,data FROM catalog_series')){
    const series=JSON.parse(data),values=sizes.get(id);
    // A missing field preserves conflicting SKU sizes until an admin chooses a common size.
    if('boxDimensions' in series || values?.size>1 || values?.has(null))continue;
    series.boxDimensions=values?[...values][0]:'';
    await sql('UPDATE catalog_series SET data=? WHERE id=?',[JSON.stringify(series),id]);
  }
}

export async function initializeCatalog(sql){
  for(const query of [
    'CREATE TABLE IF NOT EXISTS catalog_series (id TEXT PRIMARY KEY, data TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS variation_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL, mode TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS product_identity (product INTEGER PRIMARY KEY REFERENCES products(id), sku_key TEXT NOT NULL UNIQUE, slug TEXT NOT NULL UNIQUE, series_id TEXT NOT NULL REFERENCES catalog_series(id))',
    'CREATE TABLE IF NOT EXISTS variation_members (product INTEGER PRIMARY KEY REFERENCES product_identity(product), group_id TEXT NOT NULL REFERENCES variation_groups(id) ON DELETE CASCADE, selection TEXT NOT NULL, UNIQUE(group_id,selection))'
  ])await sql(query);
  await migrateSeriesBoxes(sql);
  const migration=await sql("INSERT INTO store_migrations(name) VALUES('series-display-tags') ON CONFLICT(name) DO NOTHING RETURNING name");
  if(migration.length){
    for(const row of await sql('SELECT id,data FROM catalog_series')){
      const series=JSON.parse(row.data);
      if(!series.tags){
        series.tags=['21 Speed Gears','26in Tyres','High Frame'];
        await sql('UPDATE catalog_series SET data=? WHERE id=?',[JSON.stringify(series),row.id]);
      }
    }
  }
}

export async function catalogCollections(sql){
  const series=(await sql('SELECT id,data FROM catalog_series ORDER BY id')).map(r=>({...JSON.parse(r.data),id:r.id}));
  const rows=await sql('SELECT g.id,g.name,g.mode,m.product FROM variation_groups g LEFT JOIN variation_members m ON m.group_id=g.id ORDER BY g.id,m.product');
  const byId=new Map();
  for(const {id,name,mode,product} of rows){
    if(!byId.has(id))byId.set(id,{id,name,mode,ids:[]});
    if(product!=null)byId.get(id).ids.push(product);
  }
  return {series,groups:[...byId.values()]};
}

export function selection(group,p){
  const colour=p.colors?.length===1 && p.colors[0].name;
  requireValue(validText(p.sku)&&validText(colour),'Complete the SKU and single color for '+p.name+'.');
  if(group.mode!=='color')requireValue(validText(p.model),'Enter a model for '+p.sku+'.');
  return JSON.stringify([...(group.mode==='color'?[]:[normalize(p.model)]),...(group.mode==='model'?[]:[normalize(colour)])]);
}

export async function saveCollection(sql,{kind,action,id,fields,previous},catalog,products){
  const old=catalog[kind].find(r=>r.id===id);
  requireValue(!id||old,'This record is no longer available.');
  if(old && previous)requireValue(JSON.stringify(old)===JSON.stringify(previous),'Record changed. Reopen it before saving.');
  if(action==='delete'){
    requireValue(old,'Record unavailable.');
    if(kind==='series')requireValue(!products.some(p=>p.seriesId===id),'Reassign linked products before deleting this Series.');
    await sql(kind==='series'?'DELETE FROM catalog_series WHERE id=?':'DELETE FROM variation_groups WHERE id=?',[id]);
    return;
  }
  requireValue(action==='save' && validText(fields?.name),'Enter a name.');
  const name=fields.name.trim();
  id=old?.id||randomUUID();
  if(kind==='series'){
    const {tags,bullets,specifications,faqs,metaDescription=old?.metaDescription ?? ''}=fields;
    const {warranty=old?.warranty??'',freeShipping=old?.freeShipping??false,emiAvailable=old?.emiAvailable??false}=fields;
    const boxDimensions=fields.boxDimensions===undefined?(old?old.boxDimensions:''):boxSizeCm(fields.boxDimensions);
    requireValue(boxDimensions!==null,'Enter positive dimensions in cm, for example 137 × 23 × 79.');
    requireValue(typeof warranty==='string'&&warranty.length<=80,'Enter a warranty label of up to 80 characters.');
    requireValue(typeof freeShipping==='boolean'&&typeof emiAvailable==='boolean','Choose whether to show EMI and free shipping.');
    requireValue(typeof metaDescription==='string','Enter a text meta description.');
    requireValue(Array.isArray(tags)&&tags.length===3&&tags.every(tag=>validText(tag)),'Enter exactly three non-empty Series tags.');
    requireValue(Array.isArray(bullets)&&bullets.every(b=>validText(b,2000)),'Complete each description bullet.');
    requireValue(Array.isArray(specifications)&&specifications.every(s=>validText(s?.name)&&validText(s?.value,4000)),'Complete each specification name and value.');
    requireValue(Array.isArray(faqs)&&faqs.every(f=>validText(f?.question,1000)&&validText(f?.answer,8000)),'Complete each FAQ question and answer.');
    const series={name,metaDescription:metaDescription.trim(),boxDimensions,warranty:warranty.trim(),freeShipping,emiAvailable,
      tags:tags.map(tag=>tag.trim()),bullets,specifications,faqs};
    await sql('INSERT INTO catalog_series(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',[id,JSON.stringify(series)]);
    return;
  }
  const {mode,ids}=fields;
  requireValue(['color','model','color_model'].includes(mode),'Choose a variation type.');
  requireValue(Array.isArray(ids)&&ids.length>0&&new Set(ids).size===ids.length,'Select existing products.');
  const keys=new Set();
  const members=ids.map(pid=>{
    const p=products.find(p=>p.id===pid);
    requireValue(p,'Product unavailable.');
    const other=catalog.groups.find(g=>g.id!==id && g.ids.includes(pid));
    requireValue(!other,p.sku+' already belongs to '+other?.name+'.');
    const key=selection({mode},p);
    requireValue(!keys.has(key),'Duplicate selectable combination for '+p.sku+'.');keys.add(key);
    return [pid,id,key];
  });
  await sql('INSERT INTO variation_groups(id,name,mode) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,mode=excluded.mode',[id,name,mode]);
  await sql('DELETE FROM variation_members WHERE group_id=?',[id]);
  for(const row of members)await sql('INSERT INTO variation_members(product,group_id,selection) VALUES(?,?,?)',row);
}

export async function saveIdentity(sql,p,products,catalog){
  const key=normalize(p.sku);
  const group=catalog.groups.find(g=>g.ids.includes(p.id));
  if(group){
    const value=selection(group,p);
    requireValue(!products.some(other=>other.id!==p.id&&group.ids.includes(other.id)&&selection(group,other)===value),'Color or model conflicts with another SKU in '+group.name+'.');
    await sql('UPDATE variation_members SET selection=? WHERE product=?',[value,p.id]);
  }
  await sql('INSERT INTO product_identity(product,sku_key,slug,series_id) VALUES(?,?,?,?) ON CONFLICT(product) DO UPDATE SET sku_key=excluded.sku_key,slug=excluded.slug,series_id=excluded.series_id',[p.id,key,p.slug,p.seriesId]);
}
