function drawAds() {
  const panel=document.createElement('div');
  $('content').replaceChildren(panel);
  panel.innerHTML=box('Meta campaigns','<button type="button" data-refresh>Refresh campaigns</button>',
    '<p role="status" data-list-status></p><div data-campaign-list></div>');
  const list=panel.querySelector('[data-campaign-list]');
  const notice=panel.querySelector('[data-list-status]');
  const refreshButton=panel.querySelector('[data-refresh]');
  let campaigns=[], selected='', currency, days=30, revision=0, saving=false;
  const tool=(action,values={})=>api('ad-tools',{action,...values});
  const statusLabel=status=>({ACTIVE:'Active',PAUSED:'Paused',CAMPAIGN_PAUSED:'Campaign paused'})[status]||status||'—';
  const number=value=>value!=null && value!=='' && Number.isFinite(Number(value))
    ? Number(value).toLocaleString('en-IN',{maximumFractionDigits:2}) : '—';
  const cash=value=>value==null || value===''?'—':currency.format(Number(value));
  function budget(row,fallback){
    const scale=10**currency.resolvedOptions().maximumFractionDigits;
    if(Number(row.daily_budget)>0)return cash(row.daily_budget/scale)+' daily';
    if(Number(row.lifetime_budget)>0)return cash(row.lifetime_budget/scale)+' lifetime';
    return fallback;
  }
  function stats(entries){
    return '<dl class="campaign-facts">'+entries.map(([k,v])=>'<div><dt>'+safe(k)+'</dt><dd>'+safe(v)+'</dd></div>').join('')+'</dl>';
  }
  function performance(data){
    if(data.insightsError)return '<p role="status">'+safe(data.insightsError)+'</p>';
    const r=data.insights;
    if(!r)return '<p>No insights reported for this period.</p>';
    function resultValues(rows,format){
      return (rows||[]).flatMap(row=>(row.values||[]).map(item=>{
        const indicator=(row.indicator||'').replaceAll('_',' ');
        const window=(item.attribution_windows||[]).join(', ');
        return [format(item.value),indicator,window].filter(Boolean).join(' · ');
      })).join(' / ')||'—';
    }
    return '<p>'+safe(r.date_start)+' – '+safe(r.date_stop)+'</p>'+stats([
      ['Spend',cash(r.spend)],['Results',resultValues(r.results,number)],['Cost per result (CPR)',resultValues(r.cost_per_result,cash)],
      ['Reach',number(r.reach)],['Impressions',number(r.impressions)],['Clicks',number(r.clicks)],
      ['CTR',r.ctr==null?'—':number(r.ctr)+'%'],['CPC',cash(r.cpc)],['CPM',cash(r.cpm)]
    ]);
  }
  function renderList(){
    list.innerHTML=campaigns.map(c=>'<div class="campaign-item"><button type="button" data-campaign="'+safe(c.id)+'" aria-expanded="'+(c.id===selected)+'"><strong>'+safe(c.name)+'</strong><span>'+safe(statusLabel(c.effective_status||c.status))+'</span></button>'+
      (c.id===selected?'<div class="campaign-detail" data-detail aria-live="polite">Loading campaign…</div>':'')+'</div>').join('');
  }
  async function details(){
    const ticket=++revision, host=list.querySelector('[data-detail]');
    if(!selected || !host)return;
    try{
      const data=await tool('campaign-detail',{campaign:selected,days});
      if(ticket!==revision || !host.isConnected)return;
      const c=data.campaign;
      const item=campaigns.find(row=>row.id===c.id);
      Object.assign(item,c);
      host.previousElementSibling.querySelector('span').textContent=statusLabel(c.effective_status||c.status);
      host.innerHTML=stats([['Campaign ID',c.id],['Status',statusLabel(c.status)],['Delivery status',statusLabel(c.effective_status)],
        ['Objective',c.objective],['Budget',budget(c,'Set at ad set level')],['Start',c.start_time||'—'],['End',c.stop_time||'Open ended']])+
        '<div class="ad-toolbar"><button type="button" data-status="'+(c.status==='ACTIVE'?'PAUSED':'ACTIVE')+'">'+(c.status==='ACTIVE'?'Pause campaign':'Activate campaign')+'</button><span role="status" data-feedback></span></div>'+
        '<h3>Performance</h3><label>Reporting window<select data-days>'+[7,30,90].map(n=>'<option value="'+n+'" '+(days===n?'selected':'')+'>Last '+n+' days</option>').join('')+'</select></label>'+performance(data)+
        '<h3>Ad sets</h3>'+(data.setsError?'<p>'+safe(data.setsError)+'</p>':
          table(['Ad set','Delivery status','Budget','End'],data.sets.map(s=>'<tr>'+[s.name,statusLabel(s.effective_status||s.status),budget(s,'—'),s.end_time||'Open ended'].map(v=>'<td>'+safe(v)+'</td>').join('')+'</tr>'),'No ad sets.'));
    }catch(e){if(ticket===revision)host.textContent=e.message;}
  }
  async function refresh(){
    refreshButton.disabled=true;
    ++revision;list.replaceChildren();notice.textContent='Loading campaigns from Meta…';
    try{
      const result=await tool('campaign-list');
      if(!panel.isConnected)return;
      currency=new Intl.NumberFormat('en-IN',{style:'currency',currency:result.currency});
      campaigns=result.campaigns.sort((a,b)=>Number(b.status==='ACTIVE')-Number(a.status==='ACTIVE') || a.name.localeCompare(b.name));
      if(!campaigns.some(c=>c.id===selected))selected='';
      notice.textContent=campaigns.length?'':'No active or paused campaigns in this ad account.';
      renderList();await details();
    }catch(e){notice.textContent=e.message;}finally{refreshButton.disabled=false;}
  }
  refreshButton.onclick=refresh;
  list.onchange=e=>{
    if(e.target.matches('[data-days]') && !saving){days=Number(e.target.value);details();}
  };
  list.onclick=async e=>{
    const btn=e.target.closest('button');
    if(!btn || saving)return;
    if(btn.dataset.campaign){
      selected=selected===btn.dataset.campaign?'':btn.dataset.campaign;
      renderList();list.querySelector('[data-campaign="'+btn.dataset.campaign+'"]').focus();await details();return;
    }
    if(!btn.dataset.status)return;
    const status=btn.dataset.status;
    if(status==='ACTIVE' && !confirm('Activate this campaign on Meta? Eligible ads can begin spending.'))return;
    saving=true;btn.disabled=true;refreshButton.disabled=true;
    ++revision;
    const feedback=list.querySelector('[data-feedback]');
    feedback.textContent='Updating Meta…';
    try{
      await tool('campaign-status',{campaign:selected,status});
      await refresh();
    }catch(err){feedback.textContent=err.message;}
    finally{saving=false;btn.disabled=false;refreshButton.disabled=false;}
  };
  refresh();
  api('ads').then(({campaigns})=>{if(panel.isConnected)salesWorkspace(panel,campaigns);})
    .catch(error=>{if(panel.isConnected){const p=document.createElement('p');p.textContent=error.message;panel.append(p);}});
}
