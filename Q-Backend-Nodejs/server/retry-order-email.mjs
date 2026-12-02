import './environment.mjs';
import {access} from 'node:fs/promises';
import {postgres,sqlite} from './database.mjs';
import {localDatabasePath} from './paths.mjs';

const purchase=process.argv[2];
if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(purchase||''))throw Error('Pass the failed order UUID.');
if(!process.env.DATABASE_URL)await access(localDatabasePath());
const db=process.env.DATABASE_URL?await postgres(process.env.DATABASE_URL):await sqlite(localDatabasePath());
try{
  const rows=await db.sql('UPDATE order_email_queue SET attempts=0,next_attempt=? WHERE purchase=? AND attempts>=8 RETURNING purchase',[Date.now(),purchase]);
  console.log(rows.length?'Queued for the order email worker.':'No exhausted confirmation found for this order.');
}finally{await db.close();}
