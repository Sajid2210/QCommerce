let imageView='uploads';

async function chooseStoreImage(onSelect, accepts = () => true) {
  const dialog=document.createElement('dialog');
  dialog.className='image-picker';
  dialog.setAttribute('aria-label','Choose a store image');
  dialog.innerHTML='<header><b>Choose a store image</b><button type="button">Close</button></header>'+
    '<label>Find an image<input type="search" placeholder="File name or where it is used"></label>'+
    '<p role="status">Loading images.</p><div class="media-grid"></div>';
  document.body.append(dialog);
  dialog.onclose=()=>dialog.remove();
  dialog.querySelector('header button').onclick=()=>dialog.close();
  dialog.showModal();
  const status=dialog.querySelector('[role=status]'),grid=dialog.querySelector('.media-grid'),search=dialog.querySelector('input');
  try {
    const images=(await api('images')).filter(accepts);
    if(!dialog.open)return;
    function render(){
      const query=search.value.trim().toLowerCase();
      const matches=images.filter(item=>[item.name,item.url,...item.uses].join(' ').toLowerCase().includes(query));
      status.textContent=matches.length===1?'1 image':matches.length+' images';
      grid.replaceChildren(...matches.map(item=>{
        const choice=document.createElement('button'),img=document.createElement('img'),label=document.createElement('span');
        choice.type='button';img.loading='lazy';img.src=item.url;img.alt='';
        label.textContent=item.uses.join(', ') || item.name;
        choice.append(img,label);
        choice.onclick=()=>{dialog.close();onSelect(item)};
        return choice;
      }));
    }
    search.oninput=render;render();
  }catch(error){status.textContent=error.message}
}
async function drawImages(){
  $('content').innerHTML=box('Store images','<div class="actions"><label>Show <select id="imageView"><option value="uploads">Database uploads</option><option value="unused">Unused database uploads</option><option value="all">All images</option></select></label><span id="imageCount"></span></div>','<div id="mediaGrid" class="media-grid" aria-live="polite">Loading images…</div>');
  const grid=$('mediaGrid'),count=$('imageCount');
  try{
    const images=await api('images');
    if(!grid.isConnected)return;
    const filter=$('imageView');
    filter.value=imageView;
    filter.onchange=()=>{imageView=filter.value;render()};
    function render(){
      const visible=images.filter(item=>imageView==='all'||item.source==='upload' && (imageView!=='unused'||!item.uses.length));
      count.textContent=visible.length+' '+(visible.length===1?'image':'images');
      grid.innerHTML=visible.map(({id,url,mime,name,source,uses})=>{
        const uploaded=source==='upload';
        const usage=uses.length?uses.join(', '):uploaded?'Unused':'Storefront asset';
        return '<article class="media-card"><a href="'+safe(url)+'" target="_blank" rel="noopener"><img loading="lazy" decoding="async" src="'+safe(url)+'" alt="'+safe(name)+'"></a>'+
          '<div class="media-info"><strong>'+safe(name)+'</strong><span>'+safe(mime.split('/')[1].toUpperCase())+' · '+(uploaded?'Database upload':'Bundled file (outside database)')+'</span><p>'+safe(usage)+'</p>'+
          (uploaded?button('Delete','data-image="'+safe(id)+'"'):'')+'</div></article>';
      }).join('')||'<p class="empty">No images found.</p>';
    }
    render();
    grid.onclick=async e=>{
      const btn=e.target.closest('[data-image]');if(!btn)return;
      const item=images.find(row=>row.id===btn.dataset.image);
      if(!item)return;
      const unusedOnly=!item.uses.length;
      if(!confirm(unusedOnly?'Permanently delete this unused database upload?':'Permanently delete this image and remove it from the listed uses?'))return;
      btn.disabled=true;
      try{
        await api('images/delete',{id:item.id,unusedOnly});
        images.splice(images.indexOf(item),1);render();
        if(grid.isConnected){await refresh();$('notice').textContent='Image deleted.'}
      }catch(err){$('notice').textContent=err.message;btn.disabled=false}
    };
  }catch(err){grid.textContent=err.message}
}

function drawLogos(){
  const sections=['Footer'];
  const panel=$('content');
  panel.innerHTML=sections.map(section=>box(section+' logos','',
    '<div class="logo-grid">'+['Desktop','Mobile'].map(device=>{
      const slot=section.toLowerCase()+device;
      const url=data.logos[slot];
      return '<article class="logo-card" data-slot="'+slot+'"><h3>'+device+'</h3>'+
        '<div class="logo-preview">'+(url?'<img src="'+safe(url)+'" alt="'+section+' '+device+' logo">':'<span>No logo</span>')+'</div>'+
        '<div class="logo-controls"><input type="file" hidden accept="image/*,.tif,.tiff,.avif">'+
        '<button type="button" data-choose>'+ (url?'Replace logo':'Add logo')+'</button>'+
        '<button type="button" data-library>Choose from store images</button>'+
        (url?'<button type="button" data-remove-logo>Remove</button>':'')+'</div></article>';
    }).join('')+'</div>')).join('');
  for(const card of panel.querySelectorAll('[data-slot]')){
    const slot=card.dataset.slot,previous=data.logos[slot],input=card.querySelector('input');
    async function save(file,url){
      const buttons=card.querySelectorAll('button');
      buttons.forEach(b=>b.disabled=true);
      try{
        let encoded=null;
        if(file){
          if(file.size>5900000)throw Error('Choose an image smaller than 5.9 MB.');
          encoded=await new Promise((resolve,reject)=>{
            const reader=new FileReader();
            reader.onload=()=>resolve(reader.result.split(',')[1]);
            reader.onerror=()=>reject(Error('Could not read this image.'));
            reader.readAsDataURL(file);
          });
        }
        const result=await api('logos',url?{slot,previous,url}:{slot,previous,data:encoded});
        data.logos[slot]=result.url;
        if(tab==='Logos'){drawLogos();$('notice').textContent=file||url?'Logo updated.':'Logo removed.'}
      }catch(error){$('notice').textContent=error.message}
      finally{input.value='';buttons.forEach(b=>b.disabled=false)}
    }
    card.querySelector('[data-choose]').onclick=()=>input.click();
    card.querySelector('[data-library]').onclick=()=>chooseStoreImage(item=>save(null,item.url));
    input.onchange=()=>{if(input.files[0])save(input.files[0])};
    const remove=card.querySelector('[data-remove-logo]');
    if(remove)remove.onclick=()=>{if(confirm('Remove this logo from this position?'))save(null)};
  }
}
