import './environment.mjs';
import {startMetaEvents} from './meta-events.mjs';
import {startPaymentChecks} from './payments.mjs';
import {startOrderEmails} from './order-mail.mjs';
import {localDatabasePath} from './paths.mjs';
import http from 'node:http';
import {mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sqlite} from './database.mjs';
import {commerce,RequestError} from './commerce.mjs';
import {api,failure} from './http.mjs';
import {centralHandler,isAdminAsset} from './central.mjs';
export async function localServer(filename) {
  await mkdir(dirname(resolve(filename)),{recursive:true});
  const db=await sqlite(filename);
  const origin='http://127.0.0.1:'+(process.env.PORT??3000);
  const admin=await centralHandler(db,origin,({username,password})=>
    console.log('Save your Q-central login.\nAdmin ID: '+username+'\nPassword: '+password));
  const shop=commerce(db);
  const stopMail=startOrderEmails(db);
  const stopMeta=startMetaEvents(db);
  const stopPayments=startPaymentChecks(shop.payments);
  const server=http.createServer(async(req,res)=>{
    try {
      const path=new URL(req.url,'http://localhost').pathname;
      if(path.startsWith('/api/')){
        let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>16384)throw new RequestError(413,'Request too large.')}
        let body;if(raw&&!path.startsWith('/api/payments/payu-return/')){try{body=JSON.parse(raw)}catch{throw new RequestError(400,'Invalid JSON.')}}
        const result=await api(shop,req,res,req.method,path.slice(4),body);
        if(res.writableEnded)return;
        res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(result));return;
      }
      if(path.startsWith('/media/') || path.startsWith('/payments/') || (path!=='/' && isAdminAsset(path)) || path.startsWith('/admin/') ||
         (path==='/' && req.method==='GET' && req.headers.accept?.includes('text/html'))){
        return await admin(req,res);
      }
      if(path==='/' && req.method==='GET'){
        res.setHeader('Content-Type','application/json; charset=utf-8');
        res.end(JSON.stringify({service:'Q-Backend-Nodejs'}));return;
      }
      throw new RequestError(404,'Unknown endpoint.');
    }catch(e){failure(res,e)}
  });
  server.on('close',async()=>{await stopPayments();await stopMail();await stopMeta();await db.close()});
  return server;
}
if(resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const server=await localServer(localDatabasePath());
  server.listen(Number(process.env.PORT??3000),'127.0.0.1',()=>console.log('Quesec backend: http://127.0.0.1:'+server.address().port));
}
