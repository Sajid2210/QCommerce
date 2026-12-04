import { collectionPath, sorts } from './catalog.mjs';
import { storeProps } from './store-props';
import { relatedShelf } from './shelves.mjs';

export async function catalogProps(context){
  const result=await storeProps(context);
  if(result.props.unavailable)return result;
  const path=context.resolvedUrl.split('?')[0].replace(/\/$/,'');
  const {products,content}=result.props;
  const category=content.categories.find(c=>collectionPath(c,content.categories)===path);
  if(category||path==='/catalog'){
    return {props:{...result.props,category:category||null,type:category?.title||'All products',
      order:Object.hasOwn(sorts,context.query.sort)?context.query.sort:'featured',
      page:Math.max(1,parseInt(context.query.page,10)||1)}};
  }
  const product=products.find(p=>p.path===path);
  if(!product){
    const destination=content.redirects?.[path];
    return destination?{redirect:{destination,permanent:false}}:{notFound:true};
  }
  const origin=process.env.STORE_ORIGIN||'http://127.0.0.1:3000';
  const res=await fetch(origin+'/api/products/'+product.id+'/reviews',{cache:'no-store'});
  if(!res.ok)throw Error('Unable to load product reviews');
  return {props:{...result.props,productId:product.id,shelves:{related:relatedShelf(products,product)},reviews:await res.json()}};
}
