'use strict';
const $=id=>document.getElementById(id);
const safe=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>'₹'+Number(v).toLocaleString('en-IN');
const date=v=>new Date(v).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
const steps=['Placed','Packed','Shipped','Delivered'];
let token=sessionStorage.getItem('qcentral.session'), tab='Overview', query='', data={products:[],orders:[]};
function signout(){token=null;sessionStorage.removeItem('qcentral.session');data={products:[],orders:[]};$('content').replaceChildren();$('details').replaceChildren();$('dialog').close();$('desk').hidden=true;$('gate').hidden=false}
async function api(path,payload){
  const opt={headers:{}};if(token)opt.headers.Authorization='Bearer '+token;
  if(payload){opt.method='POST';opt.headers['Content-Type']='application/json';opt.body=JSON.stringify(payload)}
  const r=await fetch('/admin/'+path,opt);const result=await r.json();
  if(!r.ok){if(r.status===401&&path!=='login')signout();throw Error(result.message)}
  return result;
}
async function refresh(){const key=token;const result=await api('data');if(key!==token)return;data=result;$('desk').hidden=false;$('gate').hidden=true;$('notice').textContent='';draw()}
function table(headers,rows,empty){return rows.length?'<div class="scroll"><table><thead><tr>'+headers.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>':'<p class="empty">'+empty+'</p>'}
function products(list){return table(['Product','SKU','Variation','Category','Price','Stock',''],list.map(p=>'<tr><td><b>'+safe(p.name)+'</b></td><td>'+safe(p.sku||'Needs completion')+'</td><td>'+safe(productGroup(p.id)?productGroup(p.id).name+' ('+productGroup(p.id).ids.length+')':'No Variations')+'</td><td>'+safe(p.category)+'</td><td>'+money(p.price)+'</td><td>'+p.stock+'</td><td><button data-edit="'+p.id+'">Edit</button> <button data-remove="'+p.id+'">Delete</button></td></tr>'),'No matching products.')}
function orders(list){return table(['Order','Customer','Date','Status','Total',''],list.map(o=>'<tr><td>#'+safe(o.id.slice(0,8))+'</td><td>'+safe(o.shipping.name)+'</td><td>'+date(o.placed_at)+'</td><td><span class="pill">'+safe(o.status)+'</span></td><td>'+money(o.total)+'</td><td><button data-order="'+safe(o.id)+'">View</button></td></tr>'),'No orders to show. Storefront COD orders appear here.')}
function box(title,side,body){return '<section class="box"><div class="bar"><h2>'+title+'</h2>'+side+'</div>'+body+'</section>'}
function matches(...values){return values.join(' ').toLowerCase().includes(query.toLowerCase())}
let showArchived=false;
function listing(){return tab==='Products'?products(data.products.filter(p=>matches(p.name,p.category,p.sku))):orders(data.orders.filter(o=>o.archived===showArchived && matches(o.id,o.shipping.name,o.status)))}
function draw(){
  const route=location.hash.match(/^#(products|categories|series|groups|banners|promos|blogs|coupons)(?:\/([\w-]+))?(?:\?product=(\d+))?$/);
  const userRoute=location.hash.match(/^#(admins|customers)$/);
  if(location.hash==='#logos')tab='Logos';
  if(location.hash==='#images')tab='Images';
  if(location.hash==='#reviews')tab='Reviews';
  if(userRoute){managerTab=userRoute[1];tab='Users'}
  if(route){managerTab=route[1];tab=Object.keys(menus).find(key=>menus[key].some(([section])=>section===managerTab))}
  $('refresh').hidden=!!route?.[2];
  $('title').textContent=tab==='Overview'?'Operations overview':tab;
  document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  if(route?.[2]){
    const [,kind,id,origin]=route;
    if(kind==='products'&&id==='bulk'){bulkEditor();return}
    const record=data[kind].find(item=>String(kind==='coupons'?item.code:item.id)===id);
    if(id==='new'||record){
      if(kind==='coupons'){couponEditor(record);return}
      if(kind==='series'||kind==='groups'){
        const current=origin && data.products.find(p=>p.id===Number(origin))?.id;
        collectionEditor(kind,record,current);
      }else editor(kind,record);
      return;
    }
    $('notice').textContent=names[kind]+' unavailable.';
    history.replaceState(null,'','#'+kind);
    $('refresh').hidden=false;
  }
  if(tab==='Leads'){
    $('content').innerHTML=box('Checkout leads','',table(['Name','Phone','Cart at checkout','Created',''],data.leads.map(l=>
      '<tr><td>'+safe(l.name)+'</td><td>'+safe(l.phone)+'</td><td>'+l.items.map(i=>safe(i.qty)+' x '+safe(i.name)+' - '+money(i.price*i.qty)).join('<br>')+'</td><td>'+date(Number(l.created))+'</td><td><button data-delete-lead="'+safe(l.id)+'">Delete</button></td></tr>'),'No open checkout leads.'));
    $('content').querySelectorAll('[data-delete-lead]').forEach(button=>button.onclick=async()=>{
      if(!confirm('Delete this checkout lead?'))return;
      button.disabled=true;
      try{await api('delete-lead',{id:button.dataset.deleteLead});await refresh();}catch(error){$('notice').textContent=error.message;button.disabled=false;}
    });
    return;
  }
  if(tab==='Ads'){drawAds();return}
  if(tab==='Logos'){drawLogos();return}
  if(tab==='Images'){drawImages();return}
  if(tab==='Reviews'){drawReviews();return}
  if(tab==='Coupons'){drawCoupons();return}
  if(['Products','Slider','Blogs','Users'].includes(tab)){drawManager();return}
  if(tab==='Overview'){
    const active=data.orders.filter(o=>!o.archived);
    const metrics=[['Order value',money(active.reduce((s,o)=>s+o.total,0))],['Orders',active.length],['Products',data.products.length],['Units in stock',data.products.reduce((s,p)=>s+p.stock,0)]];
    $('content').innerHTML='<div class="stats">'+metrics.map(([n,v])=>'<div class="stat"><small>'+n+'</small><b>'+v+'</b></div>').join('')+'</div>'+box('Latest orders','<button data-tab="Orders">All orders</button>',orders(active.slice(0,5)))+box('Inventory','<button data-tab="Products">All products</button>',products([...data.products].sort((a,b)=>a.stock-b.stock).slice(0,5)));
  }else {
    $('content').innerHTML=box(showArchived?'Archived orders':'Active orders','<div class="actions"><button id="orderView">'+(showArchived?'View active orders':'View archive')+'</button><input id="search" type="search" aria-label="Search orders" placeholder="Search orders" value="'+safe(query)+'"></div>','<div id="list">'+listing()+'</div>');
    $('orderView').onclick=()=>{showArchived=!showArchived;query='';draw()};
  }
}
function open(title,body){$('dialogTitle').textContent=title;$('details').innerHTML=body+'<p class="error" id="formError" role="alert"></p>';if(!$('dialog').open)$('dialog').showModal()}
function order(o){
  const next=!o.archived && steps.includes(o.status)?steps[steps.indexOf(o.status)+1]:null;
  open('Order #'+o.id.slice(0,8),'<p class="hint">'+safe(o.id)+'</p><p><span class="pill">'+safe(o.status)+'</span> · '+date(o.placed_at)+'</p><h3>Delivery</h3><p>'+safe(o.shipping.name)+'<br>'+safe(o.shipping.address)+'<br>PIN '+safe(o.shipping.pin)+'</p>'+o.items.map(i=>'<div class="row"><span>'+safe(i.name)+' × '+i.quantity+'</span><b>'+money(i.unitPrice*i.quantity)+'</b></div>').join('')+(o.shipping.paidPaise!=null?'<div class="row"><b>'+safe(o.shipping.method)+' · Paid</b><b>'+money(o.shipping.paidPaise/100)+'</b></div>':'')+'<div class="row"><b>Due on delivery</b><b>'+money(o.shipping.duePaise!=null?o.shipping.duePaise/100:o.total)+'</b></div>'+(next?'<button class="primary" id="advance">Mark as '+next.toLowerCase()+'</button>':''));
  const archive=document.createElement('button');
  archive.textContent=o.archived?'Restore order':'Archive order';
  archive.onclick=()=>update('archive-order',{id:o.id,archived:!o.archived});
  $('details').append(archive);
  if(!o.archived && ['Placed','Packed'].includes(o.status)){
    const cancel=document.createElement('button');
    cancel.textContent='Record cancellation';
    $('details').append(cancel);
    cancel.onclick=()=>{
      const paid=o.shipping.paidPaise>0;
      if(confirm((paid?'Confirm the payment has already been refunded. ':'')+'Cancel this order and return its items to stock?')){
        update('fulfill',{id:o.id,status:'Cancelled',refundHandled:paid});
      }
    };
  }
  if(next)$('advance').onclick=()=>update('fulfill',{id:o.id,status:next});
}
async function update(path,body){
  const buttons=$('details').querySelectorAll('button');buttons.forEach(b=>b.disabled=true);
  try{await api(path,body);$('dialog').close();await refresh()}catch(e){($('dialog').open?$('formError'):$('notice')).textContent=e.message}finally{buttons.forEach(b=>b.disabled=false)}
}
$('login').onsubmit=async e=>{e.preventDefault();const form=e.target,button=form.querySelector('button[type=submit]');button.disabled=true;try{token=(await api('login',Object.fromEntries(new FormData(form)))).token;sessionStorage.setItem('qcentral.session',token);form.reset();$('loginError').textContent='';await refresh()}catch(err){$('loginError').textContent=err.message}finally{button.disabled=false}};
$('out').onclick=async()=>{try{await api('logout',{});signout()}catch(e){$('notice').textContent=e.message}};
$('refresh').onclick=()=>refresh().catch(e=>$('notice').textContent=e.message);
$('close').onclick=()=>$('dialog').close();
document.addEventListener('click',e=>{const d=e.target.closest('button')?.dataset;if(!d)return;if(d.tab){if(location.hash)history.replaceState(null,'',location.pathname+location.search);managerTab='';tab=d.tab;query='';draw()}if(d.edit!==undefined)location.hash='products/'+d.edit;if(d.order)order(data.orders.find(o=>o.id===d.order))});
document.addEventListener('input',e=>{if(e.target.id==='search'){query=e.target.value;$('list').innerHTML=listing()}});
setInterval(()=>{if(token&&['Orders','Overview','Leads'].includes(tab)&&!document.hidden&&!$('dialog').open&&document.activeElement?.id!=='search')refresh().catch(e=>$('notice').textContent=e.message)},30000);
if(token)refresh().catch(e=>$('loginError').textContent=e.message);
const passwordField = $('adminPassword');
const togglePassword = $('togglePassword');
function setPasswordVisible(visible) {
  passwordField.type = visible ? 'text' : 'password';
  togglePassword.textContent = visible ? 'Hide' : 'Show';
  togglePassword.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
}
togglePassword.addEventListener('click', () => setPasswordVisible(passwordField.type === 'password'));
$('login').addEventListener('submit', () => setPasswordVisible(false));

window.addEventListener('hashchange',()=>{if(token&&!$('desk').hidden){$('dialog').close();draw();window.scrollTo(0,0)}});
