function salesWorkspace(panel,history) {
  const host=document.createElement('section');
  host.className='ad-workspace';
  panel.append(host);
  const campaigns=history.filter(c=>c.campaign);
  const options=campaigns.map(c=>'<option value="'+safe(c.campaign)+'">'+safe(c.name)+' · '+safe(c.campaign)+'</option>').join('');
  const choose='<option value="">Choose a campaign</option>'+options;
  host.innerHTML=box('Sales performance','',`<form class="ad-toolbar" data-task="report">
    <label>Reporting window<select name="days"><option>7</option><option selected>30</option><option>90</option></select></label>
    <label>Store orders<select name="orderMethod"><option value="all">All payment methods</option><option value="cod">COD</option><option value="semi">Semi-COD</option><option value="prepaid">Prepaid</option></select></label>
    <label>Group by<select name="group"><option value="campaign">Campaign</option><option value="set">Ad set / funnel stage</option><option value="ad">Ad / creative</option></select></label>
    <button>Load report</button><span role="status"></span></form>
    <p class="hint">Store orders use the last tagged Meta click within seven days. Payment filters apply to store orders. Spend covers the whole ad. Delivery uses the current order status. Meta purchases use the ad account’s attribution setting.</p><div data-report></div>`)+
    box('Catalog sync','',`<form data-task="catalog" class="ad-toolbar"><button>Sync storefront catalog</button><span role="status"></span></form>
    <p class="hint">Uploads prices, stock and product links now and schedules a daily refresh in Meta.</p>`)+
    box('Campaign controls','',`<form class="ad-toolbar" data-task="inventory"><label>Campaign<select name="campaign" required>${choose}</select></label><button>Load controls</button><span role="status"></span></form><div data-controls></div>`)+
    box('Creative A/B test','',`<form data-task="experiment" class="ad-toolbar"><label>Experiment name<input name="name" maxlength="125" required></label>
    <label>Campaign A<select name="first" required>${choose}</select></label><label>Campaign B<select name="second" required>${choose}</select></label>
    <label>Start (local time)<input type="datetime-local" name="start" required></label><label>End (local time)<input type="datetime-local" name="end" required></label>
    <button>Create 50/50 test</button><span role="status"></span></form><p class="hint">Choose campaigns with the same audience, budget and schedule and one creative variant each. Check delivery status before the test starts.</p><form class="ad-toolbar" data-task="studies"><button>Load test history</button><span role="status"></span></form><div data-studies></div>`);
  let report;
  const reportForm=host.querySelector('[data-task=report]');
  const grouped=()=>{
    if(!report)return;
    const level=reportForm.elements.group.value;
    const groups=new Map(), spend=new Map();
    const metrics=['spend','purchases','value','placed','delivered','cancelled','deliveredValue','cod','semi'];
    for(const row of report.rows){
      const key=row[level];
      const item=groups.get(key)||{name:level==='ad'?row.name:level==='set'?row.stage:row.campaignName};
      for(const metric of metrics)item[metric]=(item[metric]||0)+row[metric];
      groups.set(key,item);
      spend.set(row.campaign,(spend.get(row.campaign)||0)+row.spend);
    }
    const fmt=n=>'₹'+Number(n).toLocaleString('en-IN',{maximumFractionDigits:2});
    const ratio=(a,b)=>b?(a/b).toFixed(2)+'×':'—';
    const alerts=report.alerts.filter(a=>a.amount>0 && spend.get(a.campaign)>=a.amount);
    host.querySelector('[data-report]').innerHTML='<p>'+safe(report.start)+' – '+safe(report.end)+'</p>'+
      alerts.map(a=>'<p role="status">Spend alert · '+safe(campaigns.find(c=>c.campaign===a.campaign)?.name||a.campaign)+' · '+fmt(spend.get(a.campaign))+' of '+fmt(a.amount)+'</p>').join('')+
      table(['Name','Spend','Meta purchases','Cost / purchase','Meta ROAS','Placed orders','COD placed','Semi-COD placed','Delivered','Cancelled','Cost / delivered','Delivered ROAS'],
      [...groups.values()].sort((a,b)=>b.spend-a.spend).map(r=>'<tr>'+[r.name,fmt(r.spend),r.purchases,r.purchases?fmt(r.spend/r.purchases):'—',ratio(r.value,r.spend),r.placed,r.cod,r.semi,r.delivered,r.cancelled,r.delivered?fmt(r.spend/r.delivered):'—',ratio(r.deliveredValue,r.spend)].map(v=>'<td>'+safe(v)+'</td>').join('')+'</tr>'),'No spend or tagged orders in this period.');
  };
  reportForm.elements.group.onchange=grouped;
  const controls=host.querySelector('[data-controls]');
  const renderControls=(result)=>{
    const {campaign,sets,ads}=result;
    function objectRow(row,kind){
      const prefix='<form class="ad-toolbar" data-task="control"><input type="hidden" name="campaign" value="'+safe(campaign.id)+'"><input type="hidden" name="kind" value="'+kind+'"><input type="hidden" name="id" value="'+safe(row.id)+'">';
      const status=row.status==='ACTIVE'?'PAUSED':'ACTIVE';
      const statusForm=prefix+'<input type="hidden" name="operation" value="status"><button name="value" value="'+status+'">'+(status==='ACTIVE'?'Activate':'Pause')+'</button><span role="status"></span></form>';
      return '<tr><td>'+safe(kind)+'</td><td>'+safe(row.name)+'</td><td>'+safe(row.status)+'</td><td>'+statusForm+'</td><td>'+
        (kind==='adset'?prefix+'<input type="hidden" name="operation" value="budget"><label>Daily ₹<input required type="number" min="1" step="1" name="value" value="'+safe(Number(row.daily_budget||0)/100)+'"></label><button>Save</button><span role="status"></span></form>':'—')+
        '</td><td>'+(kind==='adset'?safe(row.end_time||'Open ended')+prefix+'<input type="hidden" name="operation" value="end"><label>New end (local time)<input required type="datetime-local" name="value"></label><button>Set end</button><span role="status"></span></form>':'—')+'</td></tr>';
    }
    controls.innerHTML=table(['Level','Name','Status','Delivery','Budget','End'],[objectRow(campaign,'campaign'),...sets.map(s=>objectRow(s,'adset')),...ads.map(a=>objectRow(a,'ad'))],'')+
      '<form class="ad-toolbar" data-task="alert"><input type="hidden" name="campaign" value="'+safe(campaign.id)+'"><label>Spend alert for reporting window (₹; 0 disables)<input type="number" required name="amount" min="0" step="1"></label><button>Save alert</button><span role="status"></span></form>';
  };
  host.querySelector('[name=campaign]').onchange=()=>controls.replaceChildren();
  host.onsubmit=async e=>{
    e.preventDefault();
    const form=e.target, action=form.dataset.task;
    const values=Object.fromEntries(new FormData(form));
    if(action==='control'){
      if(values.operation==='status'){
        values.value=e.submitter.value;
        if(values.value==='ACTIVE' && !confirm('Activate this '+values.kind+' on Meta? Eligible ads can begin spending.')) return;
      }
      if(values.operation==='budget')values.value=Number(values.value);
      if(values.operation==='end')values.value=new Date(values.value).toISOString();
    }
    if(action==='alert')values.amount=Number(values.amount);
    if(action==='experiment'){
      values.start=new Date(values.start).toISOString();values.end=new Date(values.end).toISOString();
    }
    const button=e.submitter,status=form.querySelector('[role=status]');
    if(button.disabled)return;
    button.disabled=true;status.textContent='Working…';
    try {
      const result=await api('ad-tools',{...values,action});
      if(action==='report'){report=result;grouped();}
      if(action==='studies')host.querySelector('[data-studies]').innerHTML=table(['Test','Meta study ID','Campaign A','Campaign B','Start','End'],result.map(s=>'<tr>'+[s.name,s.study||'Check status in Meta',s.first_campaign,s.second_campaign,date(Number(s.starts)*1000),date(Number(s.ends)*1000)].map(v=>'<td>'+safe(v)+'</td>').join('')+'</tr>'),'No tests created here.');
      if(action==='inventory')renderControls(result);
      if(action==='control')renderControls(await api('ad-tools',{action:'inventory',campaign:values.campaign}));
      status.textContent=action==='experiment'?'Study created · '+result.id:action==='catalog'?'Feed scheduled · Upload '+result.upload:action==='alert'?'Alert saved.':'Updated.';
    }catch(err){status.textContent=err.message;}finally{button.disabled=false;}
  };
}

