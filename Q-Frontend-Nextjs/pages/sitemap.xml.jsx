import { collectionPath } from '../lib/catalog.mjs';
import { absoluteUrl } from '../lib/seo.mjs';

export async function getServerSideProps({res}) {
  const origin = process.env.STORE_ORIGIN || 'http://127.0.0.1:3000';
  try {
    const response = await fetch(origin+'/api/storefront',{cache:'no-store'});
    if (!response.ok) throw Error('Catalog unavailable');
    const {products,content:{categories}} = await response.json();
    const paths = new Set(['/', ...categories.map(c=>collectionPath(c,categories)), ...products.map(p=>p.path)]);
    const entries = [...paths].map(path=>'<url><loc>'+absoluteUrl(path).replace(/&/g,'&amp;')+'</loc></url>');
    res.setHeader('Content-Type','application/xml; charset=utf-8');
    res.end('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+entries.join('\n')+'</urlset>');
  } catch {
    res.statusCode=503;
    res.setHeader('Cache-Control','no-store');
    res.end('Sitemap temporarily unavailable');
  }
  return {props:{}};
}

export default function Sitemap(){return null}
