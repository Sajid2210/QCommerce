let managerTab='', categoryTab='categories';
const menus={Users:[['admins','Admin users'],['customers','Customers']],Coupons:[['coupons','Coupons']],Products:[['products','Manage Products'],['categories','Manage Category'],['series','Manage Series'],['groups','Variation Groups']],Slider:[['banners','Main Banner'],['promos','Promo Slider']],Blogs:[['blogs','Manage Blogs']]};
const names={coupons:'Coupon',series:'Series',groups:'Variation Group',products:'Product',categories:'Category',blogs:'Blog',banners:'Main Banner',promos:'Promo Slide'};
const thumb=url=>url?'<img class="preview" src="'+safe(url)+'" alt="">':'';
const button=(label,attrs)=>'<button type="button" '+attrs+'>'+safe(label)+'</button>';
const options=(list,value)=>list.map(([id,name])=>'<option value="'+safe(id)+'" '+(id===value?'selected':'')+'>'+safe(name)+'</option>').join('');
const bulkProductButton=()=>button('Bulk add from Excel','data-section="products/bulk"');
const makeSlug=s=>s.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
function productRow(p){
  const group=productGroup(p.id);
  const variant=group?group.name+' ('+group.ids.length+')':'No Variations';
  const sku=p.sku||'Needs completion';
  return `<form class="product-quick" data-product="${p.id}" aria-label="Edit ${safe(p.name)} · ${safe(sku)}">
    <div class="quick-identity"><strong>${safe(p.name)}</strong><small>SKU: ${safe(sku)}</small><small>${safe(variant)} · ${safe(p.category)}</small></div>
    <label>Sale price (₹)<input type="number" name="price" min="0" max="${Math.min(p.mrp??10000000,10000000)}" step="1" value="${p.price}" required></label>
    <label>Stock<input type="number" name="stock" min="0" max="100000" step="1" value="${p.stock}" required></label>
    <div class="quick-flags"><label><input type="checkbox" name="featured" ${p.featured?'checked':''}> Featured</label>
    <label><input type="checkbox" name="bestSeller" ${p.bestSeller?'checked':''}> Best Seller</label></div>
    <div class="actions"><button type="submit" class="primary">Save</button>${button('Edit','data-edit="'+p.id+'"')}${button('Delete','data-remove="'+p.id+'"')}</div>
    <small class="quick-status" role="status"></small></form>`;
}
function filterProductRows(){
  let count=0;
  for(const row of $('list').querySelectorAll('.product-quick')){
    row.hidden=!matches(row.querySelector('.quick-identity').textContent);
    if(!row.hidden)count++;
  }
  $('noProducts').hidden=count>0;
}
async function saveProductRow(event){
  event.preventDefault();
  const form=event.target,controls=form.elements;
  const product=data.products.find(p=>p.id===Number(form.dataset.product));
  const status=form.querySelector('.quick-status');
  if(!product || form.dataset.saving)return;
  const next={price:controls.price.valueAsNumber,stock:controls.stock.valueAsNumber,
    featured:controls.featured.checked,bestSeller:controls.bestSeller.checked};
  form.dataset.saving='true';
  for(const control of controls)control.disabled=true;
  status.textContent='Saving…';
  try{
    await api('product',{id:product.id,oldPrice:product.price,oldStock:product.stock,
      previousFlags:{featured:!!product.featured,bestSeller:!!product.bestSeller},...next});
    Object.assign(product,next);
    status.textContent='Saved.';
  }catch(error){status.textContent=error.message}
  finally{
    delete form.dataset.saving;
    for(const control of controls)control.disabled=false;
  }
}
function drawManager(){
  const menu=menus[tab];managerTab=menu.some(([k])=>k===managerTab)?managerTab:menu[0][0];
  let html='<nav class="tabs">'+menu.map(([k,l])=>button(l,'data-section="'+k+'" aria-pressed="'+(managerTab===k)+'"')).join('')+'</nav>';
  if(tab==='Users'){
    const admins=managerTab==='admins';
    const rows=admins
      ? table(['Admin ID','Username',''],data.admins.map(a=>'<tr><td>'+safe(a.id)+'</td><td>'+safe(a.username)+'</td><td>'+(a.id===data.currentAdmin?'Current account':button('Delete','data-admin-delete="'+a.id+'"'))+'</td></tr>'),'No admin users.')
      : table(['First name','Email','Customer ID'],data.customers.map(c=>'<tr><td>'+safe(c.firstName||'—')+'</td><td>'+safe(c.email)+'</td><td>'+safe(c.id)+'</td></tr>'),'No customer accounts yet.');
    const createForm=admins?`<form id="newAdmin" class="review-form admin-create" method="post" hidden>
      <label>Username<input name="username" maxlength="80" required autocomplete="off"></label>
      <label>Password<input type="password" name="password" minlength="8" maxlength="256" required autocomplete="new-password"></label>
      <p class="error" id="adminCreateError" role="alert"></p>
      <button class="primary" type="submit">Create admin</button></form>`:'';
    const add=admins?button('Add admin','id="addAdmin" aria-controls="newAdmin" aria-expanded="false"'):'';
    $('content').innerHTML=html+box(admins?'Admin users':'Customers',add,createForm+rows);
    if(admins){
      const toggle=$('addAdmin'),form=$('newAdmin'),error=$('adminCreateError');
      toggle.onclick=()=>{
        form.hidden=!form.hidden;
        toggle.setAttribute('aria-expanded',String(!form.hidden));
        toggle.textContent=form.hidden?'Add admin':'Cancel';
        if(form.hidden){form.reset();error.textContent=''}else form.elements.username.focus();
      };
      form.onsubmit=async event=>{
        event.preventDefault();
        const submit=form.querySelector('[type=submit]');
        if(submit.disabled)return;
        submit.disabled=true;toggle.disabled=true;error.textContent='';
        try{
          await api('accounts',{action:'add',...Object.fromEntries(new FormData(form))});
          form.reset();form.hidden=true;
          await refresh();$('notice').textContent='Admin created.';
        }catch(err){(form.isConnected&&!form.hidden?error:$('notice')).textContent=err.message}
        finally{submit.disabled=false;toggle.disabled=false}
      };
    }
    return;
  }
  if(managerTab==='categories')html+='<nav class="tabs">'+[['categories','All Categories'],['homepageOrder','Homepage Order']].map(([k,l])=>button(l,'data-cat-tab="'+k+'" aria-pressed="'+(categoryTab===k)+'"')).join('')+'</nav>';
  const kind=managerTab==='categories'?categoryTab:managerTab;
  let list=data[kind],body='';
  if(kind==='products')body='<input type="search" id="search" aria-label="Search products" placeholder="Search products" value="'+safe(query)+'"><div id="list">'+list.map(productRow).join('')+'<p class="empty" id="noProducts" hidden>No matching products.</p></div>';
  else{
    if(kind==='categories')list=list.filter(c=>!c.parent).flatMap(p=>[p,...list.filter(c=>c.parent===p.id)]);
    if(kind==='homepageOrder')list=list.map(id=>data.categories.find(c=>c.id===id));
    const ordered=['homepageOrder','promos','banners'].includes(kind);
    body='<div id="records">'+list.map((r,i)=>{
      const parent=data.categories.find(c=>c.id===r.parent);
      const title=r.name||r.title||r.alt||('Slide '+(i+1));
      let actions='';
      if(kind!=='homepageOrder')actions+=button('Edit','data-record="'+safe(r.id)+'"');
      if(kind==='categories'||kind==='promos'){
        const on=kind==='categories'?data.homepageOrder.includes(r.id):r.active;
        actions+=button((kind==='categories'?'Homepage':'Active')+' · '+(on?'Yes':'No'),'data-toggle="'+safe(r.id)+'"');
      }
      if(['promos','banners','series','groups','categories'].includes(kind))actions+=button('Delete','data-remove="'+safe(r.id)+'"');
      if(ordered)actions+=button('↑','data-step="-1" aria-label="Move up"')+button('↓','data-step="1" aria-label="Move down"');
      return '<div class="record" data-id="'+safe(r.id)+'" draggable="'+ordered+'">'+thumb(r.image||r.desktop)+(r.mobile&&kind==='banners'?thumb(r.mobile):'')+'<div><b>'+safe(parent?parent.title+' / '+title:title)+'</b><small>'+safe(kind==='groups'?groupSummary(r):r.path||r.status||r.slug)+'</small></div><div class="actions">'+actions+'</div></div>';
    }).join('')+'</div>';
    if(!list.length)body+='<p class="empty">No items yet.</p>';
    if(ordered&&list.length>1)body+=button('Save order','data-save-order');
  }
  let actions=kind==='homepageOrder'?'':button('Add '+names[kind],'data-add');
  if(kind==='products')actions='<div class="actions">'+bulkProductButton()+actions+'</div>';
  $('content').innerHTML=html+box(kind==='homepageOrder'?'Homepage Order':menu.find(([k])=>k===managerTab)[1],actions,body);
  if(kind==='products'){
    filterProductRows();
    $('list').onsubmit=saveProductRow;
    $('list').oninput=e=>{e.target.form.querySelector('.quick-status').textContent=''};
  }
}
const sectionLabels={coupons:'coupons',products:'products',categories:'categories',series:'series',groups:'variation groups',banners:'main banners',promos:'promo slides',blogs:'blogs'};
function editorPage(kind,record,body,formId,current){
  const back=current!=null?'#products/'+current:'#'+kind;
  const backLabel=current!=null?'product':sectionLabels[kind];
  $('title').textContent=(record?'Edit ':'Add ')+names[kind];
  $('content').innerHTML='<div class="product-editor"><a class="back-products" href="'+back+'">&larr; Back to '+backLabel+'</a><form id="'+formId+'">'+body+'<p id="pageError" class="error" role="alert"></p><div class="editor-actions"><a href="'+back+'">Cancel</a><button type="submit" class="primary">Save '+names[kind].toLowerCase()+'</button></div></form></div>';
  return back;
}
function editor(kind,record){
  
  const r=record||{}, isProduct=kind==='products', initial={};
  const field=(key,label,value='',type='text',extra='')=>{
    initial[key]=String(value??'');
    return '<label>'+label+(type==='textarea'?'<textarea name="'+key+'" '+extra+'>'+safe(value)+'</textarea>':'<input type="'+type+'" name="'+key+'" value="'+safe(value)+'" '+extra+'>')+'</label>';
  };
  const select=(key,label,list,value)=>{
    initial[key]=String(value??'');
    return '<label>'+label+'<select name="'+key+'">'+options(list,value)+'</select></label>';
  };
  const flag=(key,label,on)=>select(key,label,[['false','No'],['true','Yes']],String(!!on));
  const mediaFields={}, mediaBox=(key,label,current,multiple=false)=>{
    mediaFields[key]={list:[...current],changed:false,multiple};
    if(multiple)return '<fieldset class="product-section gallery-section" data-media="'+key+'"><legend>Product gallery</legend><label class="gallery-upload">Upload images<input type="file" accept="image/*,.tif,.tiff,.avif" multiple><span>Converted to WebP · up to 5.9 MB each</span></label><div class="images"></div><p class="hint">Drag images to reorder. The first image appears on product cards.</p></fieldset>';
    return '<fieldset class="product-section gallery-section single-image" data-media="'+key+'"><legend>'+label+'</legend><div class="images"></div><label class="gallery-upload">Choose image<input type="file" accept="image/*,.tif,.tiff,.avif"><span>Converted to WebP · up to 5.9 MB</span></label></fieldset>';
  };
  let html='<fieldset class="product-section"><legend>'+names[kind]+' information</legend><div class="product-fields">';
  if(kind!=='banners')html+=field(isProduct?'name':'title','Title',r.name||r.title,'text','required');
  if(['products','blogs','categories'].includes(kind))html+=field('slug','Slug',r.slug,'text','required pattern="[a-z0-9]+(-[a-z0-9]+)*"');
  const cats=data.categories, mains=cats.filter(c=>!c.parent&&c.id!==r.id).map(c=>[c.id,c.title]);
  if(kind==='categories')html+=select('parent','Parent category',[['','None'],...mains],r.parent||'')+field('description','Description',r.description,'textarea')+flag('visible','Show in Shop by Category',data.homepageOrder.includes(r.id))+flag('homeSlider','Show product slider on homepage',r.homeSlider)+'</div></fieldset>';
  if(isProduct){
    if(!record)html='<p>'+bulkProductButton()+'</p>'+html;
    const c=cats.find(c=>c.id===r.categoryId),main=c?.parent||c?.id||mains[0]?.[0];
    html+=select('main','Category',mains,main)+select('sub','Subcategory',[['','Select subcategory'],...cats.filter(c=>c.parent===main).map(c=>[c.id,c.title])],c?.parent?c.id:'');
    html+=field('sku','SKU',r.sku,'text','required')+select('seriesId','Series',[['','Select Series'],...data.series.map(s=>[s.id,s.name])],r.seriesId)+'</div></fieldset>';
    html+='<fieldset class="product-section"><legend>Pricing and inventory</legend><div class="product-fields">'+field('mrp','Regular price (₹)',r.id!=null?r.mrp:'','number','min="0" required')+field('sale','Sale price (₹)',r.price,'number','min="0" required')+field('stock','Available units',r.stock,'number','min="0" required');
    html+='</div></fieldset><fieldset class="product-section"><legend>Product attributes</legend><div class="product-fields">';
    html+=field('model','Model (optional)',r.model);
    html+='</div>';
    if(!r.seriesId && record)html+='<p class="hint">Complete SKU and Series to upgrade this product. Previous series: '+safe(r.series||'Unassigned')+'. Previous model group: '+safe(r.type)+'</p>';
    html+='<div id="colourRows"></div></fieldset>';
    html+=mediaBox('images','Gallery — first image is main',r.images??(r.id!=null?['/media/product-'+r.id+'.jpg']:[]),true);
    html+='<fieldset class="product-section"><legend>Storefront settings</legend><div class="product-fields">';
    for(const [key,label] of [['featured','Featured Product'],['bestSeller','Best Seller']]){
      initial[key]=String(!!r[key]);
      html+='<label class="sku-choice"><input type="checkbox" role="switch" name="'+key+'" '+(r[key]?'checked':'')+'>'+label+'</label>';
    }
    html+='</div></fieldset>';
    if(record&&!r.seriesId){
      const peers=data.products.filter(p=>p.id!==r.id && p.type===r.type && p.categoryId===r.categoryId);
      if(peers.length)html+='<p class="hint">Saving switches this product to SKU-based variations. To keep offering '+safe(peers.map(p=>p.name).join(', '))+' with it, complete those products and link them in Product Variations.</p>';
    }

  }
  if(isProduct && record){
    const group=productGroup(r.id);
    html+='<fieldset class="product-section"><legend>Product Variations</legend>'+(group?'<b>'+safe(group.name)+'</b><p>'+safe(groupSummary(group))+'</p>'+memberList(group):'')+button(group?'Manage / Edit Group':'Create Variation','id="manageGroup"')+'</fieldset>';
  }
  if(kind==='categories')html+=mediaBox('image','Category image',r.image?[r.image]:[]);
  if(kind==='banners'){
    html+=field('alt','Image description',r.alt)+field('path','Destination link',r.path,'text','required')+'</div></fieldset>';
    html+='<div class="banner-images">'+mediaBox('desktop','Desktop banner',r.desktop?[r.desktop]:[])+mediaBox('mobile','Mobile banner',r.mobile?[r.mobile]:[])+'</div>';
  }
  if(kind==='promos'){
    html+=field('description','Description',r.description,'textarea','required')+field('button','Button text',r.button,'text','required')+field('path','Destination link',r.path,'text','required')+flag('active','Active',r.active??true)+'</div></fieldset>';
    html+=mediaBox('image','Slide image',r.image?[r.image]:[]);
  }
  if(kind==='blogs'){
    html+=field('category','Blog category',r.category,'text','required list="blogCategories"')+'<datalist id="blogCategories">'+[...new Set(data.blogs.map(b=>b.category))].map(c=>'<option value="'+safe(c)+'"></option>').join('')+'</datalist></div></fieldset>';
    html+=mediaBox('image','Cover image',r.image?[r.image]:[]);
    html+='<fieldset class="product-section article-fields"><legend>Article</legend>'+field('summary','Short description',r.summary,'textarea','required rows="3"')+field('details','Article body',r.details,'textarea','required rows="12"')+'<p class="hint">Use ## for headings and **bold** for emphasis.</p></fieldset>';
    html+='<fieldset class="product-section"><legend>Publishing</legend><div class="product-fields">'+select('status','Status',[['Draft','Draft'],['Published','Published']],r.status||'Draft')+flag('featured','Featured on homepage',r.featured)+'</div></fieldset>';
  }
  const back=editorPage(kind,record,html,'managerForm');
  const form=$('managerForm'), controls=form.elements;
  const error=$('pageError');
  if(controls.slug){
    const title=controls.namedItem(isProduct?'name':'title');let auto=!record;
    controls.slug.oninput=()=>{auto=!controls.slug.value};
    title.oninput=()=>{if(auto)controls.slug.value=makeSlug(title.value)};
  }
  const colourList=r.colors||[];
  function addColour(c){
    const row=document.createElement('div');row.className='colour-row';row.dataset.key=c?.key??'';
    row.innerHTML='<label>Color name<input required value="'+safe(c?.name)+'"></label>';
    row.append(paintPicker('Primary paint',c?.paints?.[0]||'',true),paintPicker('Second paint (optional)',c?.paints?.[1]||'',false));
    $('colourRows').append(row);
  }
  if(isProduct){
    controls.main.onchange=()=>{controls.sub.innerHTML=options([['','Select subcategory'],...cats.filter(c=>c.parent===controls.main.value).map(c=>[c.id,c.title])],'')};
    controls.sub.required=true;controls.seriesId.required=true;
    addColour(colourList.length===1?colourList[0]:null);
    if(colourList.length>1){
      const choose=document.createElement('select');choose.setAttribute('aria-label','Previous colors');
      choose.innerHTML=options([['','Choose a previous color'],...colourList.map((c,i)=>[String(i),c.name])],'');
      $('colourRows').before(choose);choose.onchange=()=>{$('colourRows').replaceChildren();addColour(colourList[choose.value])};
    }
    if(record)$('manageGroup').onclick=()=>{
      if(!r.sku){error.textContent='Save the completed product before creating variations.';return}
      if(form.dataset.dirty && !confirm('Discard unsaved product edits and manage variations?'))return;
      location.hash='groups/'+(productGroup(r.id)?.id||'new')+'?product='+r.id;
    };
    form.oninput=()=>{form.dataset.dirty='true'};

  }
  function renderImages(box,entry){
    const images=box.querySelector('.images');
    images.innerHTML=entry.list.map((v,i)=>{
      if(!entry.multiple)return '<div>'+thumb(v.src||v)+'</div>';
      const order=button('Earlier','data-up="'+i+'" '+(i===0?'disabled':''))+button('Later','data-down="'+i+'" '+(i===entry.list.length-1?'disabled':''));
      return '<div class="gallery-card" data-position="'+i+'" draggable="true">'+thumb(v.src||v)+'<b>'+(i===0?'Main image':'Image '+(i+1))+'</b><div class="gallery-controls">'+order+button('Remove','data-drop="'+i+'"')+'</div></div>';
    }).join('');
    function move(from,to){
      const [item]=entry.list.splice(from,1);
      if(to!==null)entry.list.splice(Math.max(0,to),0,item);
      entry.changed=true;form.dataset.dirty='true';renderImages(box,entry);
    }
    let from;
    images.ondragstart=e=>{from=Number(e.target.closest('[data-position]').dataset.position)};
    images.ondragover=e=>e.preventDefault();
    images.ondrop=e=>{e.preventDefault();const target=e.target.closest('[data-position]');if(target && from!=null)move(from,Number(target.dataset.position));from=null};
    box.onclick=e=>{
      const d=e.target.closest('button')?.dataset;if(!d)return;
      if(d.library!==undefined){
        chooseStoreImage(({url})=>{
          if(entry.multiple && entry.list.some(v=>(v.src||v)===url))return;
          entry.list=entry.multiple?[...entry.list,url]:[url];
          entry.changed=true;form.dataset.dirty='true';renderImages(box,entry);
        });
        return;
      }
      const i=Number(d.up??d.down??d.drop);
      move(i,d.drop!=null?null:d.up!=null?i-1:i+1);
    };
  }
  let pending=0;
  for(const box of form.querySelectorAll('[data-media]')){
    const entry=mediaFields[box.dataset.media];renderImages(box,entry);
    const picker=document.createElement('button');
    picker.type='button';picker.dataset.library='';picker.textContent='Choose from store images';
    box.querySelector('.gallery-upload').after(picker);
    box.querySelector('input').onchange=async e=>{
      pending++;const input=e.target;input.disabled=true;
      try{
        const urls=[];
        for(const file of input.files){
          if(file.size>5900000)throw Error('Choose an image smaller than 5.9 MB.');
          const encoded=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file)});
          urls.push((await api('upload',{data:encoded})).url);
        }
        entry.list=entry.multiple?[...entry.list,...urls]:urls;entry.changed=true;renderImages(box,entry);error.textContent='';
      }catch(err){error.textContent=err.message}finally{pending--;input.disabled=false;input.value=''}
    };
  }
  let saving=false;
  form.onsubmit=async e=>{
    e.preventDefault();if(saving)return;
    if(pending){error.textContent='Wait for image uploads to finish.';return}
    const fields={}, raw=Object.fromEntries(new FormData(form));
    if(isProduct)for(const key of ['featured','bestSeller'])raw[key]=String(controls[key].checked);
    for(const [k,v] of Object.entries(raw)){
      if(['main','sub','visible'].includes(k)||record&&v===initial[k])continue;
      fields[k]=['mrp','sale','stock'].includes(k)?(v===''?null:Number(v)):['active','featured','bestSeller','homeSlider'].includes(k)?v==='true':v.trim();
    }
    for(const [k,v] of Object.entries(mediaFields))if(!record||v.changed)fields[k]=v.multiple?v.list:v.list[0]||'';
    if(isProduct){
      if(!r.images)fields.images=mediaFields.images.list;
      const id=raw.sub;if(id!==r.categoryId)fields.categoryId=id;
      const colors=[...$('colourRows').children].map((row)=>{const [name,first,second]=row.querySelectorAll('input:not([type=range])');const original=colourList.find(c=>c.key===row.dataset.key && (colourList.length===1 || c.name===name.value.trim())),paints=[first.value,second.value].filter(Boolean);
        if(original && original.name===name.value.trim() && paints.length===original.paints.length && paints.every((paint,j)=>paint.toLowerCase()===original.paints[j].toLowerCase()))return original;
        return {...original,key:original?original.key:makeSlug(name.value),name:name.value.trim(),paints}});
      if(JSON.stringify(colors)!==JSON.stringify(colourList))fields.colors=colors;
    }
    saving=true;form.querySelector('[type=submit]').disabled=true;
    try{
      const result=await api('manage',{action:'save',kind,id:r.id,fields,inventory:record&&isProduct?{stock:r.stock,price:r.price,mrp:r.mrp}:undefined,visible:raw.visible===undefined||record&&initial.visible===raw.visible?undefined:raw.visible==='true'});
      if(!form.isConnected)return;
      history.replaceState(null,'',back);
      await refresh();
      $('notice').textContent=result.adjustedPath?'Category saved at '+result.adjustedPath+'.':'Saved.';
    }
    catch(err){(form.isConnected?error:$('notice')).textContent=err.message}finally{saving=false;form.querySelector('[type=submit]').disabled=false}
  };
}
let dragged=null;
document.addEventListener('dragstart',e=>{dragged=e.target.closest('.record[draggable=true]')});
document.addEventListener('dragover',e=>{if(dragged)e.preventDefault()});
document.addEventListener('drop',e=>{const target=e.target.closest('.record');if(dragged&&target&&target!==dragged){e.preventDefault();target.parentElement.insertBefore(dragged,e.clientY>target.getBoundingClientRect().top+target.offsetHeight/2?target.nextSibling:target)}dragged=null});
document.addEventListener('dragend',()=>{dragged=null});
document.addEventListener('click',async e=>{
  const btn=e.target.closest('#content button');if(!btn)return;
  const d=btn.dataset,kind=managerTab;
  if(d.adminDelete){
    const admin=data.admins.find(a=>a.id===Number(d.adminDelete));
    if(admin&&confirm('Delete admin '+admin.username+' and revoke access?')){
      btn.disabled=true;
      try{await api('accounts',{action:'delete',...admin});await refresh();$('notice').textContent='Admin deleted.'}
      catch(err){$('notice').textContent=err.message}finally{btn.disabled=false}
    }
    return;
  }
  if(d.section){location.hash=d.section;return}
  if(d.catTab){categoryTab=d.catTab;drawManager();return}
  if(d.add!==undefined){location.hash=kind+'/new';return}
  if(d.record){location.hash=kind+'/'+d.record;return}
  if(d.step){const row=btn.closest('.record'),next=d.step==='1'?row.nextElementSibling:row.previousElementSibling;if(next)row.parentElement.insertBefore(d.step==='1'?next:row,d.step==='1'?row:next);return}
  let payload;
  if(d.saveOrder!==undefined){const key=kind==='categories'?'homepageOrder':kind;payload={kind:key,action:'order',ids:[...$('records').children].map(el=>el.dataset.id),previous:key==='homepageOrder'?data[key]:data[key].map(r=>r.id)}}
  if(d.remove && kind==='products'){
    const product=data.products.find(p=>p.id===Number(d.remove));
    if(!product||!confirm('Delete '+product.name+' and its reviews, questions and product coupons?'))return;
    payload={kind,action:'delete',id:product.id};
  }else if(d.remove&&confirm('Delete this '+names[kind]+'?'+(kind==='groups'?' Its products will be kept.':'')))payload={kind,action:'delete',id:d.remove,previous:data[kind].find(r=>r.id===d.remove)};
  if(d.toggle){const row=data[kind].find(r=>r.id===d.toggle);payload={kind,action:'save',id:row.id,...(kind==='categories'?{visible:!data.homepageOrder.includes(row.id)}:{fields:{active:!row.active}})}}
  if(payload){btn.disabled=true;try{await api('manage',payload);await refresh();$('notice').textContent='Saved.'}catch(err){$('notice').textContent=err.message}finally{btn.disabled=false}}
});

const modes={color:'Color Only',model:'Model Only',color_model:'Color + Model'};
function productGroup(id){return data.groups.find(g=>g.ids.includes(id))}
function groupSummary(g){return modes[g.mode]+' · '+g.ids.length+' linked · '+g.ids.map(id=>data.products.find(p=>p.id===id)?.sku).join(', ')}
function memberText(p){return [p.sku,p.name,p.colors?.map(c=>c.name).join(', '),p.model,p.stock?p.stock+' in stock':'Out of Stock'].filter(Boolean).join(' · ')}
function memberList(g){return '<ul>'+g.ids.map(id=>'<li>'+safe(memberText(data.products.find(p=>p.id===id)))+'</li>').join('')+'</ul>'}

function collectionEditor(kind,record,current){
  const r=record||{},isSeries=kind==='series';
  let body='<fieldset class="product-section"><legend>'+names[kind]+' information</legend><div class="product-fields"><label>Name<input name="name" required maxlength="180" value="'+safe(r.name)+'"></label>';
  const sections=[
    ['bullets','Short description','Add bullet',['Bullet']],
    ['specifications','Specifications','Add Specification',['Field Name','Field Value']],
    ['faqs','FAQs','Add FAQ',['Question','Answer']]
  ];
  if(isSeries){
    const sizes=record && r.boxDimensions==null
      ? [...new Set(data.products.filter(p=>p.seriesId===r.id).map(p=>p.boxDimensions).filter(Boolean))] : [];
    body+='<label>Box dimensions (cm)<input name="boxDimensions" maxlength="80" placeholder="137 × 23 × 79" aria-describedby="seriesBoxHelp" value="'+safe(r.boxDimensions?.replace(/ cm$/i,''))+'">'+
      '<small id="seriesBoxHelp">Length × width × height. We add cm automatically.'+
      (sizes.length?' Current sizes are '+safe(sizes.join(' · '))+'. Leave blank to keep them or enter one size for the whole series.':'')+'</small></label>';
    body+='<label class="series-meta">Meta description<textarea name="metaDescription" aria-describedby="seriesMetaHelp">'+safe(r.metaDescription)+'</textarea><small id="seriesMetaHelp">Used on every product page in this series.</small></label>';
    body+='</div></fieldset><fieldset class="product-section"><legend>Additional Benefits</legend><div class="product-fields">'+
      '<label>Warranty label (optional)<input name="warranty" maxlength="80" placeholder="1 Year Frame Warranty" value="'+safe(r.warranty)+'"><small>Leave blank to hide the warranty icon.</small></label>'+
      '<div class="series-benefits"><label class="sku-choice"><input name="emiAvailable" type="checkbox" '+(r.emiAvailable?'checked':'')+'> EMI Available</label>'+
      '<label class="sku-choice"><input name="freeShipping" type="checkbox" '+(r.freeShipping?'checked':'')+'> Free Shipping</label></div>'+
      '</div><small>Exclusive Offers and GST Benefit always appear.</small></fieldset>';
    body+='<fieldset class="product-section"><legend>Product tags (all three required)</legend><div class="tag-fields">'+[0,1,2].map(i=>'<label>Tag '+(i+1)+'<input name="tag" required maxlength="180" value="'+safe(r.tags?.[i])+'"></label>').join('')+'</div></fieldset>';
    for(const [key,title,label] of sections)body+='<fieldset class="product-section"><legend>'+title+'</legend><div id="'+key+'"></div>'+button(label,'data-append="'+key+'"')+'</fieldset>';
  }else{
    body+='<label>Variation type<select name="mode" required>'+options([['','Select type'],...Object.entries(modes)],r.mode||'')+'</select></label></div></fieldset><fieldset class="product-section"><legend>Linked products <span id="memberCount"></span></legend><label>Search existing SKUs<input type="search" id="skuSearch"></label><div id="skuChoices"></div></fieldset>';
  }
  const back=editorPage(kind,record,body,'collectionForm',current);
  const form=$('collectionForm'),selected=new Set(r.ids||[current].filter(x=>x!=null));
  function append(key,labels,values){
    const row=document.createElement('div');row.className='series-row';
    row.innerHTML=(key==='specifications'?'<button type="button" draggable="true" aria-label="Drag specification">↕</button>':'')+'<div class="row-fields">'+labels.map((label,i)=>'<label>'+label+'<input required value="'+safe(values[i])+'"></label>').join('')+'</div><div class="row-actions">'+button('Remove','data-remove-row')+'</div>';
    row.querySelector('[data-remove-row]').onclick=()=>row.remove();
    if(key==='specifications'){
      const handle=row.querySelector('[draggable]');
      handle.ondragstart=e=>e.dataTransfer.setData('text/plain',Array.from(row.parentElement.children).indexOf(row));
      row.ondragover=e=>e.preventDefault();
      row.ondrop=e=>{e.preventDefault();const parent=row.parentElement,source=parent.children[Number(e.dataTransfer.getData('text/plain'))];if(source)parent.insertBefore(source,e.clientY>row.getBoundingClientRect().top+row.offsetHeight/2?row.nextSibling:row)};
      for(const [label,dir] of [['Earlier',-1],['Later',1]]){
        const btn=document.createElement('button');btn.type='button';btn.textContent=label;
        btn.onclick=()=>{if(dir<0)row.previousElementSibling?.before(row);else row.nextElementSibling?.after(row)};row.querySelector('.row-actions').append(btn);
      }
    }
    $(key).append(row);
  }
  if(isSeries){
    for(const [key,, ,labels] of sections){
      for(const item of r[key]||[])append(key,labels,key==='bullets'?[item]:key==='faqs'?[item.question,item.answer]:[item.name,item.value]);
      form.querySelector('[data-append="'+key+'"]').onclick=()=>append(key,labels,[]);
    }
  }else{
    function drawChoices(){
      $('memberCount').textContent='('+selected.size+')';
      const query=$('skuSearch').value.trim().toLowerCase();
      $('skuChoices').innerHTML=data.products.filter(p=>p.sku && (selected.has(p.id)||memberText(p).toLowerCase().includes(query))).map(p=>{
        const other=productGroup(p.id),blocked=other && other.id!==r.id;
        return '<label class="sku-choice"><input type="checkbox" value="'+p.id+'" '+(selected.has(p.id)?'checked ':'')+(blocked||!record&&p.id===current?'disabled':'')+'><span><b>'+safe(p.sku)+'</b> '+safe(p.name)+'<small>'+safe([p.colors?.map(c=>c.name).join(', '),p.model,p.stock?p.stock+' in stock':'Out of Stock'].filter(Boolean).join(' · '))+'</small></span>'+(blocked?' — '+safe(other.name):'')+'</label>';
      }).join('') || '<p class="empty">No matching SKUs.</p>';
    }
    drawChoices();$('skuSearch').oninput=drawChoices;
    $('skuChoices').onchange=e=>{const id=Number(e.target.value);if(e.target.checked)selected.add(id);else selected.delete(id);drawChoices()};
  }
  form.onsubmit=async e=>{
    e.preventDefault();const fields={name:form.elements.namedItem('name').value};
    if(isSeries){
      fields.metaDescription=form.elements.metaDescription.value.trim();
      const size=form.elements.boxDimensions.value.trim();
      if(size || !record || r.boxDimensions!=null)fields.boxDimensions=size;
      fields.warranty=form.elements.warranty.value.trim();
      fields.emiAvailable=form.elements.emiAvailable.checked;
      fields.freeShipping=form.elements.freeShipping.checked;
      fields.tags=new FormData(form).getAll('tag').map(value=>value.trim());
      for(const [key] of sections)fields[key]=[...$(key).children].map(row=>{
        const [a,b]=[...row.querySelectorAll('input')].map(el=>el.value.trim());
        return key==='bullets'?a:key==='faqs'?{question:a,answer:b}:{name:a,value:b};
      });
    }else Object.assign(fields,{mode:form.elements.mode.value,ids:[...selected]});
    const submit=form.querySelector('[type=submit]');submit.disabled=true;
    try{await api('manage',{kind,id:r.id,previous:record,action:'save',fields});if(!form.isConnected)return;history.replaceState(null,'',back);await refresh();$('notice').textContent='Saved.'}
    catch(err){if(form.isConnected)$('pageError').textContent=err.message}finally{submit.disabled=false}
  };
}

function couponIst(iso){
  return iso?new Date(Date.parse(iso)+330*60000).toISOString().slice(0,16):'';
}
function drawCoupons(){
  const rows=data.coupons.map(c=>{
    const product=c.product_id!=null;
    const target=product?data.products.find(p=>p.id===c.product_id)?.name:data.categories.find(cat=>cat.id===c.category_id)?.title;
    const discount=c.kind==='percent'?c.amount+'%':money(c.amount);
    return '<tr><td><b>'+safe(c.code)+'</b></td><td>'+safe(discount)+'</td><td>'+(product?'Product':'Category')+'</td><td>'+safe(target)+'</td><td>'+ (couponIst(c.starts_at).replace('T',' ')||'Any time')+'<br>'+ (couponIst(c.ends_at).replace('T',' ')||'No expiry')+'</td><td><a href="#coupons/'+safe(c.code)+'" aria-label="Edit '+safe(c.code)+'">Edit</a> <button type="button" data-delete-coupon="'+safe(c.code)+'">Delete</button></td></tr>';
  });
  $('content').innerHTML=box('Manage Coupons',button('Create Coupon','id="createCoupon"'),table(['Code','Discount','Applies to','Product / Category','Start / End (IST)','Actions'],rows,'No coupons yet.'));
  for(const btn of document.querySelectorAll('[data-delete-coupon]')){
    btn.onclick=async()=>{
      const previous=data.coupons.find(c=>c.code===btn.dataset.deleteCoupon);
      if(!confirm('Delete coupon '+previous.code+'?'))return;
      btn.disabled=true;
      try{await api('coupons/delete',{previous});await refresh();$('notice').textContent='Coupon deleted.'}
      catch(error){$('notice').textContent=error.message;btn.disabled=false}
    };
  }
  $('createCoupon').onclick=()=>{location.hash='coupons/new'};
}

function couponEditor(record){
  const body='<fieldset class="product-section"><legend>Coupon details</legend><div class="product-fields">'+
    '<label>Coupon code<input name="code" maxlength="80" required pattern="[A-Za-z0-9_\\-]+" autocomplete="off"></label>'+
    '<label>Discount type<select name="kind"><option value="flat">Flat amount</option><option value="percent">Percentage</option></select></label>'+
    '<label><span id="amountLabel"></span><input type="number" name="amount" min="1" step="1" required></label></div></fieldset>'+
    '<fieldset class="product-section"><legend>Eligibility</legend><div class="product-fields"><label>Applies to<select name="scope"><option value="product">Product</option><option value="category">Category</option></select></label>'+
    '<label><span id="targetLabel"></span><select name="target" required></select></label></div></fieldset>';
  const schedule='<fieldset class="product-section"><legend>Validity (India time)</legend><div class="product-fields">'+
    '<label>Start time (optional)<input type="datetime-local" name="starts_at"></label>'+
    '<label>End time (optional)<input type="datetime-local" name="ends_at"></label></div></fieldset>';
  const back=editorPage('coupons',record,body+schedule,'managerForm');
  const form=$('managerForm'),fields=form.elements;
  function updateAmount(){
    const pct=fields.kind.value==='percent';
    $('amountLabel').textContent=pct?'Discount (%)':'Discount (INR)';
    if(pct)fields.amount.max='100';else fields.amount.removeAttribute('max');
  }
  function updateScope(){
    const product=fields.scope.value==='product';
    $('targetLabel').textContent=product?'Product':'Category';
    const targets=product?data.products.map(p=>[String(p.id),p.name+(p.sku?' · '+p.sku:'')]):data.categories.map(c=>{
      const parent=data.categories.find(p=>p.id===c.parent);
      return [c.id,(parent?parent.title+' / ':'')+c.title];
    });
    fields.target.innerHTML=options([['',product?'Select product':'Select category'],...targets],'');
  }
  if(record){
    fields.starts_at.value=couponIst(record.starts_at);
    fields.ends_at.value=couponIst(record.ends_at);
    fields.code.value=record.code;fields.kind.value=record.kind;fields.amount.value=record.amount;
    fields.scope.value=record.product_id!=null?'product':'category';
  }
  updateAmount();updateScope();
  if(record)fields.target.value=String(record.product_id??record.category_id);
  fields.kind.onchange=updateAmount;fields.scope.onchange=updateScope;
  form.onsubmit=async e=>{
    e.preventDefault();const submit=form.querySelector('[type=submit]');if(submit.disabled)return;
    submit.disabled=true;
    try{
      const utc=value=>value?new Date(value+':00+05:30').toISOString():null;
      await api('coupons',{previous:record,starts_at:utc(fields.starts_at.value),ends_at:utc(fields.ends_at.value),code:fields.code.value,kind:fields.kind.value,amount:Number(fields.amount.value),scope:fields.scope.value,target:fields.scope.value==='product'?Number(fields.target.value):fields.target.value});
      if(!form.isConnected)return;
      history.replaceState(null,'',back);await refresh();$('notice').textContent=record?'Coupon updated.':'Coupon created.';
    }catch(err){(form.isConnected?$('pageError'):$('notice')).textContent=err.message}
    finally{submit.disabled=false}
  };
}
