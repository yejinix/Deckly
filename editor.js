const $ = id => document.getElementById(id)
const frame=$('canvas'), title=$('name'), desk=$('desk')
const model=document.createElement('template').content
const base=`html,body{margin:0;background:#fff;overflow:hidden}*,*:before,*:after{box-sizing:border-box}
body>section[data-page]{position:relative!important;width:1280px!important;height:720px!important;overflow:hidden!important;margin:0!important}`
const policy="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:"
let pos=0, scale=1, selected, editing, showing=false, drag, historyIndex=-1
const historyList=[]
const slides=()=>Array.from(model.children).filter(e=>e.hasAttribute('data-page'))
const styles=()=>Array.from(model.children).filter(e=>e.localName==='style').map(e=>e.outerHTML).join('')
const current=()=>slides()[pos]
const root=()=>frame.contentDocument.body.querySelector('section')
const source=()=>styles()+'\n'+slides().map(e=>e.outerHTML).join('\n')
function parse(html){
  const t=document.createElement('template')
  t.innerHTML=html
  t.content.querySelectorAll('style[data-player],script,iframe,frame,object,embed,link,base,meta,noscript,template,foreignObject,animate,animateTransform,set,form,button,input,textarea,title').forEach(e=>e.remove())
  for(const e of t.content.querySelectorAll('*')){
    for(const a of [...e.attributes]){
      if(/^on|^(srcdoc|href|xlink:href|action|autofocus|contenteditable|srcset|is)$/i.test(a.name) || (a.name==='src'&&!a.value.startsWith('data:'))) e.removeAttribute(a.name)
    }
  }
  const f=t.content, css=[...f.querySelectorAll('style')]
  css.forEach(e=>e.remove())
  let items=[]
  for(const sel of ['[data-page],.slide,[data-slide]','section']){
    items=[...f.querySelectorAll(sel)].filter(e=>!e.parentElement?.closest(sel))
    if(items.length) break
  }
  if(!items.length) items=[f]
  const result=items.map(e=>{
    const page=document.createElement('section')
    for(const a of e.attributes||[]) page.setAttribute(a.name,a.value)
    page.setAttribute('data-page','')
    page.append(...e.childNodes)
    return page
  })
  model.replaceChildren(...css,...result)
  pos=0
}
function doc(page){
  return '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'">'+styles()+'<style>'+base+'*{animation:none!important;transition:none!important}body{user-select:none} [contenteditable]{user-select:text;outline:2px solid #6448ea}</style><body>'+page.outerHTML
}
function snapshot(){
  const html=source()
  if(historyList[historyIndex]?.html===html)return
  historyList.splice(++historyIndex)
  historyList.push({html,pos})
  if(historyList.length>40){historyList.shift();historyIndex--}
  $('state').textContent='尚未导出'
  buttons()
}
function buttons(){
  $('undo').disabled=historyIndex<=0
  $('redo').disabled=historyIndex===historyList.length-1
  $('del').disabled=slides().length===1
}
function restore(step){
  finish()
  const saved=historyList[historyIndex+step]
  if(!saved)return
  historyIndex+=step
  parse(saved.html);pos=saved.pos
  $('state').textContent='尚未导出'
  render()
}
function fit(){
  const pad=showing?0:68
  scale=Math.max(.05,Math.min((desk.clientWidth-pad)/1280,(desk.clientHeight-pad)/720))
  Object.assign($('paper').style,{width:1280*scale+'px',height:720*scale+'px'})
  frame.style.transform='scale('+scale+')'
  $('zoom').textContent=Math.round(scale*100)+'%'
  for(const el of $('list').querySelectorAll('iframe'))el.style.transform='scale('+el.parentElement.clientWidth/1280+')'
  outline()
}
new ResizeObserver(fit).observe(desk)
function render(){
  select(null)
  const all=slides()
  $('list').replaceChildren()
  all.forEach((page,i)=>{
    const item=document.createElement('div')
    item.className='thumb'+(i===pos?' active':'')
    item.innerHTML='<span>'+(i+1)+'</span><div><iframe sandbox tabindex="-1"></iframe></div>'
    item.querySelector('iframe').srcdoc=doc(page)
    item.onclick=()=>go(i)
    $('list').append(item)
  })
  $('count').textContent=all.length
  $('index').textContent='第 '+(pos+1)+' / '+all.length+' 页'
  frame.onload=()=>{
    const d=frame.contentDocument
    d.onpointerdown=start
    d.onpointermove=e=>move(e.clientX,e.clientY)
    d.onpointerup=end
    d.ondblclick=edit
    d.onkeydown=keys
    d.onclick=e=>{if(showing)go(pos+1);else e.preventDefault()}
    $('bg').value=hex(getComputedStyle(root()).backgroundColor)
    fit()
  }
  frame.srcdoc=doc(current())
  buttons();fit()
  $('list').children[pos].scrollIntoView({block:'nearest'})
}
function go(i){
  if(!slides()[i])return
  finish();pos=i;render()
}
function commit(){
  if(editing)return
  current().replaceWith(document.importNode(root(),true))
  snapshot()
  $('list').children[pos].querySelector('iframe').srcdoc=doc(current())
  select(selected)
}
function hex(color){
  return '#'+color.match(/\d+/g).slice(0,3).map(n=>Number(n).toString(16).padStart(2,'0')).join('')
}
function outline(){
  $('box').hidden=!selected||!!editing||showing
  if(!selected)return
  const r=selected.getBoundingClientRect()
  Object.assign($('box').style,{left:r.x*scale+'px',top:r.y*scale+'px',width:r.width*scale+'px',height:r.height*scale+'px'})
  for(const [key,n] of Object.entries({X:r.x,Y:r.y,W:r.width,H:r.height}))$(key).value=Math.round(n)
}
function select(el){
  selected=el
  $('props').hidden=!el
  $('empty').hidden=!!el
  $('tag').textContent=el?el.localName.toUpperCase():''
  outline()
  if(!el)return
  const s=getComputedStyle(el)
  $('size').value=Math.round(parseFloat(s.fontSize))
  $('color').value=hex(s.color);$('fill').value=hex(s.backgroundColor)
  $('font').value=el.style.fontFamily.replace(/"/g,'')
  $('bold').classList.toggle('on',+s.fontWeight>=600)
  $('italic').classList.toggle('on',s.fontStyle==='italic')
}
function offset(x,y){
  selected.style.translate=x+'px '+y+'px'
}
function origin(){
  const [x,y]=getComputedStyle(selected).translate.split(' ').map(parseFloat)
  return {x:x||0,y:y||0}
}
function start(e){
  if(showing||e.button!==0||editing?.contains(e.target))return
  finish()
  const el=e.target.closest('svg')||e.target
  select(root().contains(el)&&el!==root()?el:null)
  if(!selected)return
  e.preventDefault()
  selected.setPointerCapture(e.pointerId)
  drag={...origin(),sx:e.clientX,sy:e.clientY}
}
function move(x,y){
  if(!drag)return
  const dx=x-drag.sx,dy=y-drag.sy
  if(drag.resize){
    selected.style.width=Math.max(10,drag.w+dx)+'px'
    selected.style.height=Math.max(10,drag.h+dy)+'px'
  }else if(Math.abs(dx)+Math.abs(dy)>2)offset(drag.x+dx,drag.y+dy)
  outline()
}
function end(){if(drag){drag=null;commit()}}
$('resize').onpointerdown=e=>{
  e.target.setPointerCapture(e.pointerId)
  drag={resize:true,sx:e.clientX/scale,sy:e.clientY/scale,w:+$('W').value,h:+$('H').value}
}
$('resize').onpointermove=e=>move(e.clientX/scale,e.clientY/scale)
$('resize').onpointerup=end
function edit(){
  if(!selected||showing||selected.matches('img,svg,video'))return
  editing=selected
  editing.contentEditable='plaintext-only'
  editing.focus()
  editing.onblur=finish
  outline()
}
function finish(){
  if(!editing)return
  const el=editing
  editing=null;el.onblur=null;el.removeAttribute('contenteditable')
  commit()
}
function style(k,v){
  if(!selected)return
  selected.style[k]=v;commit()
}
for(const [id,key] of Object.entries({color:'color',fill:'backgroundColor',font:'fontFamily',size:'fontSize',W:'width',H:'height'})){
  $(id).onchange=e=>style(key,e.target.type==='number'?Math.max(1,+e.target.value)+'px':e.target.value)
}
for(const k of ['X','Y'])$(k).onchange=()=>{
  const {x,y}=origin(),r=selected.getBoundingClientRect()
  offset(x+(k==='X'?+$('X').value-r.x:0),y+(k==='Y'?+$('Y').value-r.y:0));commit()
}
$('bg').onchange=e=>{root().style.background=e.target.value;commit()}
$('bold').onclick=()=>style('fontWeight',+getComputedStyle(selected).fontWeight>=600?'400':'700')
$('italic').onclick=()=>style('fontStyle',getComputedStyle(selected).fontStyle==='italic'?'normal':'italic')
for(const k of ['left','center','right'])$(k).onclick=()=>style('textAlign',k)

function insert(type,url){
  const el=document.createElement(url?'img':'div')
  el.style.cssText='position:absolute;left:440px;top:290px;width:400px;z-index:10;'
  if(url){el.src=url;el.style.maxHeight='400px';el.style.objectFit='contain'}
  else if(type==='text'){el.textContent='双击编辑文字';el.style.fontSize='42px'}
  else el.style.cssText+='height:140px;background:#8974ff;border-radius:10px'
  root().append(el);select(el);commit()
}
$('text').onclick=()=>insert('text')
$('shape').onclick=()=>insert('shape')
$('pic').onclick=()=>$('upload').click()
$('upload').onchange=e=>{
  const file=e.target.files[0]
  if(!file||!/^image\/(png|jpeg|webp|gif)$/.test(file.type))return
  const reader=new FileReader()
  reader.onload=()=>insert('image',reader.result)
  reader.readAsDataURL(file);e.target.value=''
}
$('remove').onclick=()=>{selected.remove();select(null);commit()}
$('clone').onclick=()=>{
  const el=selected.cloneNode(true),{x,y}=origin()
  selected.after(el);select(el);offset(x+25,y+25);commit()
}
$('undo').onclick=()=>restore(-1)
$('redo').onclick=()=>restore(1)
$('add').onclick=$('copy').onclick=e=>{
  const page=current().cloneNode(e.currentTarget.id==='copy')
  current().after(page);pos++;snapshot();render()
}
$('del').onclick=()=>{current().remove();pos=Math.min(pos,slides().length-1);snapshot();render()}
const dialog=document.querySelector('dialog'), area=document.querySelector('textarea')
$('code').onclick=()=>{area.value=source();dialog.showModal()}
$('cancel').onclick=()=>dialog.close()
$('apply').onclick=()=>{parse(area.value);snapshot();render();dialog.close()}
$('open').onclick=()=>$('file').click()
$('file').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  const html=await file.text()
  e.target.value=''
  if(!confirm('将替换当前文稿，可撤销。仅导入静态内容，脚本、外部样式及非内嵌图片可能丢失。建议保留原件。'))return
  parse(html);title.value=file.name.replace(/\.html?$/i,'');snapshot();render()
}
function show(on){
  finish();select(null);showing=on
  document.body.classList.toggle('show',on)
  fit()
  if(on)document.documentElement.requestFullscreen?.().catch(()=>{})
  else if(document.fullscreenElement)document.exitFullscreen()
}
$('play').onclick=()=>show(true)
document.onfullscreenchange=()=>{if(!document.fullscreenElement&&showing)show(false)}
function keys(e){
  if(dialog.open||e.target.matches('input,select,textarea'))return
  const k=e.key
  if(editing){if(k==='Escape')editing.blur();return}
  if(showing){
    if(k==='Escape')show(false)
    if(['ArrowRight','ArrowDown',' '].includes(k))go(pos+1)
    if(['ArrowLeft','ArrowUp'].includes(k))go(pos-1)
    e.preventDefault();return
  }
  if(e.ctrlKey||e.metaKey){
    if(['z','y','s'].includes(k)){e.preventDefault();if(k==='s')$('save').click();else restore(k==='y'||e.shiftKey?1:-1)}
  }else if(k==='Escape')select(null)
  else if(k==='Delete'&&selected)$('remove').click()
  else if(k.startsWith('Arrow')){
    e.preventDefault()
    const dx=(k==='ArrowRight')-(k==='ArrowLeft'),dy=(k==='ArrowDown')-(k==='ArrowUp')
    if(!selected)return go(pos+dx+dy)
    const {x,y}=origin(),step=e.shiftKey?10:1
    offset(x+step*dx,y+step*dy);commit()
  }
}
document.onkeydown=keys
// Runs independently inside the exported document.
function player(){
  const pages=Array.from(document.body.children).filter(e=>e.hasAttribute('data-page'))
  let i=0
  function draw(n){
    i=Math.min(Math.max(0,n),pages.length-1)
    pages.forEach((p,j)=>p.toggleAttribute('data-off',j!==i))
    const s=Math.min(innerWidth/1280,innerHeight/720)
    document.body.style.transform='translate(-50%,-50%) scale('+s+')'
  }
  window.onresize=()=>draw(i)
  window.onclick=()=>draw(i+1)
  window.onkeydown=e=>{
    if(['ArrowRight','ArrowDown',' '].includes(e.key))draw(i+1)
    if(['ArrowLeft','ArrowUp'].includes(e.key))draw(i-1)
    if(e.key==='Home')draw(0)
    if(e.key==='End')draw(pages.length-1)
  }
  draw(0)
}
$('save').onclick=()=>{
  finish()
  const name=title.value.trim()||'Deckly'
  const nonce=crypto.randomUUID().replaceAll("-","")
  const html=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${policy}; script-src 'nonce-${nonce}'">
<title>${name.replaceAll('&','&amp;').replaceAll('<','&lt;')}</title>
<style data-player>${base}html{background:black}body{width:1280px;height:720px;position:absolute;left:50%;top:50%}body>section[data-page][data-off]{display:none!important}</style></head>
<body>${source()}<script nonce="${nonce}">(${player.toString()})()</script></body></html>`
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([html],{type:'text/html'}))
  a.download=name+'.html';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  $('state').textContent='已请求导出'
}
parse(sample);snapshot();render()
$('state').textContent='本地示例'


