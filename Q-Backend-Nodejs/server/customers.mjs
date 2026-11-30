import {sendStoreEmail} from './mail.mjs';
import {createHash,randomBytes,randomInt,randomUUID,scryptSync,timingSafeEqual} from 'node:crypto';
import {RequestError} from './commerce.mjs';

const minute=60000, lifetime=10*minute;
const hash=value=>createHash('sha256').update(value).digest('hex');
const fail=(status,message)=>{throw new RequestError(status,message)};
export function canonicalEmail(value){
  const email=typeof value==='string'?value.trim().toLowerCase():'';
  if(email.length>254||!/^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/.test(email))fail(400,'Enter a valid email address.');
  return email;
}

export async function linkPurchase(sql,purchase,email){
  const key=canonicalEmail(email);
  const [customer]=await sql('INSERT INTO customers(id,email) VALUES(?,?) ON CONFLICT(email) DO UPDATE SET email=excluded.email RETURNING id',[randomUUID(),key]);
  await sql('INSERT INTO customer_orders(purchase,customer) VALUES(?,?)',[purchase,customer.id]);
}

export async function initializeCustomers(sql){
  for(const statement of [
    'CREATE TABLE IF NOT EXISTS customers(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE)',
    'CREATE TABLE IF NOT EXISTS customer_orders(purchase TEXT PRIMARY KEY REFERENCES purchases(id),customer TEXT NOT NULL REFERENCES customers(id))',
    'CREATE INDEX IF NOT EXISTS orders_by_customer ON customer_orders(customer)',
    'CREATE TABLE IF NOT EXISTS customer_sessions(token TEXT PRIMARY KEY,cart TEXT NOT NULL,customer TEXT NOT NULL REFERENCES customers(id),expires BIGINT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS customer_codes(slot TEXT PRIMARY KEY,customer TEXT NOT NULL REFERENCES customers(id),email TEXT NOT NULL,target TEXT NOT NULL,salt TEXT NOT NULL,proof TEXT NOT NULL,attempts INTEGER NOT NULL,expires BIGINT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS customer_limits(bucket TEXT PRIMARY KEY,count INTEGER NOT NULL,expires BIGINT NOT NULL)'
  ])await sql(statement);
  const migrated=await sql("INSERT INTO store_migrations(name) VALUES('purchase-customers-v1') ON CONFLICT(name) DO NOTHING RETURNING name");
  if(migrated.length)for(const p of await sql('SELECT id,shipping FROM purchases')){
    const email=JSON.parse(p.shipping).email;
    try{canonicalEmail(email)}catch{continue}
    await linkPurchase(sql,p.id,email);
  }
}

async function sendEmail(email,code){
  return sendStoreEmail({to:email,subject:'Your Quesec Rides verification code',text:'Your verification code is '+code+'. It expires in 10 minutes. If you did not request this, ignore this email.'});
}

export function customerAccounts(db,deliver=sendEmail,now=Date.now){
  const read=async(sql,cart,token)=>{
    if(!token)return null;
    const [row]=await sql('SELECT c.id,c.email FROM customer_sessions s JOIN customers c ON c.id=s.customer WHERE s.token=? AND s.cart=? AND s.expires>?',[hash(token),cart,now()]);
    return row||null;
  };
  async function limit(key,count,period){
    const time=now();
    const allowed=await db.transaction(async sql=>{
      await sql('DELETE FROM customer_limits WHERE expires<=?',[time]);
      return sql('INSERT INTO customer_limits(bucket,count,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=customer_limits.count+1 WHERE customer_limits.count<? RETURNING count',[hash(key),time+period,count]);
    });
    if(!allowed.length)fail(429,'Please wait before trying again.');
  }
  function slot(cart,change){return hash(cart+(change?':change':':login'))}
  async function session(sql,cart,id){
    const token=randomBytes(32).toString('hex');
    await sql('DELETE FROM customer_sessions WHERE expires<=? OR cart=?',[now(),cart]);
    await sql('INSERT INTO customer_sessions(token,cart,customer,expires) VALUES(?,?,?,?)',[hash(token),cart,id,now()+30*24*60*minute]);
    return token;
  }
  return {read,current:(cart,token)=>read(db.sql,cart,token),
    async lookup(email,ip,cart){
      await limit('lookup-device'+cart,20,minute);await limit('lookup-network'+ip,180,minute);
      return {exists:(await db.sql('SELECT id FROM customers WHERE email=?',[canonicalEmail(email)])).length>0};
    },
    async issue(cart,token,input,ip,change=false){
      const target=canonicalEmail(input);
      if(deliver===sendEmail&&(!process.env.RESEND_API_KEY||!process.env.CUSTOMER_OTP_FROM))fail(503,'Email verification is not configured yet.');
      const current=await read(db.sql,cart,token);
      if(change&&!current)fail(401,'Log in first.');
      await limit('send-network'+ip,60,60*minute);
      await limit('send-device'+cart,10,60*minute);
      await limit('send-cooldown'+target,1,minute);
      await limit('send-mailbox'+target,6,60*minute);
      if(change){
        if(current.email===target)fail(400,'Enter a different email address.');
        await limit('change-current'+current.id,1,minute);
      }
      const [owner]=await db.sql('SELECT id,email FROM customers WHERE email=?',[target]);
      if(change&&owner)fail(409,'This email is already in use.');
      const account=change?current:owner;
      const first=String(randomInt(100000,1000000)),second=change?String(randomInt(100000,1000000)):'';
      const salt=randomBytes(16).toString('hex'),proof=scryptSync(first+second,salt,32).toString('hex');
      await db.transaction(async sql=>{
        await sql('DELETE FROM customer_codes WHERE expires<=? OR slot=?',[now(),slot(cart,change)]);
        if(account)await sql('INSERT INTO customer_codes(slot,customer,email,target,salt,proof,attempts,expires) VALUES(?,?,?,?,?,?,5,?)',[slot(cart,change),account.id,account.email,target,salt,proof,now()+lifetime]);
      });
      if(account){
        // Respond uniformly for login, including unregistered addresses and provider failures.
        const delivery=Promise.all([deliver(account.email,first),...(change?[deliver(target,second)]:[])]);
        if(change)await delivery.catch(()=>fail(503,'Email delivery failed. Please retry.'));
        else void delivery.catch(()=>console.error('Customer verification email delivery failed.'));
      }
      return {sent:true};
    },
    async verify(cart,token,body,ip,change=false){
      await limit('verify-network'+ip,120,10*minute);await limit('verify-device'+cart,30,10*minute);
      const target=canonicalEmail(body?.email),key=slot(cart,change);
      const result=await db.transaction(async sql=>{
        const [code]=await sql('UPDATE customer_codes SET attempts=attempts-1 WHERE slot=? AND target=? AND attempts>0 AND expires>? RETURNING *',[key,target,now()]);
        if(!code)return null;
        const submitted=String(body.code||'')+(change?String(body.newCode||''):'');
        if(!new RegExp(change?'^[0-9]{12}$':'^[0-9]{6}$').test(submitted)||!timingSafeEqual(scryptSync(submitted,code.salt,32),Buffer.from(code.proof,'hex')))return null;
        const [owner]=await sql('UPDATE customers SET email=email WHERE id=? AND email=? RETURNING id,email',[code.customer,code.email]);
        if(!owner)return null;
        if(change){
          const current=await read(sql,cart,token);
          if(current?.id!==owner.id)return null;
          if((await sql('SELECT id FROM customers WHERE email=?',[target])).length)fail(409,'This email is already in use.');
          await sql('UPDATE customers SET email=? WHERE id=?',[target,owner.id]);
          await sql('DELETE FROM customer_sessions WHERE customer=?',[owner.id]);
          await sql('DELETE FROM customer_codes WHERE customer=?',[owner.id]);
        }else await sql('DELETE FROM customer_codes WHERE slot=?',[key]);
        return {email:target,token:await session(sql,cart,owner.id)};
      });
      if(!result)fail(400,'Invalid or expired verification code.');
      return result;
    },
    async logout(cart,token){
      await db.transaction(async sql=>{
        await sql('DELETE FROM customer_sessions WHERE token=?',[hash(token||'')]);
        await sql('DELETE FROM customer_codes WHERE slot IN (?,?)',[slot(cart,false),slot(cart,true)]);
        await sql('DELETE FROM delivery_addresses WHERE cart=?',[cart]);
      });
      return {};
    },
    async orders(cart,token){
      const user=await read(db.sql,cart,token);
      if(!user)fail(401,'Log in to view your orders.');
      const rows=await db.sql("SELECT p.id,p.placed_at,p.total,p.shipping,p.items,COALESCE(f.status,'Placed') AS status FROM purchases p JOIN customer_orders o ON o.purchase=p.id LEFT JOIN fulfillment f ON f.purchase=p.id WHERE o.customer=? ORDER BY p.placed_at DESC",[user.id]);
      return rows.map(row=>({...row,shipping:JSON.parse(row.shipping),items:JSON.parse(row.items)}));
    }
  };
}
