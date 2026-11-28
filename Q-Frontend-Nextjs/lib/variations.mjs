const key=value=>(value||'').trim().toLowerCase();
export function variationChoices(product,group,products){
  const ids=new Set(group.ids);
  const available=products.filter(p=>ids.has(p.id)&&p.stock>0);
  const color=p=>key(p.colors[0].name);
  const model=p=>key(p.model);
  const models=new Map();
  if(group.mode!=='color'){
    for(const p of available){
      if(!models.has(model(p))||color(p)===color(product))models.set(model(p),p);
    }
  }
  const colors=group.mode==='model'?[]:available.filter(p=>group.mode==='color'||model(p)===model(product));
  return {models:[...models.values()],colors};
}
