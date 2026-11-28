import {variationChoices} from '../lib/variations.mjs';

export default function VariationPicker({product,group,products}){
  const {models,colors}=variationChoices(product,group,products);
  if(!models.length&&!colors.length)return null;
  return <div className="pdp-variants">
    {models.length>0 && <div className="pdp-model-picker"><span>Model</span><details>
      <summary>{product.model}</summary><div className="pdp-model-menu">
      {models.map(p=><a key={p.id} href={p.path} aria-current={p.id===product.id?'page':undefined}>{p.model}</a>)}
      </div></details></div>}
    {colors.length>0 && <div className="pdp-colors"><span className="pdp-colour-label">Colour</span>
      <div className="pdp-swatch-strip">{colors.map(p=>{
        const {name,paints}=p.colors[0];
        return <a key={p.id} href={p.path} title={name} aria-label={name} aria-current={p.id===product.id?'page':undefined}
          className="sku-swatch"><span className="sku-paint" style={{background:paints.length===1?paints[0]:`linear-gradient(135deg,${paints[0]} 50%,${paints[1]} 50%)`}} />
          {p.id===product.id && <small className="swatch-caption">{name}</small>}
        </a>;
      })}</div></div>}
  </div>;
}
