let reviewProduct='';
function reviewBadges(bulk=false){
  const checkbox=(name,label,hint)=>'<label class="review-confirmation"><input type="checkbox" name="'+name+'"><span>'+label+
    '<span class="hint">'+hint+'</span></span></label>';
  return checkbox('customerConfirmed','Customer Confirmed',bulk?
    'Every customer in this workbook approved publishing their review.':'The customer approved publishing this review.')+
    checkbox('verifiedSeller','Verified Seller',bulk?
      'I checked the seller’s identity for every product in this workbook.':'I checked the seller’s identity for this product.');
}
function selectedReviewBadges(form){
  return {customerConfirmed:!!form.elements.customerConfirmed?.checked,verifiedSeller:!!form.elements.verifiedSeller?.checked};
}
async function drawReviews(){
  const products=new Map(data.products.map(p=>[p.id,p]));
  const productChoices=data.products.map(p=>[String(p.id),p.name+(p.sku?' · '+p.sku:'')]);
  const filterOptions=options([['','All products'],...productChoices],reviewProduct);
  $('content').innerHTML=box('Product reviews','<div class="actions">'+button('Bulk add from Excel','id="bulkReviews"')+button('Add review','id="addReview"')+'</div>',
    '<label class="review-filter">Product<select id="reviewFilter">'+filterOptions+'</select></label>'+
    '<div class="seller-tools" id="sellerTools" hidden>'+
      '<div class="seller-controls"><strong>Verified Seller</strong>'+
        '<label class="seller-check"><input type="checkbox" id="sellerAll" aria-controls="reviewList">Select All</label>'+
        '<span class="hint" id="sellerCount" role="status"></span>'+
        '<div class="actions">'+button('Reset','id="sellerReset"')+button('Save','id="sellerSave" class="primary"')+'</div></div>'+
      '<p class="hint">Select reviews only after checking the seller’s identity. Select All applies to the filtered store reviews.</p>'+
      '<p id="sellerMessage" role="status"></p></div>'+
    '<div id="reviewList" aria-live="polite">Loading reviews…</div>');
  const list=$('reviewList'),filter=$('reviewFilter');
  const tools=$('sellerTools'),all=$('sellerAll'),count=$('sellerCount'),save=$('sellerSave'),reset=$('sellerReset'),message=$('sellerMessage');
  const pending=new Map();
  let rows=[],eligible=[],saving=false;
  const checked=r=>pending.get(r.id)?.verifiedSeller??!!r.verified_seller;
  function changeSeller(r,value){
    if(value===!!r.verified_seller)pending.delete(r.id);
    else pending.set(r.id,{id:r.id,product:r.product,verifiedSeller:value});
    message.textContent='';
  }
  function updateTools(){
    tools.hidden=!eligible.length&&!pending.size;
    const selected=eligible.filter(checked).length;
    const outside=pending.size-eligible.filter(r=>pending.has(r.id)).length;
    all.checked=!!selected&&selected===eligible.length;
    all.indeterminate=selected>0&&selected<eligible.length;
    all.disabled=saving||!eligible.length;
    count.textContent=selected+' of '+eligible.length+' selected'+(outside?' · '+outside+' unsaved outside this filter':'');
    save.disabled=reset.disabled=saving||!pending.size;
    save.textContent=saving?'Saving…':pending.size?'Save ('+pending.size+')':'Save';
  }
  function render(){
    const filtered=rows.filter(r=>!filter.value||String(r.product)===filter.value);
    eligible=filtered.filter(r=>r.id.startsWith('admin-'));
    list.innerHTML=filtered.map(r=>{
      const product=products.get(r.product);
      const storeAdded=r.id.startsWith('admin-');
      const source=r.id.startsWith('sample-')?'Sample review':storeAdded?
        'Added by store'+(r.customer_confirmed?' · Customer Confirmed':''):'Customer review';
      const seller=storeAdded?'<label class="seller-check"><input type="checkbox" data-seller="'+safe(r.id)+
        '" aria-label="Verified Seller for '+safe(r.title)+' by '+safe(r.name)+'"'+(checked(r)?' checked':'')+'>Verified Seller</label>':'';
      return '<article class="review-item"><div><small>'+safe(product?.name)+' · '+safe(product?.sku||'')+'</small>'+
        '<h3>'+safe(r.title)+'</h3><p>'+safe(r.description)+'</p><div class="review-meta">'+safe(r.name)+' · '+r.half_stars/2+' / 5 · '+source+'</div></div>'+
        '<div class="actions">'+seller+button('Edit','data-review-edit="'+safe(r.id)+'"')+button('Delete','data-review-delete="'+safe(r.id)+'"')+'</div></article>';
    }).join('')||'<p class="empty">No reviews for this selection.</p>';
    updateTools();
  }
  async function reload(){
    try{
      rows=await api('reviews');
      if(!list.isConnected)return;
      const latest=new Map(rows.map(r=>[r.id,r]));
      for(const [id,change] of pending){
        const r=latest.get(id);
        if(!r||r.product!==change.product||!!r.verified_seller===change.verifiedSeller)pending.delete(id);
      }
      render();
    }
    catch(err){list.textContent=err.message}
  }
  filter.onchange=()=>{reviewProduct=filter.value;message.textContent='';render()};
  list.onchange=e=>{
    const row=eligible.find(r=>r.id===e.target.dataset.seller);
    if(!row||saving)return;
    changeSeller(row,e.target.checked);
    updateTools();
  };
  all.onchange=()=>{
    for(const row of eligible)changeSeller(row,all.checked);
    for(const input of list.querySelectorAll('[data-seller]'))input.checked=all.checked;
    updateTools();
  };
  reset.onclick=()=>{pending.clear();message.textContent='';render()};
  save.onclick=async()=>{
    if(saving||!pending.size)return;
    const controls=[filter,$('addReview'),$('bulkReviews'),...list.querySelectorAll('input,button')];
    saving=true;
    for(const control of controls)control.disabled=true;
    message.textContent='';
    updateTools();
    try{
      const {updated}=await api('reviews/verified-seller',{changes:[...pending.values()]});
      for(const row of rows)if(pending.has(row.id))row.verified_seller=Number(checked(row));
      pending.clear();
      message.className='hint';
      message.textContent='Saved Verified Seller changes for '+updated+(updated===1?' review.':' reviews.');
    }catch(err){
      message.className='error';message.textContent=err.message;
    }finally{
      saving=false;
      for(const control of controls)control.disabled=false;
      updateTools();
    }
  };
  function edit(record){
    const selected=record?String(record.product):filter.value;
    const ratings=Array.from({length:10},(_,i)=>[String((i+1)/2),(i+1)/2+' / 5']);
    open(record?'Edit review':'Add review','<form class="review-form"><label>Product<select name="product" required>'+
      options([['','Select product'],...productChoices],selected)+'</select></label>'+
      '<label>Reviewer name<input name="name" maxlength="80" required value="'+safe(record?.name)+'"></label>'+
      '<label>Rating<select name="rating" required>'+options([['','Select rating'],...ratings],record?String(record.half_stars/2):'')+'</select></label>'+
      '<label>Review title<input name="title" maxlength="120" required value="'+safe(record?.title)+'"></label>'+
      '<label>Description<textarea name="description" maxlength="2000" rows="4" required>'+safe(record?.description)+'</textarea></label>'+
      (!record||record.id.startsWith('admin-')?reviewBadges():'')+
      '<button class="primary" type="submit">Save review</button></form>');
    const form=$('details').querySelector('form');
    const {customerConfirmed,verifiedSeller}=form.elements;
    if(customerConfirmed){
      customerConfirmed.checked=!!record?.customer_confirmed;
      verifiedSeller.checked=!!record&&checked(record);
      form.oninput=e=>{
        if(e.target===customerConfirmed||e.target===verifiedSeller)return;
        customerConfirmed.checked=false;
        if(e.target===form.elements.product)verifiedSeller.checked=false;
      };
    }
    form.onsubmit=async e=>{
      e.preventDefault();const submit=form.querySelector('button');
      if(submit.disabled)return;
      const fields=Object.fromEntries(new FormData(form));submit.disabled=true;
      try{
        await api('reviews',{...fields,...selectedReviewBadges(form),product:Number(fields.product),rating:Number(fields.rating),action:record?'edit':'add',id:record?.id,previous:record});
        if(record)pending.delete(record.id);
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
        <p class="hint">Up to 250 reviews and 8 MB. Re-uploading identical rows adds selected badges. Use Edit to remove a badge.</p>
      </div>
      ${reviewBadges(true)}
      <button class="primary" type="submit">Import reviews</button>
    </form>`);
    const form=$('details').querySelector('form'),file=$('reviewFile'),template=$('reviewTemplate');
    const submit=form.querySelector('[type=submit]'),error=$('formError');
    const {customerConfirmed,verifiedSeller}=form.elements;
    file.onchange=()=>{error.textContent='';customerConfirmed.checked=verifiedSeller.checked=false};
    template.onclick=async()=>{
      template.disabled=true;error.textContent='';
      try{downloadWorkbook((await api('review-template')).data,'QCommerce-reviews.xlsx')}
      catch(err){error.textContent=err.message}
      finally{template.disabled=false}
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      if(submit.disabled)return;
      submit.disabled=file.disabled=customerConfirmed.disabled=verifiedSeller.disabled=true;submit.textContent='Importing…';error.textContent='';
      try{
        const {count,skipped,updated=0}=await api('import-reviews',{data:await encodeWorkbook(file.files[0]),...selectedReviewBadges(form)});
        if(!list.isConnected)return;
        if(form.isConnected)$('dialog').close();
        if(count||updated){reviewProduct=filter.value='';await reload()}
        $('notice').textContent=count+(count===1?' review added.':' reviews added.')+
          (updated?' '+updated+(updated===1?' existing review updated.':' existing reviews updated.'):'')+
          (skipped?' '+skipped+(skipped===1?' duplicate skipped.':' duplicates skipped.'):'');
      }catch(err){
        if(form.isConnected&&$('dialog').open)error.textContent=err.message;
        else if(list.isConnected)$('notice').textContent=err.message;
      }finally{submit.disabled=file.disabled=customerConfirmed.disabled=verifiedSeller.disabled=false;submit.textContent='Import reviews'}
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
