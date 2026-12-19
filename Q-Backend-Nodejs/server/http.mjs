import {catalogCsv} from './ad-tools.mjs';
import {lookupPin} from './pincode.mjs';
import {metaContext} from './meta-events.mjs';
import {productReviews} from './products.mjs';
import {RequestError} from './commerce.mjs';

export async function api(shop,req,res,method,path,body,secure=false){
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(method==='GET' && path==='/products')return shop.products();
  if(method==='GET' && path==='/content')return shop.content();
  if(method==='GET' && /^\/media\/[a-f0-9]{64}$/.test(path))return shop.media(path.slice(7),res);
  if(method==='GET' && path==='/storefront')return shop.storefront();
  if(method==='GET' && path==='/meta/catalog.csv'){
    res.setHeader('Content-Type','text/csv; charset=utf-8');res.end(await catalogCsv(shop));return;
  }
  const pin=method==='GET' && path.match(/^\/pincode\/([1-9]\d{5})$/)?.[1];
  if(pin){
    const place=lookupPin(pin);
    if(!place)throw new RequestError(404,'PIN code not found. Enter city and state manually.');
    res.setHeader('Cache-Control','public, max-age=86400');
    return place;
  }
  const reviewPath=method==='GET' && path.match(/^\/products\/(\d+)\/reviews$/);
  if(reviewPath){
    const p=(await shop.products()).find(item=>item.id===Number(reviewPath[1]));
    if(!p)throw new RequestError(404,'Product unavailable.');
    return productReviews(shop,p);
  }
  const returned=method==='POST' && path.match(/^\/payments\/payu-return\/([a-f0-9]{24})$/);
  if(returned){
    // The browser return is navigation only. Payment status comes from PayU's verify API.
    res.statusCode=303;res.setHeader('Location','/checkout?payment='+returned[1]);res.end();return;
  }
  const receipt=method==='GET' && path.match(/^\/receipt\/([a-f0-9-]{36})$/);
  const reading=!!receipt || method==='GET' && ['/cart','/cart/offers','/cart/summary','/checkout/summary','/address','/orders','/customer'].includes(path);
  const writing=method==='POST' && ['/checkout/lead','/address','/cart/items','/cart/import','/orders','/reviews','/questions','/payments/start','/payments/check','/customer/lookup','/customer/send','/customer/verify','/customer/change/send','/customer/change/verify','/customer/logout'].includes(path);
  const tracking = method==='POST' && path==='/meta/activity';
  if(!reading&&!writing&&!tracking)throw new RequestError(404,'Unknown endpoint.');
  if(tracking){
    if(!req.headers['content-type']?.startsWith('application/json') || req.headers['sec-fetch-site']==='cross-site')throw new RequestError(403,'Expected same-site JSON.');
    const context=metaContext(req,body?.tracking);
    if(!context)return {};
    if(body.name==='ViewContent')return shop.trackView(body.product,context);
    if(body.name!=='InitiateCheckout')throw new RequestError(400,'Unknown activity.');
    const session=await shop.session(req.headers.cookie);
    return shop.trackCheckout(session.id,body.coupon,context);
  }
  if(writing && (!req.headers['content-type']?.startsWith('application/json')||req.headers['sec-fetch-site']==='cross-site'))throw new RequestError(403,'Send a same-site JSON request.');
  if(path==='/questions')return shop.addQuestion(body);
  const session=await shop.session(req.headers.cookie);
  if(session.token)res.setHeader('Set-Cookie','quesec_cart='+session.token+'; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000'+(secure?'; Secure':''));
  const token=(req.headers.cookie||'').match(/(?:^|;\s*)quesec_customer=([a-f0-9]{64})(?:;|$)/)?.[1];
  if(path==='/reviews')return shop.addReview(body,session.id,token);
  const ip=req.socket?.remoteAddress||'local';
  function authCookie(value){
    const previous=res.getHeader('Set-Cookie')||[];
    res.setHeader('Set-Cookie',[].concat(previous,'quesec_customer='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+(value?'2592000':'0')+(secure?'; Secure':'')));
  }
  if(path==='/payments/start')return shop.payments.start(session.id,body||{},token,metaContext(req,body?.tracking));
  if(path==='/payments/check')return shop.payments.check(body?.id||'',session.id,body?.proof);
  if(receipt)return shop.receipt(session.id,receipt[1]);
  if(path==='/customer')return {email:(await shop.customers.current(session.id,token))?.email||null};
  if(path==='/customer/lookup')return shop.customers.lookup(body?.email,ip,session.id);
  if(path==='/customer/send'||path==='/customer/change/send')return shop.customers.issue(session.id,token,body?.email,ip,path.includes('/change/'));
  if(path==='/customer/verify'||path==='/customer/change/verify'){
    const result=await shop.customers.verify(session.id,token,body,ip,path.includes('/change/'));
    authCookie(result.token);return {email:result.email};
  }
  if(path==='/customer/logout'){await shop.customers.logout(session.id,token);authCookie('');return {}}
  if(path==='/checkout/lead')return shop.captureLead(session.id,body);
  if(path==='/address')return reading ? shop.address(session.id) : shop.saveAddress(session.id,body,token);
  if(path==='/cart/offers')return shop.offers(session.id);
  if(path==='/cart/summary'||path==='/checkout/summary')return shop.purchaseSummary(session.id,path==='/checkout/summary',token);
  if(path==='/cart')return shop.cart(session.id);
  if(path==='/cart/import')return shop.importCart(session.id,body?.items);
  if(path==='/cart/items')return shop.change(session.id,body?.id,body?.delta,body?.color,metaContext(req,body?.tracking),body?.buyNow===true && body.delta===1);
  if(reading)return shop.customers.orders(session.id,token);
  if(!body?.useSavedAddress)throw new RequestError(400,'Save a delivery address before placing an order.');
  return shop.checkout(session.id,body,token);
}
export function failure(res,e){
  const status=e instanceof RequestError?e.status:500;
  if(status===500)console.error('Store request failed:',e.name);
  res.statusCode=status;
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.end(JSON.stringify({message:status===500?'Store temporarily unavailable.':e.message}));
}
