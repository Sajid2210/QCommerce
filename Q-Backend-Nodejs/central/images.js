async function drawImages(){
  $('content').innerHTML=box('Store images','<div class="actions"><span id="imageCount"></span><button type="button" id="convertSiteImages">Convert site images to WebP</button></div>','<div id="mediaGrid" class="media-grid" aria-live="polite">Loading images…</div>');
  const grid=$('mediaGrid'),count=$('imageCount');
  try{
    const images=await api('images');
    if(!grid.isConnected)return;
    function render(){
      count.textContent=images.length+' '+(images.length===1?'image':'images');
      grid.innerHTML=images.map(({id,url,mime,name,source,uses})=>{
        const uploaded=source==='upload';
        const usage=uses.length?uses.join(', '):uploaded?'Unused':'Storefront asset';
        return '<article class="media-card"><a href="'+safe(url)+'" target="_blank" rel="noopener"><img loading="lazy" decoding="async" src="'+safe(url)+'" alt="'+safe(name)+'"></a>'+
          '<div class="media-info"><strong>'+safe(name)+'</strong><span>'+safe(mime.split('/')[1].toUpperCase())+' · '+(uploaded?'Database upload':'Frontend file')+'</span><p>'+safe(usage)+'</p>'+
          (uploaded?button('Delete','data-image="'+safe(id)+'"'):'')+'</div></article>';
      }).join('')||'<p class="empty">No images found.</p>';
    }
    render();
    $('convertSiteImages').onclick=async event=>{
      const btn=event.currentTarget;
      if(!confirm('Convert product, category, slider, blog and footer logo images to WebP? Original database images will be replaced.'))return;
      btn.disabled=true;
      let converted=0;
      const failures=[];
      try{
        const queue=await api('images/conversion-queue');
        for(const [index,url] of queue.entries()){
          if(!token)break;
          if(grid.isConnected)$('notice').textContent='Converting image '+(index+1)+' of '+queue.length+'...';
          try{if((await api('images/convert',{url})).converted)converted++}
          catch(error){failures.push(url+' ('+error.message+')')}
        }
        if(grid.isConnected){
          await refresh();
          $('notice').textContent='Converted '+converted+' images.'+
            (failures.length?' Could not convert: '+failures.join(', '):'');
        }
      }catch(error){if(grid.isConnected)$('notice').textContent=error.message}
      finally{btn.disabled=false}
    };
    grid.onclick=async e=>{
      const btn=e.target.closest('[data-image]');if(!btn)return;
      const item=images.find(row=>row.id===btn.dataset.image);
      if(!item||!confirm('Permanently delete this image? It will be removed from product galleries. Store content using it will display the Quesec logo.'))return;
      btn.disabled=true;
      try{
        await api('images/delete',{id:item.id});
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
        (url?'<button type="button" data-remove-logo>Remove</button>':'')+'</div></article>';
    }).join('')+'</div>')).join('');
  for(const card of panel.querySelectorAll('[data-slot]')){
    const slot=card.dataset.slot,previous=data.logos[slot],input=card.querySelector('input');
    async function save(file){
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
        const result=await api('logos',{slot,previous,data:encoded});
        data.logos[slot]=result.url;
        if(tab==='Logos'){drawLogos();$('notice').textContent=file?'Logo updated.':'Logo removed.'}
      }catch(error){$('notice').textContent=error.message}
      finally{input.value='';buttons.forEach(b=>b.disabled=false)}
    }
    card.querySelector('[data-choose]').onclick=()=>input.click();
    input.onchange=()=>{if(input.files[0])save(input.files[0])};
    const remove=card.querySelector('[data-remove-logo]');
    if(remove)remove.onclick=()=>{if(confirm('Remove this logo from this position?'))save(null)};
  }
}
