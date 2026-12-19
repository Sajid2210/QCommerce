let reviewProduct='';
async function drawReviews(){
  const products=new Map(data.products.map(p=>[p.id,p]));
  const productChoices=data.products.map(p=>[String(p.id),p.name+(p.sku?' · '+p.sku:'')]);
  const filterOptions=options([['','All products'],...productChoices],reviewProduct);
  $('content').innerHTML=box('Product reviews','<div class="actions">'+button('Bulk add from Excel','id="bulkReviews"')+button('Add review','id="addReview"')+'</div>',
    '<label class="review-filter">Product<select id="reviewFilter">'+filterOptions+'</select></label><div id="reviewList" aria-live="polite">Loading reviews…</div>');
  const list=$('reviewList'),filter=$('reviewFilter');
  let rows=[];
  function render(){
    const filtered=rows.filter(r=>!filter.value||String(r.product)===filter.value);
    list.innerHTML=filtered.map(r=>{
      const product=products.get(r.product);
      const source=r.id.startsWith('sample-')?'Sample review':r.id.startsWith('admin-')?'Added by store':'Customer review';
      return '<article class="review-item"><div><small>'+safe(product?.name)+' · '+safe(product?.sku||'')+'</small>'+
        '<h3>'+safe(r.title)+'</h3><p>'+safe(r.description)+'</p><div class="review-meta">'+safe(r.name)+' · '+r.half_stars/2+' / 5 · '+source+'</div></div>'+
        '<div class="actions">'+button('Edit','data-review-edit="'+safe(r.id)+'"')+button('Delete','data-review-delete="'+safe(r.id)+'"')+'</div></article>';
    }).join('')||'<p class="empty">No reviews for this selection.</p>';
  }
  async function reload(){
    try{rows=await api('reviews');if(list.isConnected)render()}
    catch(err){list.textContent=err.message}
  }
  filter.onchange=()=>{reviewProduct=filter.value;render()};
  function edit(record){
    const selected=record?String(record.product):filter.value;
    const ratings=Array.from({length:10},(_,i)=>[String((i+1)/2),(i+1)/2+' / 5']);
    open(record?'Edit review':'Add review','<form class="review-form"><label>Product<select name="product" required>'+
      options([['','Select product'],...productChoices],selected)+'</select></label>'+
      '<label>Reviewer name<input name="name" maxlength="80" required value="'+safe(record?.name)+'"></label>'+
      '<label>Rating<select name="rating" required>'+options([['','Select rating'],...ratings],record?String(record.half_stars/2):'')+'</select></label>'+
      '<label>Review title<input name="title" maxlength="120" required value="'+safe(record?.title)+'"></label>'+
      '<label>Description<textarea name="description" maxlength="2000" rows="4" required>'+safe(record?.description)+'</textarea></label>'+
      '<button class="primary" type="submit">Save review</button></form>');
    const form=$('details').querySelector('form');
    form.onsubmit=async e=>{
      e.preventDefault();const submit=form.querySelector('button');
      if(submit.disabled)return;
      const fields=Object.fromEntries(new FormData(form));submit.disabled=true;
      try{
        await api('reviews',{...fields,product:Number(fields.product),rating:Number(fields.rating),action:record?'edit':'add',id:record?.id,previous:record});
        $('dialog').close();await reload();$('notice').textContent='Review saved.';
      }catch(err){$('formError').textContent=err.message}finally{submit.disabled=false}
    };
  }
  $('addReview').onclick=()=>edit(null);
  $('bulkReviews').onclick=()=>{
    open('Bulk add reviews',`<form class="review-form review-import">
      <div>
        <strong>1. Fill in the template</strong>
        <p>Enter one review per row with SKU, Your Name, Rating, Review Title and Review Description.</p>
        <p class="hint">Use an existing SKU. Ratings go from 1 to 5 in steps of 0.5, such as 3.5.</p>
        <button type="button" id="reviewTemplate">Download Excel template</button>
      </div>
      <div>
        <label>2. Choose your workbook (.xlsx)<input type="file" id="reviewFile" accept=".xlsx" required></label>
        <p class="hint">Up to 250 reviews and 8 MB. Duplicate imports are skipped. Reviews appear on the storefront as “Added by store”.</p>
      </div>
      <button class="primary" type="submit">Import reviews</button>
    </form>`);
    const form=$('details').querySelector('form'),file=$('reviewFile'),template=$('reviewTemplate');
    const submit=form.querySelector('[type=submit]'),error=$('formError');
    file.onchange=()=>{error.textContent=''};
    template.onclick=async()=>{
      template.disabled=true;error.textContent='';
      try{downloadWorkbook((await api('review-template')).data,'QCommerce-reviews.xlsx')}
      catch(err){error.textContent=err.message}
      finally{template.disabled=false}
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      if(submit.disabled)return;
      submit.disabled=file.disabled=true;submit.textContent='Importing…';error.textContent='';
      try{
        const {count,skipped}=await api('import-reviews',{data:await encodeWorkbook(file.files[0])});
        if(!list.isConnected)return;
        if(form.isConnected)$('dialog').close();
        if(count){reviewProduct=filter.value='';await reload()}
        $('notice').textContent=count+(count===1?' review added.':' reviews added.')+
          (skipped?' '+skipped+(skipped===1?' duplicate skipped.':' duplicates skipped.'):'');
      }catch(err){
        if(form.isConnected&&$('dialog').open)error.textContent=err.message;
        else if(list.isConnected)$('notice').textContent=err.message;
      }finally{submit.disabled=file.disabled=false;submit.textContent='Import reviews'}
    };
  };
  list.onclick=async e=>{
    const btn=e.target.closest('button');if(!btn)return;
    const record=rows.find(r=>r.id===(btn.dataset.reviewEdit||btn.dataset.reviewDelete));
    if(!record)return;
    if(btn.dataset.reviewEdit){edit(record);return}
    if(!confirm('Delete “'+record.title+'” by '+record.name+'?'))return;
    btn.disabled=true;
    try{await api('reviews',{action:'delete',id:record.id,previous:record});await reload();$('notice').textContent='Review deleted.'}
    catch(err){$('notice').textContent=err.message}finally{btn.disabled=false}
  };
  await reload();
}
