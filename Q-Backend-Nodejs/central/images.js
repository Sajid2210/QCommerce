async function drawImages(){
  $('content').innerHTML=box('Stored images','<span id="imageCount"></span>','<div id="mediaGrid" class="media-grid" aria-live="polite">Loading images…</div>');
  const grid=$('mediaGrid'),count=$('imageCount');
  try{
    const images=await api('images');
    if(!grid.isConnected)return;
    function render(){
      count.textContent=images.length+' '+(images.length===1?'image':'images');
      grid.innerHTML=images.map(({id,mime,uses})=>{
        const url='/api/media/'+id;
        return '<article class="media-card"><a href="'+url+'" target="_blank" rel="noopener"><img loading="lazy" decoding="async" src="'+url+'" alt="View image '+safe(id.slice(0,10))+'"></a>'+
          '<div class="media-info"><strong>'+safe(mime.split('/')[1].toUpperCase())+' · '+id.slice(0,10)+'</strong><p>'+safe(uses.length?uses.join(', '):'Unused')+'</p>'+
          button('Delete','data-image="'+id+'"')+'</div></article>';
      }).join('')||'<p class="empty">No uploaded images yet.</p>';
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
