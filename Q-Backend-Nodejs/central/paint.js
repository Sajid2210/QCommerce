function paintPicker(label,value,required){
  const field=document.createElement('div');
  field.className='paint-field';
  field.innerHTML='<span></span><details><summary><i></i><b></b></summary><div class="paint-pop"><canvas width="224" height="128"></canvas><label>Hue<input type="range" min="0" max="359"></label><label>HEX<input class="hex" placeholder="#RRGGBB" pattern="#[0-9a-fA-F]{6}" maxlength="7"></label></div></details>';
  field.firstChild.textContent=label;
  const details=field.querySelector('details'),summary=field.querySelector('summary');
  const hex=field.querySelector('.hex'),hue=field.querySelector('[type=range]');
  const canvas=field.querySelector('canvas'),ctx=canvas.getContext('2d');
  summary.setAttribute('aria-label',label);
  hex.required=required;hex.value=value;
  let sat=1,brightness=1;
  function draw(){
    ctx.fillStyle='hsl('+hue.value+' 100% 50%)';ctx.fillRect(0,0,224,128);
    const horizontal=ctx.createLinearGradient(0,0,224,0);
    horizontal.addColorStop(0,'white');horizontal.addColorStop(1,'transparent');
    ctx.fillStyle=horizontal;ctx.fillRect(0,0,224,128);
    const vertical=ctx.createLinearGradient(0,0,0,128);
    vertical.addColorStop(0,'transparent');vertical.addColorStop(1,'black');
    ctx.fillStyle=vertical;ctx.fillRect(0,0,224,128);
    ctx.beginPath();ctx.arc(sat*223,(1-brightness)*127,5,0,2*Math.PI);
    ctx.strokeStyle='black';ctx.lineWidth=3;ctx.stroke();ctx.strokeStyle='white';ctx.lineWidth=1.5;ctx.stroke();
  }
  function preview(){
    const valid=/^#[0-9a-f]{6}$/i.test(hex.value);
    summary.querySelector('i').style.backgroundColor=valid?hex.value:'transparent';
    summary.querySelector('b').textContent=hex.value||'Choose paint';
    draw();
  }
  function fromHex(){
    if(/^#[0-9a-f]{6}$/i.test(hex.value)){
      const [r,g,b]=hex.value.slice(1).match(/../g).map(v=>parseInt(v,16)/255);
      brightness=Math.max(r,g,b);const delta=brightness-Math.min(r,g,b);
      sat=brightness?delta/brightness:0;
      if(delta)hue.value=Math.round(60*((brightness===r?(g-b)/delta+6:brightness===g?(b-r)/delta+2:(r-g)/delta+4)%6))%360;
    }
    preview();
  }
  function pick(){
    const h=Number(hue.value)/60;
    const component=n=>{const k=(n+h)%6;return Math.round(255*brightness*(1-sat*Math.max(0,Math.min(k,4-k,1)))).toString(16).padStart(2,'0')};
    hex.value='#'+[5,3,1].map(component).join('').toUpperCase();
    preview();field.closest('form').dataset.dirty='true';
  }
  function point(e){
    const rect=canvas.getBoundingClientRect(),clamp=n=>Math.min(1,Math.max(0,n));
    sat=clamp((e.clientX-rect.left)/rect.width);brightness=1-clamp((e.clientY-rect.top)/rect.height);pick();
  }
  canvas.onpointerdown=e=>{e.preventDefault();canvas.setPointerCapture(e.pointerId);point(e)};
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))point(e)};
  hue.oninput=pick;hex.oninput=fromHex;hex.oninvalid=()=>{details.open=true};
  field.onkeydown=e=>{if(e.key==='Escape'){details.open=false;summary.focus()}};
  field.onfocusout=e=>{if(!field.contains(e.relatedTarget))details.open=false};
  hue.value=0;fromHex();return field;
}
