import { collectionPath, photo } from './catalog.mjs';

export const siteUrl = 'https://quesecrides.com';
export const absoluteUrl = path => new URL(path, siteUrl).href;

export function productDescription(series, productTitle) {
  return series?.metaDescription || (series
    ? `Explore the ${series.name} range at Quesec Rides. Compare specifications, colours and prices online in India.`
    : `Explore ${productTitle} at Quesec Rides. View specifications, pricing and availability online in India.`);
}

function reviewMarkup(reviews = []) {
  const customers = reviews.filter(r => !r.sample && !r.adminAdded && r.name && r.description &&
    Number.isInteger(r.half_stars) && r.half_stars >= 1 && r.half_stars <= 10);
  if (!customers.length) return {};
  const scale = {bestRating:5, worstRating:0.5};
  return {
    aggregateRating: customers.length === reviews.length ? {
      '@type':'AggregateRating', ...scale, reviewCount:customers.length,
      ratingValue:Number((customers.reduce((total,r) => total + r.half_stars, 0) / (2 * customers.length)).toFixed(1)),
    } : undefined,
    review:customers.slice(0,2).map(r => ({
      '@type':'Review', author:{'@type':'Person', name:r.name}, name:r.title, reviewBody:r.description,
      reviewRating:{'@type':'Rating', ...scale, ratingValue:r.half_stars / 2},
    })),
  };
}

export function storeSeo(route, props) {
  if (!props.content || props.unavailable) return null;
  const categories = props.content.categories;
  if (route === '/') {
    const url = absoluteUrl('/');
    return {url, nodes:[
      {'@type':'OnlineStore', '@id':url+'#organization', name:'Quesec Rides', legalName:'Kai Trading', url,
        hasMerchantReturnPolicy:{'@type':'MerchantReturnPolicy', merchantReturnLink:absoluteUrl('/page/refund-policy')},
        hasShippingService:{'@type':'ShippingService', name:'Standard delivery in India',
          shippingConditions:{'@type':'ShippingConditions', shippingDestination:{'@type':'DefinedRegion', addressCountry:'IN'},
            shippingRate:{'@type':'MonetaryAmount', value:0, currency:'INR'}}}},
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
    brand:{'@type':'Brand', name:product.brand || 'Quesec Bikes'},
    description:productDescription(props.content.series?.find(s => s.id === product.seriesId),
      [product.name, product.colors?.[0]?.name].filter(Boolean).join(' ')),
    ...reviewMarkup(props.reviews),
    image:product.images?.length ? product.images.map(img => absoluteUrl(img.src || img)) :
      Array.isArray(product.images) ? undefined : absoluteUrl(photo(product)),
    offers:{'@type':'Offer',url,price:product.price,priceCurrency:'INR',seller:{'@id':absoluteUrl('/#organization')},
      availability:'https://schema.org/'+(product.stock > 0 ? 'InStock' : 'OutOfStock')}
  } : {'@type':'CollectionPage',url,name:category.title,description:category.description || undefined};
  return {url,nodes:[entity,{'@type':'BreadcrumbList',itemListElement:crumbs.map(([name,path],i)=>({
    '@type':'ListItem',position:i+1,name,item:absoluteUrl(path)
  }))}]};
}
