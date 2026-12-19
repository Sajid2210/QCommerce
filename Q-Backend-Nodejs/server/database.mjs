import {initializeCustomers} from './customers.mjs';
import {initializeCoupons} from './cart-offers.mjs';
import {leadEmailDelayMs} from './order-mail.mjs';
import {initializeCatalog} from './catalog-management.mjs';
import {sampleReviews} from './sample-reviews.mjs';
import {initializeContent} from './content.mjs';
import { readFile } from 'node:fs/promises';

export async function initialize(db) {
  const catalog = JSON.parse(await readFile(new URL('./catalog.json', import.meta.url), 'utf8'));
  await db.transaction(async sql => {
    for (const statement of [
      'CREATE TABLE IF NOT EXISTS central_ad_presets(category TEXT PRIMARY KEY,data TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS central_ads (id TEXT PRIMARY KEY,name TEXT NOT NULL,state TEXT NOT NULL,created BIGINT NOT NULL,campaign TEXT,ad TEXT,detail TEXT)',
      'CREATE TABLE IF NOT EXISTS meta_event_queue (id TEXT PRIMARY KEY,payload TEXT NOT NULL,next_attempt BIGINT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0)',
      'CREATE INDEX IF NOT EXISTS meta_events_due ON meta_event_queue(next_attempt)',
      'CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY, data TEXT NOT NULL, price INTEGER NOT NULL CHECK(price >= 0), stock INTEGER NOT NULL CHECK(stock >= 0))',
      'CREATE TABLE IF NOT EXISTS carts (id TEXT PRIMARY KEY)',
      'CREATE TABLE IF NOT EXISTS checkout_leads (id TEXT PRIMARY KEY,cart TEXT UNIQUE NOT NULL REFERENCES carts(id),name TEXT NOT NULL,phone TEXT NOT NULL,items TEXT NOT NULL,created BIGINT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS lead_mail (id TEXT PRIMARY KEY,body TEXT NOT NULL,next_attempt BIGINT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0)',
      'CREATE INDEX IF NOT EXISTS pending_lead_mail ON lead_mail(next_attempt) WHERE attempts<8',
      'CREATE TABLE IF NOT EXISTS product_questions (id TEXT PRIMARY KEY, product INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE, name TEXT NOT NULL, phone TEXT NOT NULL, question TEXT NOT NULL, created_at TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS product_reviews (id TEXT PRIMARY KEY, product INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE, name TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL, half_stars INTEGER NOT NULL CHECK(half_stars BETWEEN 1 AND 10), created_at TEXT NOT NULL)',
      'CREATE INDEX IF NOT EXISTS product_reviews_recent ON product_reviews(product, created_at DESC)',
      'CREATE TABLE IF NOT EXISTS delivery_addresses (cart TEXT PRIMARY KEY REFERENCES carts(id) ON DELETE CASCADE, data TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS cart_imports (cart TEXT PRIMARY KEY REFERENCES carts(id))',
      'CREATE TABLE IF NOT EXISTS cart_items (cart TEXT REFERENCES carts(id), product INTEGER REFERENCES products(id), quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 99), PRIMARY KEY(cart, product))',
      'CREATE TABLE IF NOT EXISTS purchases (id TEXT PRIMARY KEY, cart TEXT NOT NULL REFERENCES carts(id), request_key TEXT NOT NULL, placed_at TEXT NOT NULL, total INTEGER NOT NULL, shipping TEXT NOT NULL, items TEXT NOT NULL, UNIQUE(cart,request_key))',
      `CREATE TABLE IF NOT EXISTS review_purchases (
        review TEXT PRIMARY KEY REFERENCES product_reviews(id) ON DELETE CASCADE,
        purchase TEXT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
        product INTEGER NOT NULL, UNIQUE(purchase,product)
      )`,
      'CREATE TABLE IF NOT EXISTS payment_attempts (id TEXT PRIMARY KEY,cart TEXT NOT NULL REFERENCES carts(id),request_key TEXT NOT NULL,method TEXT NOT NULL,amount INTEGER NOT NULL,snapshot TEXT NOT NULL,gateway TEXT NOT NULL,status TEXT NOT NULL,placed TEXT,created BIGINT NOT NULL,next_check BIGINT NOT NULL,UNIQUE(cart,request_key,method))',
      'CREATE INDEX IF NOT EXISTS pending_payment_checks ON payment_attempts(status,next_check)',
      'CREATE TABLE IF NOT EXISTS order_email_queue (purchase TEXT PRIMARY KEY REFERENCES purchases(id),next_attempt BIGINT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0)',
      'CREATE TABLE IF NOT EXISTS archived_orders (purchase TEXT PRIMARY KEY REFERENCES purchases(id))',
      'CREATE TABLE IF NOT EXISTS owner_email_queue (purchase TEXT PRIMARY KEY REFERENCES purchases(id),next_attempt BIGINT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0)',
      'CREATE TABLE IF NOT EXISTS fulfillment (purchase TEXT PRIMARY KEY REFERENCES purchases(id), status TEXT NOT NULL)'
    ]) await sql(statement);
    await sql('CREATE TABLE IF NOT EXISTS ad_order_sources(purchase TEXT PRIMARY KEY REFERENCES purchases(id),campaign TEXT NOT NULL,adset TEXT NOT NULL,ad TEXT NOT NULL)');
    await sql('CREATE TABLE IF NOT EXISTS ad_creative_ids(ad TEXT PRIMARY KEY,adset TEXT NOT NULL,campaign TEXT NOT NULL)');
    await sql('CREATE TABLE IF NOT EXISTS ad_experiments(signature TEXT PRIMARY KEY,name TEXT NOT NULL,study TEXT,first_campaign TEXT NOT NULL,second_campaign TEXT NOT NULL,starts BIGINT NOT NULL,ends BIGINT NOT NULL)');
    await sql('CREATE TABLE IF NOT EXISTS ad_spend_alerts(campaign TEXT PRIMARY KEY,amount INTEGER NOT NULL)');
    await sql("CREATE TABLE IF NOT EXISTS cart_lines (cart TEXT REFERENCES carts(id), product INTEGER REFERENCES products(id), color TEXT NOT NULL DEFAULT '', quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 99), PRIMARY KEY(cart,product,color))");
    await sql('CREATE TABLE IF NOT EXISTS store_migrations (name TEXT PRIMARY KEY)');
    const confirmation=await sql("INSERT INTO store_migrations(name) VALUES('review-publication-confirmation') ON CONFLICT(name) DO NOTHING RETURNING name");
    if(confirmation.length){
      await sql('ALTER TABLE product_reviews ADD COLUMN customer_confirmed INTEGER NOT NULL DEFAULT 0 CHECK(customer_confirmed IN (0,1))');
    }
    const sellerBadge=await sql("INSERT INTO store_migrations(name) VALUES('review-verified-seller') ON CONFLICT(name) DO NOTHING RETURNING name");
    if(sellerBadge.length){
      await sql('ALTER TABLE product_reviews ADD COLUMN verified_seller INTEGER NOT NULL DEFAULT 0 CHECK(verified_seller IN (0,1))');
    }
    const delayedLeads=await sql("INSERT INTO store_migrations(name) VALUES('delayed-lead-mail') ON CONFLICT(name) DO NOTHING RETURNING name");
    if(delayedLeads.length){
      // Older versions left queued mail behind on conversion and scheduled new leads immediately.
      await sql("DELETE FROM lead_mail WHERE NOT EXISTS (SELECT 1 FROM checkout_leads l WHERE l.id=lead_mail.id AND l.name<>'')");
      await sql(`UPDATE lead_mail SET next_attempt=l.created+?
        FROM checkout_leads l WHERE l.id=lead_mail.id AND lead_mail.next_attempt<l.created+?`,[leadEmailDelayMs,leadEmailDelayMs]);
    }
    const migration = await sql("INSERT INTO store_migrations(name) VALUES('cart-colors') ON CONFLICT(name) DO NOTHING RETURNING name");
    if (migration.length) await sql("INSERT INTO cart_lines(cart,product,quantity) SELECT cart,product,quantity FROM cart_items");
    const seedCatalog = await sql("INSERT INTO store_migrations(name) VALUES('initial-product-catalog') ON CONFLICT(name) DO NOTHING RETURNING name");
    for (const p of catalog) {
      if (seedCatalog.length) await sql('INSERT INTO products(id,data,price,stock) VALUES(?,?,?,?) ON CONFLICT(id) DO NOTHING',[p.id,JSON.stringify(p),p.price,12]);
      const [row] = await sql('SELECT data FROM products WHERE id=?',[p.id]);
      if (!row) continue;
      const stored = JSON.parse(row.data);
      if (stored.name !== p.name || ('mrp' in stored && 'emiAvailable' in stored && 'colors' in stored)) continue;
      const updated = {mrp:p.mrp, emiAvailable:p.emiAvailable, colors:p.colors, ...stored};
      await sql('UPDATE products SET data=? WHERE id=? AND data=?',[JSON.stringify(updated),p.id,row.data]);
    }
    await initializeContent(sql,catalog);
    const seedReviews=await sql("INSERT INTO store_migrations(name) VALUES('editable-sample-reviews') ON CONFLICT(name) DO NOTHING RETURNING name");
    if(seedReviews.length){
      for(const row of await sql('SELECT id,data FROM products')){
        const key=JSON.parse(row.data).reviewName;
        const samples=Object.hasOwn(sampleReviews,key)?sampleReviews[key]:[];
        for(const [index,[name,stars,title,description]] of samples.entries()){
          const id='sample-'+row.id+'-'+String(samples.length-index).padStart(4,'0');
          await sql('INSERT INTO product_reviews(id,product,name,title,description,half_stars,created_at) VALUES(?,?,?,?,?,?,?)',[id,row.id,name,title,description,stars*2,'']);
        }
      }
    }
    await initializeCatalog(sql);
    await initializeCoupons(sql);
    await initializeCustomers(sql);
  });
}

export async function postgres(url) {
  if (!url) throw new Error('DATABASE_URL is required');
  const { MikroORM } = await import('@mikro-orm/postgresql');
  const orm = await MikroORM.init({ clientUrl:url, entities:[], discovery:{warnWhenNoEntities:false}, allowGlobalContext:false });
  const run = em => (query,params=[]) => em.getConnection().execute(query,params,'all',em.getTransactionContext());
  return {sql:run(orm.em),transaction:fn=>orm.em.fork().transactional(em=>fn(run(em))),close:()=>orm.close(true)};
}

export async function sqlite(filename) {
  const {DatabaseSync}=await import('node:sqlite');
  const conn=new DatabaseSync(filename);
  conn.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000');
  const run=(query,params=[])=>conn.prepare(query).all(...params);
  let tail=Promise.resolve();
  function schedule(job){const next=tail.then(job);tail=next.catch(()=>{});return next}
  return {
    sql:(query,params)=>schedule(()=>run(query,params)),
    transaction:fn=>schedule(async()=>{
      conn.exec('BEGIN IMMEDIATE');
      try{const result=await fn(run);conn.exec('COMMIT');return result}
      catch(error){conn.exec('ROLLBACK');throw error}
    }),
    close:()=>conn.close()
  };
}
