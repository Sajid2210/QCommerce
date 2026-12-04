async function drawAds() {
  const panel = document.createElement('section');
  $('content').replaceChildren(panel);
  panel.textContent = 'Loading ads…';
  const stages = {discover:'New customers',view:'Product viewers',cart:'Cart and checkout'};
  const presetFields = {interest:'Prospecting interest ID (optional)',view:'Category viewers audience ID',cart:'Category cart / checkout audience ID',purchase:'Purchasers audience ID'};
  const files = {discover:[],view:[],cart:[]};
  const key = crypto.randomUUID();
  let busy = false;
  function historyTable(rows) {
    return table(['Campaign','Status','Meta campaign ID','Details'],rows.map(row =>
      '<tr><td>'+safe(row.name)+'</td><td><span class="pill">'+safe(row.state)+'</span></td><td>'+safe(row.campaign || '—')+'</td><td>'+safe(row.detail)+'</td></tr>'),'No campaigns created from Q-central.');
  }
  try {
    const {targets,presets,history,campaigns} = await api('ads');
    if (!panel.isConnected) return;
    const option = (value,label) => '<option value="'+safe(value)+'">'+safe(label)+'</option>';
    const stageCard = ([id,label]) => '<fieldset class="funnel-stage" data-stage="'+id+'"><legend><label><input type="checkbox" name="enabled" '+(id==='discover'?'checked':'')+'> '+label+'</label></legend><div class="stage-fields">'+
      '<label>Ad text<textarea name="message" maxlength="1500" rows="3"></textarea></label><label>Daily budget (INR)<input type="number" name="budget" min="1" step="1"></label>'+
      '<label>Photos or videos<input type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4"></label><p>Up to 10 files, 32 MB each. Each file creates a separate ad sharing this stage budget.</p>'+
      '<button type="button" data-store-image>Choose from store images</button><div class="stage-media"></div></div></fieldset>';
    panel.innerHTML = box('Sales campaign','<button class="primary" id="createCampaign" type="submit" form="metaAdForm">Create paused ad</button>',
      '<form id="metaAdForm" class="review-form ads-form"><div class="ads-fields"><label>Campaign type<select name="mode">'+option('single','Single ad stage')+option('funnel','Create funnel')+'</select></label>'+
      '<label>Product or category<select required name="target"><option value="">Choose a destination</option>'+targets.map(t=>option(t.key,(t.key.startsWith('product:')?'Product · ':'Category · ')+t.name)).join('')+'</select></label>'+
      '<label>Headline and campaign name<input name="headline" maxlength="125" required></label>'+
      '<details class="funnel-preset"><summary>Category audience preset</summary><p>Choose audiences for this category or create one from website events. New category rules match events carrying the category from this release.</p>'+
      '<label>Website audience<select id="newAudienceKind"><option value="view">Category viewers</option><option value="cart">Category cart or checkout</option><option value="purchase">All purchasers</option></select></label><label>Lookback (days)<input id="audienceDays" type="number" min="1" max="180" value="30"></label><button type="button" id="newAudience">Create audience in Meta</button>'+
      '<button type="button" id="refreshAudiences">Refresh audiences</button><p role="status" id="audienceListStatus"></p>'+
      '<label>Copy from category<select id="copyAudience"><option value="">Choose a saved preset</option></select></label>'+
      Object.entries(presetFields).map(([id,label])=>'<label>'+label+(id==='interest'?'<input inputmode="numeric" data-preset="interest">':'<select data-preset="'+id+'"></select>')+'</label>').join('')+
      '<button type="button" id="saveAudience">Save audience preset</button><p role="status" id="presetStatus"></p></details>'+
      '<details class="funnel-preset"><summary>Age, delivery regions and catalog ads</summary><label>Minimum age<input name="ageMin" type="number" min="18" max="65" value="25" required></label><label>Maximum age (65 means 65+)<input name="ageMax" type="number" min="18" max="65" value="65" required></label><label>Indian state<input id="regionQuery" placeholder="Search by name"></label><button type="button" id="searchRegions">Find states</button><label>Matching states<select id="regionMatches"></select></label><button type="button" id="addRegion">Add state</button><div id="selectedRegions"></div><button id="loadSets" type="button">Load catalog product sets</button><button type="button" id="categorySet">Use this category as a product set</button><label>Creative source<select name="productSet"><option value="">Product image or uploaded media</option></select></label><p role="status" id="targetStatus"></p></details>'+
      Object.entries(stages).map(stageCard).join('')+'</div><section class="ads-preview"><h3>Campaign preview</h3><div id="metaAdPreview"></div></section>'+
      '<div class="campaign-summary"><strong id="adTotal"></strong><span>India · Ages 25+ · Website purchases</span></div><p class="campaign-status" role="status"></p></form>')+
      box('Campaign creation history','','<div id="adsHistory">'+historyTable(history)+'</div>');
    const form = panel.querySelector('form'), fields = form.elements;
    salesWorkspace(panel,campaigns);
    const regions=new Map();
    const renderRegions=()=>{
      $('selectedRegions').innerHTML=[...regions].map(([id,name])=>'<button type="button" data-region="'+safe(id)+'">Remove '+safe(name)+'</button>').join('') || 'All India';
      render();
    };
    $('selectedRegions').onclick=e=>{if(e.target.dataset.region){regions.delete(e.target.dataset.region);renderRegions();}};
    $('searchRegions').onclick=async()=>{
      try{const matches=await api('ad-tools',{action:'regions',query:$('regionQuery').value});
        $('regionMatches').innerHTML=matches.map(r=>option(r.key,r.name)).join('');
        $('targetStatus').textContent=matches.length?'':'No states matched.';
      }catch(e){$('targetStatus').textContent=e.message;}
    };
    $('addRegion').onclick=()=>{const o=$('regionMatches').selectedOptions[0];if(o){regions.set(o.value,o.text);renderRegions();}};
    $('loadSets').onclick=async()=>{
      try{const sets=await api('ad-tools',{action:'sets'});fields.productSet.innerHTML=option('','Product image or uploaded media')+sets.map(s=>option(s.id,s.name)).join('');
        $('targetStatus').textContent=sets.length?'':'Create a product set in Commerce Manager after catalog sync.';render();
      }catch(e){$('targetStatus').textContent=e.message;}
    };
    $('categorySet').onclick=async e=>{
      const category=current()?.category,button=e.currentTarget;
      if(!category){$('targetStatus').textContent='Choose a destination first.';return;}
      button.disabled=true;
      try{
        const result=await api('ad-tools',{action:'category-set',category});
        if(current()?.category!==category)return;
        if(![...fields.productSet.options].some(o=>o.value===result.id))fields.productSet.add(new Option(result.name,result.id));
        fields.productSet.value=result.id;
        $('targetStatus').textContent='Category product set selected.';
        render();
      }catch(error){$('targetStatus').textContent=error.message;}finally{button.disabled=false;}
    };
    fields.productSet.onchange=render;
    $('newAudienceKind').onchange=e=>{$('audienceDays').value={view:30,cart:7,purchase:180}[e.target.value];};
    $('newAudience').onclick=async e=>{
      const t=current(), stage=$('newAudienceKind').value, button=e.currentTarget;
      if(!t){$('presetStatus').textContent='Choose a destination first.';return;}
      button.disabled=true;
      try{
        const a=await api('ad-tools',{action:'audience',category:t.category,stage,days:Number($('audienceDays').value)});
        audiences.push(a);
        if(current()?.category===t.category){
          const values=Object.fromEntries(presetInputs.map(el=>[el.dataset.preset,el.value]));
          showPreset({...values,[stage]:a.id});
          $('presetStatus').textContent='Audience created. Save this category preset to use it.';
        }
      }catch(err){$('presetStatus').textContent=err.message;}finally{button.disabled=false;}
    };
    const cards = [...form.querySelectorAll('[data-stage]')];
    const current = () => targets.find(t=>t.key===fields.target.value);
    const selected = () => cards.filter(c=>!c.hidden && c.querySelector('[name=enabled]').checked);
    const presetInputs = [...form.querySelectorAll('[data-preset]')];
    let audiences = [];
    function showPreset(p) {
      for (const el of presetInputs) {
        const value = p?.[el.dataset.preset] || '';
        if (el.tagName==='SELECT') {
          el.innerHTML = option('','Choose an audience')+audiences.map(a=>option(a.id,a.name+' ('+a.id+')')).join('');
          if (value && !audiences.some(a=>a.id===value)) el.add(new Option('Unverified saved ID: '+value,value));
        }
        el.value = value;
      }
    }
    let loaded = false, loading = false;
    async function loadAudiences() {
      if (loading) return;
      loading=true;
      $('audienceListStatus').textContent='Loading audiences from Meta…';
      try {
        audiences=await api('ad-audiences');
        if (!panel.isConnected) return;
        loaded=true;
        showPreset(Object.fromEntries(presetInputs.map(el=>[el.dataset.preset,el.value])));
        $('audienceListStatus').textContent=audiences.length?'':'No custom audiences found in the configured ad account.';
      } catch(e){if(panel.isConnected) $('audienceListStatus').textContent=e.message;}
      finally {loading=false;}
    }
    $('refreshAudiences').onclick=loadAudiences;
    form.querySelector('details').ontoggle=e=>{if(e.target.open && !loaded) loadAudiences();};
    showPreset({});
    function syncCopy() {
      $('copyAudience').innerHTML = option('','Choose a saved preset')+targets.filter(t=>t.key.startsWith('category:') && presets[t.category]).map(t=>option(t.category,t.name)).join('');
    }
    function render() {
      const target = current(), funnel = fields.mode.value==='funnel';
      const preset = presets[target?.category] || {};
      for (const card of cards) {
        const id = card.dataset.stage, toggle = card.querySelector('[name=enabled]');
        card.hidden = !funnel && id!=='discover';
        const pending = id!=='discover' && !(preset[id] && preset.purchase);
        if (pending) toggle.checked = false;
        if (!funnel && id==='discover') toggle.checked = true;
        toggle.disabled = pending || (!funnel && id==='discover');
        card.querySelector('legend label').title = pending?'Link the stage and purchaser audiences first.':'';
        card.querySelector('.stage-fields').hidden = !toggle.checked;
        let note = card.querySelector('.setup-pending');
        if (!note) {note=document.createElement('p');note.className='setup-pending';card.append(note);}
        note.textContent = pending?'Audience setup pending. Link this stage and purchasers in the category preset.':'';
        for (const input of card.querySelectorAll('[name=budget],[name=message]')) {
          input.disabled = card.hidden || !toggle.checked;
          input.required = !input.disabled;
        }
      }
      form.querySelector('.campaign-summary span').textContent=(regions.size?[...regions.values()].join(', '):'India')+' · Ages '+fields.ageMin.value+'–'+(fields.ageMax.value==='65'?'65+':fields.ageMax.value)+' · Website purchases';
      const active = selected();
      const total = active.reduce((sum,c)=>sum+Number(c.querySelector('[name=budget]').value),0);
      $('adTotal').textContent = 'Total daily budget · ₹'+total.toLocaleString('en-IN');
      $('createCampaign').textContent = funnel?'Create paused funnel':'Create paused ad';
      $('metaAdPreview').innerHTML = target ? '<strong>'+safe(fields.headline.value || target.name)+'</strong><p><a href="'+safe(target.link)+'" target="_blank" rel="noopener">'+safe(target.link)+'</a></p>'+
        active.map(c=>{
          const id=c.dataset.stage, media=files[id];
          const exclude=[id==='discover' && preset.view,id!=='cart' && preset.cart,preset.purchase].filter(Boolean);
          return '<div class="ads-copy"><b>'+safe(stages[id])+'</b><p>'+safe(id==='discover'?(preset.interest?'Interest suggestion '+preset.interest:'Broad audience'):'Audience '+preset[id])+'</p>'+
            (exclude.length?'<p>Exclude '+safe(exclude.join(', '))+'</p>':'')+
            '<p>'+safe(c.querySelector('[name=message]').value)+'</p>'+
            (fields.productSet.value?'Catalog · '+safe(fields.productSet.selectedOptions[0].text):media.length ? media.map(m=>m.file.type==='video/mp4'?'<video controls preload="metadata" src="'+safe(m.url)+'"></video>':'<img alt="" src="'+safe(m.url)+'">').join('') : target.image?thumb(new URL(target.image).pathname):'')+'</div>';
        }).join('') : 'Choose a product or category.';
    }
    function mediaList(card) {
      const list=files[card.dataset.stage];
      card.querySelector('.stage-media').innerHTML=list.map((m,i)=>'<div>'+safe(m.file.name)+' <button type="button" data-up="'+i+'" '+(!i?'disabled':'')+'>Move up</button> <button type="button" data-remove="'+i+'">Remove</button></div>').join('');
    }
    form.oninput = e=>{if (!e.target.matches('select,[type=file],[data-preset]')) render();};
    fields.mode.onchange=render;
    function applyPreset(p){
      showPreset(p);
      fields.ageMin.value=p?.targeting?.min??25;
      fields.ageMax.value=p?.targeting?.max??65;
      regions.clear();
      for(const r of p?.targeting?.regions||[])regions.set(r.key,r.name);
      renderRegions();
    }
    fields.target.onchange=()=>{const t=current();fields.headline.value=t?.name || '';fields.productSet.value='';applyPreset(presets[t?.category]);$('presetStatus').textContent='';render();};
    $('copyAudience').onchange=e=>applyPreset(presets[e.target.value]);
    $('saveAudience').onclick=async()=>{
      const t=current();
      if (!t) { $('presetStatus').textContent='Choose a destination first.';return; }
      try {
        const values=Object.fromEntries(presetInputs.map(el=>[el.dataset.preset,el.value.trim()]));
        presets[t.category]=await api('ad-preset',{category:t.category,...values,targeting:{min:Number(fields.ageMin.value),max:Number(fields.ageMax.value),regions:[...regions].map(([key,name])=>({key,name}))}});
        $('presetStatus').textContent='Audience preset saved.';syncCopy();render();
      } catch(e){$('presetStatus').textContent=e.message;}
    };
    for (const card of cards) {
      const list=files[card.dataset.stage];
      card.querySelector('[data-store-image]').onclick=()=>chooseStoreImage(item=>{
        const status=form.querySelector('.campaign-status');
        if(list.length>=10){status.textContent='Choose up to ten files.';return}
        if(!list.some(m=>m.url===item.url))list.push({url:item.url,file:{name:item.name,type:item.mime},stored:true});
        status.textContent='';mediaList(card);render();
      },item=>['image/jpeg','image/png','image/webp'].includes(item.mime));
      card.querySelector('[type=file]').onchange=e=>{
        const added=[...e.target.files];e.target.value='';
        const status=form.querySelector('.campaign-status');
        if (added.length+list.length>10 || added.some(f=>f.size>32*1024*1024 || !['video/mp4','image/png','image/jpeg','image/webp'].includes(f.type))) {
          status.textContent='Choose up to ten JPG, PNG, WebP or MP4 files, each up to 32 MB.';return;
        }
        status.textContent='';
        list.push(...added.map(file=>({file,url:URL.createObjectURL(file)})));mediaList(card);render();
      };
      card.querySelector('.stage-media').onclick=e=>{
        const d=e.target.dataset;
        if(d.remove!==undefined) URL.revokeObjectURL(list.splice(Number(d.remove),1)[0].url);
        if(d.up!==undefined && Number(d.up)>0){const i=Number(d.up);[list[i-1],list[i]]=[list[i],list[i-1]];}
        mediaList(card);render();
      };
    }
    const observer = new MutationObserver(()=>{
      if (panel.isConnected) return;
      for(const list of Object.values(files)) for(const m of list) URL.revokeObjectURL(m.url);
      observer.disconnect();
    });
    observer.observe($('content'),{childList:true});
    syncCopy();render();
    form.onsubmit=async e=>{
      e.preventDefault();if(busy)return;
      const status=form.querySelector('.campaign-status'), target=current(), active=selected();
      if(!target || !active.length){status.textContent='Select a destination and at least one stage.';return;}
      if(presetInputs.some(el=>el.value.trim()!==(presets[target.category]?.[el.dataset.preset] || ''))){status.textContent='Save the edited audience preset first.';return;}
      if(Number(fields.ageMin.value)>Number(fields.ageMax.value)){status.textContent='Maximum age must match or exceed minimum age.';return;}
      if(fields.productSet.value && active.some(c=>files[c.dataset.stage].length)){status.textContent='Remove uploaded media before using a catalog product set.';return;}
      busy=true;
      const controls=[...form.querySelectorAll('input,select,button,textarea'),$('createCampaign')].filter(el=>!el.disabled);
      controls.forEach(el=>el.disabled=true);
      try {
        const rows=[];
        for(const card of active){
          const id=card.dataset.stage,media=[];
          for(const item of files[id]){
            if(!item.asset){
              status.textContent='Uploading '+item.file.name+'…';
              let body=item.file;
              if(item.stored){
                const source=await fetch(item.url);
                if(!source.ok)throw Error('Store image unavailable. Choose another image.');
                body=await source.blob();
              }
              const response=await fetch('/admin/ad-media',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':item.file.type},body});
              if (!response.ok) {const err=await response.json().catch(()=>({}));throw Error(err.message || 'Upload failed (HTTP '+response.status+').');}
              item.asset=await response.json();
            }
            media.push(item.asset);
          }
          rows.push({stage:id,budget:Number(card.querySelector('[name=budget]').value),message:card.querySelector('[name=message]').value,media});
        }
        status.textContent='Creating paused campaign…';
        const result=await api('ads',{key,target:target.key,name:fields.headline.value,stages:rows,productSet:fields.productSet.value,ageMin:Number(fields.ageMin.value),ageMax:Number(fields.ageMax.value),regions:[...regions.keys()]});
        if(panel.isConnected){$('notice').textContent='Paused campaign created. Meta ID '+result.campaign;await drawAds();}
      } catch(err){
        status.textContent=err.message;
        try{const result=await api('ads');if(panel.isConnected)$('adsHistory').innerHTML=historyTable(result.history);}catch{}
      } finally {busy=false;controls.forEach(el=>el.disabled=false);}
    };
  } catch(err){panel.textContent=err.message;}
}
