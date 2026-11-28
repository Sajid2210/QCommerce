import {sampleReviews} from './sample-reviews.mjs';

const slug = value => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export function productPath(product) {
  const parent = product.category === 'Accessories' ? '/accessories/gear' : '/bikes/'+slug(product.category)+'-bikes';
  return parent+'/'+slug(product.name);
}
export async function productReviews(shop,p) {
  const samples = (Object.hasOwn(sampleReviews,p.reviewName) ? sampleReviews[p.reviewName] : []).map(([name,stars,title,description])=>({name,half_stars:stars*2,title,description,sample:true}));
  return [...await shop.reviews(p.id),...samples];
}

