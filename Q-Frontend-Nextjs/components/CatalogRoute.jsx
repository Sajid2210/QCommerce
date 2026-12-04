import dynamic from 'next/dynamic';
import Category from './Category';
const ProductPage = dynamic(() => import('./ProductPage'));
export default function CatalogRoute(props){
  return props.productId!=null?<ProductPage {...props}/>:<Category {...props}/>;
}
