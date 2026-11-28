import ProductPage from './ProductPage';
import Category from './Category';
export default function CatalogRoute(props){
  return props.productId!=null?<ProductPage {...props}/>:<Category {...props}/>;
}