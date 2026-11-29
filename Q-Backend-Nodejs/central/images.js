async function drawImages(){
  $('content').innerHTML=box('Store images','<span id="imageCount"></span>','<div id="mediaGrid" class="media-grid" aria-live="polite">Loading images…</div>');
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
