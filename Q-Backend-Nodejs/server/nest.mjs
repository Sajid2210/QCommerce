import './environment.mjs';
import {startMetaEvents} from './meta-events.mjs';
import {startPaymentChecks} from './payments.mjs';
import {startOrderEmails} from './order-mail.mjs';
import 'reflect-metadata';
import {Controller,Module,All,Req,Res} from '@nestjs/common';
import {NestFactory} from '@nestjs/core';
import {initialize,postgres} from './database.mjs';
import {commerce} from './commerce.mjs';
import {api,failure} from './http.mjs';

const db=await postgres(process.env.DATABASE_URL);
await initialize(db);
const shop=commerce(db);
const stopMail=startOrderEmails(db);
const stopMeta=startMetaEvents(db);
const stopPayments=startPaymentChecks(shop.payments);
class CommerceController {
  async handle(req,res){
    try{
      const path=new URL(req.originalUrl,'http://localhost').pathname.slice(4);
      const result=await api(shop,req,res,req.method,path,req.body,process.env.NODE_ENV==='production');
      if(!res.writableEnded)res.json(result);
    } catch(e){failure(res,e)}
  }
}
Controller('api')(CommerceController);
const proto=CommerceController.prototype;
Req()(proto,'handle',0);
Res()(proto,'handle',1);
All('*path')(proto,'handle',Object.getOwnPropertyDescriptor(proto,'handle'));
class StoreModule { async onApplicationShutdown(){await stopPayments();await stopMail();await stopMeta();await db.close()} }
Module({controllers:[CommerceController]})(StoreModule);
const app=await NestFactory.create(StoreModule);
app.enableShutdownHooks();
await app.listen(Number(process.env.PORT??3000),'0.0.0.0');
