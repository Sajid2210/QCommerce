const originalProductColumns=['Title','Slug','SKU','Category','Subcategory','Series','Regular price','Sale price','Stock','Model','Color name','Primary HEX','Second HEX','Gallery paths','Featured','Best seller'];
const driveColumns=Array.from({length:5},(_,i)=>'Drive image '+(i+1));
const productColumns=[...originalProductColumns.filter(name=>name!=='Gallery paths'),...driveColumns];
function catalogChoices(){
  const choices=(items,key)=>items.map(item=>{
    const duplicates=items.filter(other=>other[key].toLowerCase()===item[key].toLowerCase()).length>1;
    return {id:item.id,label:duplicates?item[key]+' ['+item.id+']':item[key]};
  });
  const mains=choices(data.categories.filter(c=>!c.parent),'title');
  for(const main of mains)main.children=choices(data.categories.filter(c=>c.parent===main.id),'title');
  return {mains,series:choices(data.series,'name')};
}
async function productTemplate(){
  const notes=['Enter up to 250 products on the Products sheet, one SKU per row.',
    'Choose Category first, then Subcategory and Series. Download a fresh template after catalog changes.',
    'Set box dimensions in cm and additional benefits under Manage Series.',
    'Model, Second HEX and Slug are optional. An empty slug is generated from Title.',
    'Enter a color name and a primary #RRGGBB. For two-tone paint, enter a second #RRGGBB.',
    'Enter whole numbers for prices and stock, including zero where applicable.',
    'Drive image 1 to 5 are optional. Paste a Google Drive file link in each cell, main image first.',
    'Set Drive access to Anyone with the link. Use a downloadable image up to 5.9 MB. Images are converted to WebP.',
    'Featured and Best seller accept Yes or No. A blank cell means No.'];
  const result=await api('workbook-template',{...catalogChoices(),headers:productColumns,notes});
  downloadWorkbook(result.data,'QCommerce-products.xlsx');
}
function downloadWorkbook(encoded,filename){
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download=filename;anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function encodeWorkbook(file){
  if(!file||!file.size||file.size>8000000||!file.name.toLowerCase().endsWith('.xlsx'))throw Error('Choose an .xlsx workbook up to 8 MB.');
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(Error('Workbook could not be read.'));reader.readAsDataURL(file);
  });
}
async function readProductSheet(file){
  const {rows:sheet}=await api('workbook-read',{data:await encodeWorkbook(file)});
  const header=sheet.shift();
  // Ignore the former per-product size in older templates without shifting paint or image fields.
  if(header?.[1][10]==='Box dimensions'){
    header[1].splice(10,1);
    for(const [,values] of sheet)values.splice(10,1);
  }
  const legacy=header?.[1][13]==='Gallery paths';
  const columns=legacy?originalProductColumns:productColumns.slice(0,-5);
  const driveStart=columns.length;
  if(header?.[0]!==1||columns.some((v,i)=>header[1][i]!==v)||
    ((!legacy||header[1].slice(driveStart).some(Boolean))&&driveColumns.some((v,i)=>header[1][driveStart+i]!==v)))throw Error('Use the column headers from the template.');
  const {mains,series}=catalogChoices(),rows=[];
  for(const [n,values] of sheet){
    const fail=msg=>{throw Error('Row '+n+': '+msg)};
    const [name,slug,sku,category,subcategory,seriesLabel,mrp,sale,stock,model,colorName,primary,second]=values;
    const gallery=legacy?values[13]:'';
    const [featured,bestSeller]=values.slice(driveStart-2,driveStart);
    const main=mains.find(c=>c.label===category),sub=main?.children.find(c=>c.label===subcategory),group=series.find(s=>s.label===seriesLabel);
    if(!main||!sub||!group)fail('Choose a current category, matching subcategory and series.');
    if(!/^#[a-f0-9]{6}$/i.test(primary)||second&&!/^#[a-f0-9]{6}$/i.test(second))fail('Enter six-digit HEX paint codes such as #FFFFFF.');
    function number(v,label){if(!/^\d+$/.test(v))fail('Enter a whole number for '+label+'.');return Number(v)}
    function flag(v){if(v&&!/^(yes|no)$/i.test(v))fail('Use Yes or No for storefront settings.');return /^yes$/i.test(v)}
    const links=values.slice(driveStart,driveStart+5);
    if(links.some(Boolean)&&!header[1][driveStart])fail('Download the latest template for Drive image columns.');
    rows.push({row:n,links,fields:{name,slug:slug||makeSlug(name),sku,categoryId:sub.id,seriesId:group.id,mrp:number(mrp,'regular price'),sale:number(sale,'sale price'),stock:number(stock,'stock'),model,
      colors:[{key:makeSlug(colorName),name:colorName,paints:[primary,second].filter(Boolean)}],images:gallery.split(/[,\n]/).map(s=>s.trim()).filter(Boolean),featured:flag(featured),bestSeller:flag(bestSeller)}});
  }
  if(!rows.length||rows.length>250)throw Error('Enter 1 to 250 products.');
  return rows;
}
function bulkEditor(){
  $('title').textContent='Bulk add products';
  $('content').innerHTML=`<div class="product-editor bulk-editor">
    <a class="back-products" href="#products">&larr; Back to products</a>
    <section class="bulk-card" aria-labelledby="bulkHeading">
      <div class="bulk-template"><div><h2 id="bulkHeading">Excel import</h2>
        <p>Enter one SKU per row. Add up to five optional Google Drive image links per product.</p></div>
        <button type="button" id="template">Download Excel template</button></div>
      <label for="bulkFile">Completed workbook (.xlsx)
        <input id="bulkFile" type="file" accept=".xlsx"></label>
      <div><button type="button" class="primary" id="bulkSave">Import products</button></div>
      <p id="bulkMessage" role="status"></p>
    </section></div>`;
  const message=$('bulkMessage'),file=$('bulkFile');
  function action(control,task){
    control.addEventListener('click',async()=>{
      control.disabled=true;message.textContent='';
      try{await task()}catch(err){message.textContent=err.message}finally{control.disabled=false}
    });
  }
  action($('template'),productTemplate);
  action($('bulkSave'),async()=>{
    const rows=await readProductSheet(file.files[0]);message.textContent='Importing '+rows.length+' products...';
    const downloaded=new Map();
    for(const row of rows){
      const imported=[];
      for(const [i,link] of row.links.entries()){
        if(!link)continue;
        message.textContent='Fetching row '+row.row+', Drive image '+(i+1)+'…';
        try{
          if(!downloaded.has(link))downloaded.set(link,(await api('drive-image',{link})).url);
          imported.push(downloaded.get(link));
        }catch(err){throw Error('Row '+row.row+', Drive image '+(i+1)+': '+err.message)}
      }
      row.fields.images=[...new Set([...imported,...row.fields.images])];
    }
    message.textContent='Saving products…';
    const result=await api('import-products',{rows:rows.map(({row,fields})=>({row,fields}))});file.value='';
    message.textContent=result.count+' products added.';
    await refresh();
    if(token)$('notice').textContent=result.count+' products added.';
  });
}

