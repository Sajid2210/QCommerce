function salesWorkspace(panel) {
  const host=document.createElement('section');
  host.className='ad-workspace';
  panel.append(host);
  host.innerHTML=box('Sales performance','',`<form class="ad-toolbar sales-filters" data-task="report">
    <label>Reporting window<select name="days"><option value="7">7 days</option><option value="30" selected>30 days</option><option value="90">90 days</option></select></label>
    <label>Store orders<select name="orderMethod"><option value="all">All payment methods</option><option value="cod">COD</option><option value="semi">Semi-COD</option><option value="prepaid">Prepaid</option></select></label>
    <label>Group by<select name="group"><option value="campaign">Campaign</option><option value="set">Ad set / funnel stage</option><option value="ad">Ad / creative</option></select></label>
    <button>Load report</button><span role="status"></span></form>
    <details class="sales-notes"><summary>How orders are matched</summary>
      <p>Spend and website purchases come from the connected Meta account. Store orders use the last tagged Meta click within seven days. Payment filters apply to store orders. Delivery uses the current order status.</p>
      <p>To match store orders from manual ads, use these URL parameters in Ads Manager:</p>
      <code>utm_source=meta&amp;utm_medium=paid_social&amp;utm_campaign={{campaign.id}}&amp;utm_term={{adset.id}}&amp;utm_content={{ad.id}}</code>
    </details><div class="sales-results" data-report></div>`)+
    box('Catalog sync','',`<form data-task="catalog" class="ad-toolbar"><button>Sync storefront catalog</button><span role="status"></span></form>
    <p class="hint">Uploads prices, stock and product links now and schedules a daily refresh in Meta.</p>`);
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
      alerts.map(a=>'<p role="status">Spend alert · '+safe(report.rows.find(r=>r.campaign===a.campaign)?.campaignName||a.campaign)+' · '+fmt(spend.get(a.campaign))+' of '+fmt(a.amount)+'</p>').join('')+
      table([{campaign:'Campaign',set:'Ad set',ad:'Ad'}[level],'Spend','Meta purchases','Cost / purchase','Meta ROAS','Placed orders','COD placed','Semi-COD placed','Delivered','Cancelled','Cost / delivered','Delivered ROAS'],
      [...groups.values()].sort((a,b)=>b.spend-a.spend).map(r=>'<tr>'+[r.name,fmt(r.spend),r.purchases,r.purchases?fmt(r.spend/r.purchases):'—',ratio(r.value,r.spend),r.placed,r.cod,r.semi,r.delivered,r.cancelled,r.delivered?fmt(r.spend/r.delivered):'—',ratio(r.deliveredValue,r.spend)].map(v=>'<td>'+safe(v)+'</td>').join('')+'</tr>'),'No spend or tagged orders in this period.');
  };
  reportForm.elements.group.onchange=grouped;
  function clearReport(){
    report=null;
    host.querySelector('[data-report]').replaceChildren();
    reportForm.querySelector('[role=status]').textContent='';
  }
  reportForm.elements.days.onchange=clearReport;
  reportForm.elements.orderMethod.onchange=clearReport;
  host.onsubmit=async e=>{
    e.preventDefault();
    const form=e.target, action=form.dataset.task;
    const values=Object.fromEntries(new FormData(form));
    const button=e.submitter,status=form.querySelector('[role=status]');
    if(button.disabled)return;
    button.disabled=true;
    if(action==='report'){
      clearReport();status.textContent='Loading report…';
      form.elements.days.disabled=true;form.elements.orderMethod.disabled=true;
    }else status.textContent='Syncing…';
    try {
      const result=await api('ad-tools',{...values,action});
      if(action==='report'){report=result;grouped();}
      status.textContent=action==='catalog'?'Feed scheduled · Upload '+result.upload:'';
    }catch(err){status.textContent=err.message;}finally{
      button.disabled=false;
      if(action==='report'){form.elements.days.disabled=false;form.elements.orderMethod.disabled=false;}
    }
  };
}

