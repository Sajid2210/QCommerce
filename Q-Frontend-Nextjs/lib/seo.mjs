import { collectionPath, photo } from './catalog.mjs';

export const siteUrl = 'https://quesecrides.com';
export const absoluteUrl = path => new URL(path, siteUrl).href;

export function storeSeo(route, props) {
  if (!props.content || props.unavailable) return null;
  const categories = props.content.categories;
  if (route === '/') {
    const url = absoluteUrl('/');
    return {url, nodes:[
      {'@type':'Organization', '@id':url+'#organization', name:'Quesec Rides', legalName:'Kai Trading', url},
      {'@type':'WebSite', name:'Quesec Rides', url, publisher:{'@id':url+'#organization'}}
    ]};
  }
  const product = props.productId == null ? null : props.products.find(p => p.id === props.productId);
  const category = product ? categories.find(c => c.id === product.categoryId) : props.category;
  if (!category || props.order && props.order !== 'featured' || props.page > 1) return null;
  const crumbs = [['Home','/']];
  const parent = categories.find(c => c.id === category.parent);
  if (parent) crumbs.push([parent.title, collectionPath(parent,categories)]);
  crumbs.push([category.title, collectionPath(category,categories)]);
  if (product) crumbs.push([product.name, product.path]);
  const url = absoluteUrl(crumbs.at(-1)[1]);
  const entity = product ? {
    '@type':'Product', name:product.name, sku:product.sku || undefined, url,
    image:product.images?.length ? product.images.map(img => absoluteUrl(img.src || img)) :
      Array.isArray(product.images) ? undefined : absoluteUrl(photo(product)),
    offers:{'@type':'Offer',url,price:product.price,priceCurrency:'INR',
      availability:'https://schema.org/'+(product.stock > 0 ? 'InStock' : 'OutOfStock')}
  } : {'@type':'CollectionPage',url,name:category.title,description:category.description || undefined};
  return {url,nodes:[entity,{'@type':'BreadcrumbList',itemListElement:crumbs.map(([name,path],i)=>({
    '@type':'ListItem',position:i+1,name,item:absoluteUrl(path)
  }))}]};
}
