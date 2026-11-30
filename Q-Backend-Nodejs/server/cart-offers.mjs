const starterCoupons = [
  {code:'AVENUE500', sku:'AV-TEA', kind:'flat', value:500},
  {code:'TEMPO7', sku:'TP-M', kind:'percent', value:7},
  {code:'RELAY1500', sku:'RE-OLV', kind:'flat', value:1500},
  {code:'TRAIL5', category:'mountain', kind:'percent', value:5},
  {code:'CITY350', category:'city', kind:'flat', value:350},
  {code:'GEAR10', category:'accessories', kind:'percent', value:10}
];

export async function initializeCoupons(sql) {
  await sql(`CREATE TABLE IF NOT EXISTS cart_coupons (
    code TEXT PRIMARY KEY,
    product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
    category_id TEXT,
    kind TEXT NOT NULL CHECK (kind IN ('flat','percent')),
    amount INTEGER NOT NULL CHECK (amount > 0 AND (kind <> 'percent' OR amount <= 100)),
    CHECK ((product_id IS NULL) <> (category_id IS NULL))
  )`);
  const schedule=await sql("INSERT INTO store_migrations(name) VALUES('coupon-schedule') ON CONFLICT(name) DO NOTHING RETURNING name");
  if(schedule.length){
    await sql('ALTER TABLE cart_coupons ADD COLUMN starts_at TEXT');
    await sql('ALTER TABLE cart_coupons ADD COLUMN ends_at TEXT');
  }
  const migrated=await sql("INSERT INTO store_migrations(name) VALUES('scoped-cart-coupons') ON CONFLICT(name) DO NOTHING RETURNING name");
  if(!migrated.length)return;
  const products=await sql('SELECT product,sku_key FROM product_identity');
  const bySku=new Map(products.map(p=>[p.sku_key,p.product]));
  const [content]=await sql('SELECT data FROM store_content WHERE id=1');
  const categories=JSON.parse(content.data).categories;
  for(const offer of starterCoupons){
    const productId=offer.sku?bySku.get(offer.sku.toLowerCase()):null;
    if(offer.sku && productId==null)continue;
    if(offer.category && !categories.some(c=>c.id===offer.category))continue;
    await sql('INSERT INTO cart_coupons(code,product_id,category_id,kind,amount) VALUES(?,?,?,?,?)',
      [offer.code,productId,offer.category??null,offer.kind,offer.value]);
  }
}

async function couponRules(sql,categories) {
  const now=new Date().toISOString();
  const rows=await sql('SELECT c.*,p.data AS product_data FROM cart_coupons c LEFT JOIN products p ON c.product_id=p.id WHERE (c.starts_at IS NULL OR c.starts_at<=?) AND (c.ends_at IS NULL OR c.ends_at>?) ORDER BY c.code',[now,now]);
  return rows.flatMap(rule=>{
    const productOffer=rule.product_id!=null;
    const target=productOffer?JSON.parse(rule.product_data).name:categories.get(rule.category_id)?.title;
    if(!target)return [];
    const value=rule.kind==='percent'?rule.amount+'%':'\u20b9'+rule.amount.toLocaleString('en-IN');
    return [{...rule,title:value+' off',detail:productOffer?'On '+target+'.':'On products in '+target+'.'}];
  });
}

function categoryScope(category) {
  return category?[category.id,...(category.parent?[category.parent]:[])]:[];
}

export async function attachProductCoupons(sql,products,categoryList) {
  const categories=new Map(categoryList.map(c=>[c.id,c]));
  const byProduct=new Map(),byCategory=new Map();
  for(const rule of await couponRules(sql,categories)){
    const index=rule.product_id!=null?byProduct:byCategory;
    const id=rule.product_id??rule.category_id;
    if(!index.has(id))index.set(id,[]);
    index.get(id).push({code:rule.code,title:rule.title,description:rule.detail});
  }
  return products.map(p=>({...p,coupons:[
    ...(byProduct.get(p.id)||[]),
    ...categoryScope(categories.get(p.categoryId)).flatMap(id=>byCategory.get(id)||[])
  ]}));
}

export async function cartOffers(sql,rows) {
  const [content]=await sql('SELECT data FROM store_content WHERE id=1');
  const categories=new Map(JSON.parse(content.data).categories.map(c=>[c.id,c]));
  const rules=await couponRules(sql,categories);
  const productTotals=new Map(),categoryTotals=new Map();
  function add(totals,id,amount){totals.set(id,(totals.get(id)||0)+amount)}
  for(const row of rows){
    const total=row.price*row.quantity;
    add(productTotals,row.id,total);
    const category=categories.get(JSON.parse(row.data).categoryId);
    for(const id of categoryScope(category))add(categoryTotals,id,total);
  }
  const coupons=[];
  for(const rule of rules){
    const productOffer=rule.product_id!=null;
    const eligible=(productOffer?productTotals.get(rule.product_id):categoryTotals.get(rule.category_id))||0;
    const percentage=rule.kind==='percent';
    const saving=percentage?Math.round(eligible*rule.amount/100):Math.min(rule.amount,eligible);
    coupons.push({
      code:rule.code,
      title:rule.title,
      detail:rule.detail,
      discount:saving
    });
  }
  return {coupons};
}
