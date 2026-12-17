const $ = id => document.getElementById(id)
const frame=$('canvas'), title=$('name'), desk=$('desk')
const model=document.createElement('template').content
const base=`[data-dk-pending]{visibility:hidden!important}[data-dk-out]{opacity:0;pointer-events:none}\nhtml,body{margin:0;background:#fff;overflow:hidden}
[data-dk-track]{width:1280px!important;height:720px!important;position:relative!important;transform:none!important;translate:none!important;inset:auto!important;margin:0!important;padding:0!important;overflow:hidden!important}
[data-dk-track]:not(:has([data-page]:not([data-off]))){display:none!important}*,*:before,*:after{box-sizing:border-box}
[data-dk-framework]{transform:none!important;translate:none;inset:auto!important;pointer-events:auto!important}
[data-dk-framework="reveal"] aside.notes{display:none!important}
[data-dk-framework="reveal"] .fragment{visibility:visible!important;opacity:1}
[data-page] [data-dk-step="dim"]{opacity:.45!important}
[data-page] [data-dk-step="grow"]{scale:1.25}
[data-page] [data-dk-step="shrink"]{scale:.75}
[data-page] [data-dk-step="strike"]{text-decoration:line-through}
[data-page] [data-dk-step="red"]{color:#f04444!important}
[data-page] [data-dk-step="blue"]{color:#2584ef!important}
[data-page] [data-dk-step="green"]{color:#16a34a!important}
[data-dk-framework="slidev"] [data-dk-wait]{visibility:hidden!important}
[data-dk-framework="reveal"] .fragment[data-dk-wait]{visibility:hidden!important;opacity:0!important}
[data-dk-track][data-stack]{display:block!important;visibility:visible!important;opacity:1!important}
[data-dk-track][data-stack]:not(:has([data-page]:not([data-off]))){display:none!important}
[data-page]{position:relative!important;width:1280px!important;height:720px!important;overflow:hidden!important;margin:0!important}`
const policy="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:"
let pos=0, scale=1, selected, editing, showing=false, drag, historyIndex=-1
const historyList=[]
const slides=()=>Array.from(model.children).filter(e=>e.hasAttribute('data-page'))
const styles=(includeCode=true)=>Array.from(model.children).filter(e=>e.localName==='style'&&(includeCode||!e.matches('[data-dk-scripts],[data-dk-bundle]'))).map(e=>e.outerHTML).join('')
const current=()=>slides()[pos]
const root=()=>frame.contentDocument.body.querySelector('[data-page]')
const source=()=>styles()+'\n'+slides().map(e=>e.outerHTML).join('\n')
// Adapt rendered slides rather than booting a second navigation engine.
function frameworkPages(f){
  if(f.querySelector('[data-page]'))return []
  const reveal=f.querySelector('.reveal .slides')
  if(reveal){
    const result=[]
    for(const slide of reveal.querySelectorAll(':scope > section')){
      const vertical=[...slide.querySelectorAll(':scope > section')]
      if(vertical.length){
        slide.setAttribute('data-stack','')
        result.push(...vertical)
      }else result.push(slide)
    }
    if(result.length){
      for(const page of result){
        page.dataset.dkFramework='reveal'
        page.classList.remove('future','past')
        page.classList.add('present')
        const color=page.dataset.backgroundColor||page.dataset.background
        if(color&&CSS.supports('color',color))page.style.backgroundColor=color
      }
      return result
    }
  }
  for(const [kind,selector] of [
    ['swiper','.swiper-wrapper > .swiper-slide:not(.swiper-slide-duplicate):not(.swiper-slide-blank)'],
    ['impress','#impress .step'],
    ['slidev','.slidev-page'],
    ['remark','.remark-slide-container'],
    ['bespoke','.bespoke-parent > .bespoke-slide']
  ]){
    const pages=[...f.querySelectorAll(selector)].filter(el=>!el.parentElement?.closest(selector))
    if(!pages.length)continue
    for(const el of pages){
      el.dataset.dkFramework=kind
      el.classList.remove('past','future','bespoke-inactive')
      if(kind==='remark')el.classList.add('remark-visible')
      if(kind==='bespoke')el.classList.add('bespoke-active')
    }
    return pages
  }
  return []
}
// Shared by editor presentation mode and the self-contained player.
function fragmentSteps(page,step,motion){
  const kind=page?.dataset.dkFramework
  if(!page)return 0
  const groups=new Map(),loose=[]
  if(kind==='reveal'||kind==='slidev')for(const el of page.querySelectorAll(kind==='slidev'?'.slidev-vclick-target,[data-click]':'.fragment')){
    if(el.closest('aside.notes'))continue
    if(kind==='slidev'){
      el.classList.remove('slidev-vclick-hidden')
      el.classList.add('slidev-vclick-visible')
    }
    const n=Number(kind==='slidev'?el.dataset.click:el.dataset.fragmentIndex)
    if(!Number.isInteger(n)||n<0)loose.push([el])
    else{
      if(!groups.has(n))groups.set(n,[])
      groups.get(n).push(el)
    }
  }
  const steps=[...Array.from(groups.keys()).sort((a,b)=>a-b).map(n=>groups.get(n)),...loose]
  steps.forEach((els,i)=>els.forEach(el=>{
    const has=cls=>el.classList.contains(cls)
    const active=i<step,editing=step===Infinity
    const effect=['grow','shrink','strike','highlight-red','highlight-blue','highlight-green'].find(has)
    const hidden=!editing&&(has('fade-out')?active:has('fade-in-then-out')||has('current-visible')?i!==step-1:!effect&&!has('semi-fade-out')&&!active)
    const wasHidden=el.hasAttribute('data-dk-wait')
    el.toggleAttribute('data-dk-wait',hidden)
    if(editing||!active)delete el.dataset.dkStep
    else if(effect)el.dataset.dkStep=effect.replace('highlight-','')
    else if(has('semi-fade-out')||has('fade-in-then-semi-out')&&i<step-1)el.dataset.dkStep='dim'
    else delete el.dataset.dkStep
    if(wasHidden&&!hidden&&motion&&!editing){
      const from={opacity:0}
      if(has('fade-up'))from.translate='0 42px'
      if(has('fade-down'))from.translate='0 -42px'
      if(has('fade-left'))from.translate='42px 0'
      if(has('fade-right'))from.translate='-42px 0'
      if(has('zoom-in'))from.scale='.6'
      motion.play(el,from,{opacity:1,translate:'0px',scale:'1'},340)
    }
  }))
  const clicks=Array.from(page.querySelectorAll('[data-dk-fx]')).filter(el=>el.dataset.dkStart!=='auto')
    .sort((a,b)=>Number(a.dataset.dkOrder)-Number(b.dataset.dkOrder))
  clicks.forEach((el,index)=>{
    const i=steps.length+index
    const active=step>i,editing=step===Infinity
    const fx=el.dataset.dkFx
    const wasActive=el.hasAttribute('data-dk-active')
    el.toggleAttribute('data-dk-pending',!editing&&!active&&!['pulse','spin','out'].includes(fx))
    el.toggleAttribute('data-dk-out',!editing&&active&&fx==='out')
    el.toggleAttribute('data-dk-active',!editing&&active)
    if(!editing&&active&&!wasActive&&motion)motion.object(el)
    if(!active&&wasActive)for(const a of el.getAnimations())if(a.id==='deckly')a.cancel()
  })
  return steps.length+clicks.length
}
const localMotion=createMotion()
let localStep=0,localDirection=0
function advance(direction){
  const total=fragmentSteps(root(),localStep)
  if(direction>0&&localStep<total||direction<0&&localStep>0){
    localStep+=direction
    fragmentSteps(root(),localStep,localMotion)
  }else if(slides()[pos+direction]){
    localMotion.capture(root())
    localDirection=direction
    localStep=direction<0?fragmentSteps(slides()[pos-1],Infinity):0
    go(pos+direction)
  }
}
function parse(html,assets=new Map()){
  const t=document.createElement('template')
  t.innerHTML=html
  preserve(t.content,assets)
  t.content.querySelectorAll('style[data-player],script,iframe,frame,object,embed,link,base,meta,noscript,template,foreignObject,animate,animateTransform,set,form,input,textarea,title').forEach(e=>e.remove())
  for(const e of t.content.querySelectorAll('*')){
    for(const a of [...e.attributes]){
      if(/^on|^(srcdoc|href|xlink:href|action|autofocus|contenteditable|srcset|is)$/i.test(a.name) || (a.name==='src'&&!a.value.startsWith('data:'))) e.removeAttribute(a.name)
    }
  }
  const f=t.content, css=[...f.querySelectorAll('style')]
  css.forEach(e=>e.remove())
  let items=frameworkPages(f)
  for(const sel of ['[data-page]','.slide,[data-slide],.ppt-slide,.slide-page','.slides > section,main > section','section']){
    if(items.length)break
    items=[...f.querySelectorAll(sel)].filter(e=>!e.parentElement?.closest(sel))
    if(items.length) break
  }
  if(!items.length) items=[f]
  // Static decks often rely on their player to reveal the active slide.
  const active=items.some(e=>e.classList?.contains('active'))
  const tracks=new Map()
  const result=items.map(e=>{
    const page=document.createElement(['div','article','main','li','aside'].includes(e.localName)?e.localName:'section')
    for(const a of e.attributes||[]) page.setAttribute(a.name,a.value)
    page.setAttribute('data-page','')
    // Preserve ancestor selectors and inherited CSS variables without slide-track transforms.
    const parents=[]
    for(let parent=e.parentElement;parent;parent=parent.parentElement){
      if(!tracks.has(parent))tracks.set(parent,tracks.size)
      const attrs=Array.from(parent.attributes)
        .filter(a=>/^(data-(?!dk-|page$)|lang$|dir$|role$|aria-label$)/.test(a.name))
        .map(a=>[a.name,a.value])
      parents.push([parent.localName,parent.id,parent.className,parent.getAttribute('style'),attrs,tracks.get(parent)])
    }
    if(parents.length)page.dataset.dkParents=JSON.stringify(parents)
    for(const attr of ['hidden','data-off','inert','aria-hidden'])page.removeAttribute(attr)
    if(active)page.classList.add('active')
    const style=page.style
    if(style.display==='none')style.removeProperty('display')
    if(style.visibility==='hidden')style.removeProperty('visibility')
    if(style.opacity==='0')style.removeProperty('opacity')
    page.append(...e.childNodes)
    return page
  })
  model.replaceChildren(...css,...result)
  pos=0
}
function reveal(page){
  const css=getComputedStyle(page)
  for(const [key,hidden,value] of [['display','none','block'],['visibility','hidden','visible'],['opacity','0','1']]){
    if(css[key]===hidden)page.style.setProperty(key,value,'important')
  }
}
function parentPath(page){
  const path=decode(page,'data-dk-parents')
  return Array.isArray(path)?path.filter(Array.isArray).slice(0,32).reverse():[]
}
function makeContainer([tag,id,cls,style,attrs]){
  const allowed=['main','article','section','div','aside','ul','ol','header','footer','nav','figure']
  const container=document.createElement(allowed.includes(tag)?tag:'div')
  if(id)container.id=id
  if(cls)container.className=cls
  if(style)container.style.cssText=style
  if(Array.isArray(attrs))for(const pair of attrs){
    if(Array.isArray(pair)&&/^(data-(?!dk-|page$)[a-z0-9_-]+|lang|dir|role|aria-label)$/.test(pair[0]))container.setAttribute(pair[0],pair[1])
  }
  container.setAttribute('data-dk-track','')
  return container
}
// Share consecutive ancestor paths on export. Use empty siblings for positional
// selectors in the editor without loading every other slide into every thumbnail.
function layout(pages,focus){
  const holder=document.createElement('template').content
  let chain=[]
  for(const page of pages){
    let parent=holder
    chain=parentPath(page).map((info,i)=>{
      const key=JSON.stringify(info)
      let node=chain[i]?.node
      if(chain[i]?.key!==key||node.parentNode!==parent){
        node=makeContainer(info)
        parent.append(node)
      }
      parent=node
      return {key,node}
    })
    const placeholder=focus&&focus!==page
    const item=page.cloneNode(!placeholder)
    if(placeholder){
      item.removeAttribute('data-page')
      item.removeAttribute('id')
      item.style.setProperty('display','none','important')
    }
    parent.append(item)
  }
  return Array.from(holder.children,n=>n.outerHTML).join('')
}
function presentation(){
  return styles()+layout(slides())
}
function wrapped(page){
  const path=page.dataset.dkParents
  if(!path)return page.outerHTML
  return layout(slides().filter(p=>p.dataset.dkParents===path),page)
}
function doc(page){
  return '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'">'+styles(false)+'<style>'+base+'html:not([data-playing]) *{animation:none!important;transition:none!important}body{user-select:none} [contenteditable]{user-select:text;outline:2px solid #6448ea}</style><body>'+wrapped(page)
}
function snapshot(persist=true){
  const html=source()
  const name=title.value,prev=historyList[historyIndex]
  if(prev?.html===html&&prev.name===name)return
  historyList.splice(++historyIndex)
  historyList.push({html,pos,name})
  if(historyList.length>40){historyList.shift();historyIndex--}
  if(persist)schedule()
  buttons()
}
function buttons(){
  $('undo').disabled=historyIndex<=0
  $('redo').disabled=historyIndex===historyList.length-1
  $('del').title=slides().length===1?'删除后保留一张空白页':'删除当前页 · Delete'
}
function restore(step){
  finish()
  const saved=historyList[historyIndex+step]
  if(!saved)return
  historyIndex+=step
  parse(saved.html);pos=saved.pos
  title.value=saved.name;schedule()
  render()
}
function fit(){
  const pad=showing?0:68
  scale=Math.max(.05,(showing?1:zoom)*Math.min((desk.clientWidth-pad)/1280,(desk.clientHeight-pad)/720))
  Object.assign($('paper').style,{width:1280*scale+'px',height:720*scale+'px'})
  frame.style.transform='scale('+scale+')'
  $('zoom').textContent=Math.round(scale*100)+'%'
  for(const el of $('list').querySelectorAll('iframe'))el.style.transform='scale('+el.parentElement.clientWidth/1280+')'
  outline()
}
new ResizeObserver(fit).observe(desk)
function focusSlide(){
  const item=$('list').children[pos]
  item.focus({preventScroll:true})
  $('hint').textContent='Delete 删除当前页 · Ctrl+D 复制页 · ↑ ↓ 切页'
}
function render(rebuild=true){
  const keepFocus=$('list').contains(document.activeElement)
  closeMenu()
  select(null)
  const all=slides()
  if(rebuild)$('list').replaceChildren()
  all.forEach((page,i)=>{
    if(!rebuild){
      $('list').children[i].classList.toggle('active',pos===i)
      return
    }
    const item=document.createElement('div')
    item.className='thumb'+(i===pos?' active':'')
    item.innerHTML='<span>'+(i+1)+'</span><div><iframe sandbox="allow-same-origin" tabindex="-1"></iframe></div>'
    const thumb=item.querySelector('iframe')
    thumb.onload=()=>{
      const page=thumb.contentDocument?.querySelector('[data-page]')
      if(page)reveal(page)
    }
    thumb.srcdoc=doc(page)
    sortable(item,i)
    item.oncontextmenu=e=>{
      e.preventDefault()
      go(i)
      menuAt(e.clientX,e.clientY,false,true)
    }
    item.tabIndex=0
    item.setAttribute('role','button')
    item.setAttribute('aria-label','第 '+(i+1)+' 页')
    item.onclick=()=>{go(i);focusSlide()}
    $('list').append(item)
  })
  $('count').textContent=all.length
  updateIndicators()
  $('index').textContent='第 '+(pos+1)+' / '+all.length+' 页'
  frame.onload=()=>{
    const d=frame.contentDocument
    if(!root())return
    reveal(root())
    if(showing){
      d.documentElement.setAttribute('data-playing','')
      fragmentSteps(root(),localStep)
      localMotion.enter(root(),localDirection||1)
      localMotion.automatic(root())
    }
    layers()
    syncEffects()
    d.oncontextmenu=contextMenu
    d.onpaste=externalPaste
    d.onpointerdown=start
    d.onpointermove=e=>move(e.clientX,e.clientY,e.altKey,e.shiftKey)
    d.onpointerup=d.onpointercancel=end
    d.ondblclick=edit
    d.onkeydown=keys
    d.onclick=e=>{if(showing)advance(1);else e.preventDefault()}
    $('bg').value=hex(getComputedStyle(root()).backgroundColor)
    fit()
  }
  frame.srcdoc=doc(current())
  buttons();fit()
  $('list').children[pos].scrollIntoView({block:'nearest'})
  if(keepFocus&&!showing)focusSlide()
}
function go(i){
  if(!slides()[i])return
  end()
  finish();pos=i
  historyList[historyIndex].pos=i
  render(false)
}
function commit(){
  if(editing)return
  layers()
  current().replaceWith(document.importNode(root(),true))
  snapshot()
  $('list').children[pos].querySelector('iframe').srcdoc=doc(current())
  setSelection(selection)
  updateIndicators()
}
function hex(color){
  return '#'+color.match(/\d+/g).slice(0,3).map(n=>Number(n).toString(16).padStart(2,'0')).join('')
}
function outline(){
  $('box').hidden=!selected||!!editing||showing
  $('marks').replaceChildren()
  if(!selected)return
  const r=bounds(selection)
  drawMarks()
  Object.assign($('box').style,{left:r.x*scale+'px',top:r.y*scale+'px',width:r.width*scale+'px',height:r.height*scale+'px'})
  for(const [key,n] of Object.entries({X:r.x,Y:r.y,W:r.width,H:r.height}))$(key).value=Math.round(n)
}
function properties(el){
  $('props').hidden=!el
  $('empty').hidden=!!el
  $('tag').textContent=selection.length>1?selection.length+' 项':el?el.localName.toUpperCase():''
  $('pagePanel').hidden=!!el
  $('layerPanel').hidden=!!el&&!paneOpen
  outline()
  $('hint').textContent=el?'方向键微调 · Ctrl+D 复制 · Esc 取消选择':'单击选择元素 · 双击编辑文字'
  if(!el)return
  const s=getComputedStyle(el)
  $('spacing').value=parseFloat(s.letterSpacing)||0
  $('indent').value=parseFloat(s.textIndent)||0
  $('after').value=parseFloat(s.marginBottom)||0
  $('line').value=el.style.lineHeight||'normal'
  $('underline').classList.toggle('on',s.textDecorationLine.includes('underline'))
  for(const k of ['left','right','center','justify'])$(k).classList.toggle('on',s.textAlign===k)
  $('size').value=Math.round(parseFloat(s.fontSize))
  $('color').value=hex(s.color);$('fill').value=hex(s.backgroundColor)
  $('font').value=el.style.fontFamily.replace(/"/g,'')
  $('bold').classList.toggle('on',+s.fontWeight>=600)
  $('italic').classList.toggle('on',s.fontStyle==='italic')
}
function edit(){
  if(selection.length!==1||!selected||showing||selected.matches('img,svg,video')||editing)return
  editing=selected
  editing.contentEditable='plaintext-only'
  editing.focus()
  editing.oninput=()=>{
    dirty=true
    clearTimeout(timer)
    $('state').textContent='编辑中…'
    timer=setTimeout(()=>{
      if(!editing)return
      const copy=root().cloneNode(true)
      copy.querySelector('[contenteditable]')?.removeAttribute('contenteditable')
      const html=styles()+'\n'+slides().map((e,i)=>(i===pos?copy:e).outerHTML).join('\n')
      saveDraft(html)
    },500)
  }
  editing.onblur=finish
  $('hint').textContent='正在编辑文字 · Esc 完成'
  outline()
}
function finish(){
  if(!editing)return
  const el=editing
  editing=null;el.oninput=el.onblur=null;el.removeAttribute('contenteditable')
  commit()
}
function style(k,v){
  if(!selected)return
  if(k==='width'||k==='height'){
    const r=bounds(selection)
    resizeObjects(geometry(selection),r,k==='width'?parseFloat(v):r.width,k==='height'?parseFloat(v):r.height)
  }else for(const el of selection)el.style[k]=v
  commit()
}
for(const [id,key] of Object.entries({color:'color',fill:'backgroundColor',font:'fontFamily',size:'fontSize',W:'width',H:'height'})){
  $(id).onchange=e=>style(key,e.target.type==='number'?Math.max(1,+e.target.value)+'px':e.target.value)
}
for(const k of ['X','Y'])$(k).onchange=()=>{
  const r=bounds(selection)
  shift(selection,k==='X'?+$('X').value-r.x:0,k==='Y'?+$('Y').value-r.y:0)
  commit()
}
$('bg').onchange=e=>{root().style.background=e.target.value;commit()}
$('bold').onclick=()=>style('fontWeight',+getComputedStyle(selected).fontWeight>=600?'400':'700')
$('italic').onclick=()=>style('fontStyle',getComputedStyle(selected).fontStyle==='italic'?'normal':'italic')
for(const k of ['left','center','right','justify'])$(k).onclick=()=>style('textAlign',k)

function insert(type,url,content){
  const el=document.createElement(url?'img':'div')
  const level=Math.max(10,...nodes().map(n=>(parseInt(getComputedStyle(n).zIndex)||0)+1))
  let offset=0
  const occupied=nodes().map(rect)
  while(offset<200&&occupied.some(r=>Math.abs(r.x-440-offset)<5&&Math.abs(r.y-290-offset)<5))offset+=24
  el.style.cssText='position:absolute;left:'+(440+offset)+'px;top:'+(290+offset)+'px;width:400px;z-index:'+level+';'
  if(url){el.onload=()=>{if(el===selected)outline()};el.src=url;el.style.maxHeight='400px';el.style.objectFit='contain'}
  else if(type==='text'){el.textContent=content||'双击编辑文字';el.style.whiteSpace='pre-wrap';el.style.fontSize='42px'}
  else el.style.cssText+='height:140px;background:#8974ff;border-radius:10px'
  root().append(el);select(el);commit()
  if(type==='text'&&!content){
    edit()
    frame.contentWindow.getSelection().selectAllChildren(el)
  }
}
$('text').onclick=()=>insert('text')
$('shape').onclick=()=>insert('shape')
$('pic').onclick=()=>$('upload').click()
$('upload').onchange=e=>{
  const file=e.target.files[0]
  if(!file||!/^image\/(png|jpeg|webp|gif)$/.test(file.type))return
  const reader=new FileReader(),page=current()
  reader.onload=()=>{if(current()===page)insert('image',reader.result)}
  reader.readAsDataURL(file);e.target.value=''
}
$('remove').onclick=()=>removeObjects()
$('clone').onclick=()=>duplicate()
$('undo').onclick=()=>restore(-1)
$('redo').onclick=()=>restore(1)
$('add').onclick=$('copy').onclick=e=>{
  const page=current().cloneNode(e.currentTarget.id==='copy')
  if(e.currentTarget.id==='add')page.removeAttribute('id')
  current().after(page);pos++;snapshot();render()
}
$('del').onclick=()=>{
  finish()
  if(slides().length===1){
    // Drop document-level assets too. Undo restores the complete previous snapshot.
    parse('<section data-page></section>')
  }else current().remove()
  pos=Math.min(pos,slides().length-1)
  snapshot();render();focusSlide()
}
const dialog=$('source'), area=$('source').querySelector('textarea')
$('code').onclick=()=>{area.value=source();dialog.showModal()}
$('cancel').onclick=()=>dialog.close()
$('apply').onclick=()=>{const old=pos;parse(area.value);pos=Math.min(old,slides().length-1);snapshot();render();dialog.close()}
$('open').onclick=()=>$('file').click()
$('file').onchange=async e=>{
  const files=Array.from(e.target.files)
  e.target.value=''
  if(!files.length)return
  const docs=files.filter(f=>/\.html?$/i.test(f.name))
  if(docs.length!==1)return alert('请选择一份 HTML，可同时选择配套的 JS、CSS 文件。')
  const file=docs[0]
  if(!confirm('将替换当前文稿，可撤销。请保留原件。仅导入可信文件，依赖按文件名匹配。选中的数据文件会完整写入文稿。使用动态导入时，所有选中的 JS 模块也会打包。脚本仅在交互预览和交互版中运行。'))return
  try{
    const assets=await readAssets(files)
    parse(await file.text(),assets)
    title.value=file.name.replace(/\.html?$/i,'')
    snapshot();render()
  }catch(err){alert(err.message)}
}
function show(on){
  finish();select(null);showing=on
  localDirection=0
  localMotion.capture(null)
  frame.contentDocument.documentElement.toggleAttribute('data-playing',on)
  localStep=0
  fragmentSteps(root(),on?0:Infinity)
  if(on&&root()){
    localMotion.enter(root(),1)
    localMotion.automatic(root())
  }
  document.body.classList.toggle('show',on)
  fit()
  if(on)document.documentElement.requestFullscreen?.().catch(()=>{})
  else if(document.fullscreenElement)document.exitFullscreen()
}
$('play').onclick=()=>show(true)
document.onfullscreenchange=()=>{if(!document.fullscreenElement&&showing)show(false)}
function keys(e){
  if(dialog.open||$('preview').open||$('finder').open||e.isComposing)return
  if(!showing&&e.altKey&&e.key.toLowerCase()==='q'){
    e.preventDefault();$('findAction').click();return
  }
  closeMenu()
  const mod=e.ctrlKey||e.metaKey
  if(mod&&e.key.toLowerCase()==='s'){
    e.preventDefault();finish();$('save').click();return
  }
  if(!showing&&e.target.matches('input,select,textarea')){
    if(e.key==='Enter'&&e.target.matches('input'))e.target.blur()
    return
  }
  const k=e.key.length===1?e.key.toLowerCase():e.key
  if(editing){if(k==='Escape')editing.blur();return}
  if(showing){
    if(k==='Escape')show(false)
    if(['ArrowRight','ArrowDown',' '].includes(k))advance(1)
    if(['ArrowLeft','ArrowUp'].includes(k))advance(-1)
    e.preventDefault();return
  }
  const thumb=e.target.closest('.thumb')
  if(thumb&&!mod){
    const i=Array.from($('list').children).indexOf(thumb)
    if(k==='Delete'||k==='Backspace'){
      e.preventDefault()
      if(!e.repeat){
        if(i!==pos)go(i)
        $('del').click()
      }
      return
    }
    if(k==='Enter'||k===' '){
      e.preventDefault();go(i);focusSlide();return
    }
  }
  if(shortcut(e,k,mod))return
  if(mod){
    if(k==='d'){e.preventDefault();$(selected?'clone':'copy').click();return}
    if(k==='m'){e.preventDefault();$('add').click();return}
    if(['z','y'].includes(k.toLowerCase())){
      e.preventDefault()
      restore(k.toLowerCase()==='y'||e.shiftKey?1:-1)
    }
  }else if(k==='Escape')select(null)
  else if(k==='Delete'&&selected)$('remove').click()
  else if(k.startsWith('Arrow')){
    e.preventDefault()
    const dx=(k==='ArrowRight')-(k==='ArrowLeft'),dy=(k==='ArrowDown')-(k==='ArrowUp')
    if(!selected)return go(pos+dx+dy)
    const step=e.shiftKey?10:1
    shift(selection,step*dx,step*dy);commit()
  }
}
document.onkeydown=keys
// Runs independently inside the exported document.
function player(reveal,fragmentSteps,createMotion,interactive=false){
  const motion=createMotion()
  const pages=Array.from(document.querySelectorAll('[data-page]')).filter(e=>!e.parentElement.closest('[data-page]'))
  let i=0,step=0
  const displays=pages.map(p=>[p.style.display,p.style.getPropertyPriority('display')])
  function draw(n){
    const old=i
    if(n!==old)motion.capture(pages[old])
    i=Math.min(Math.max(0,n),pages.length-1)
    pages.forEach((p,j)=>{
      p.toggleAttribute('data-off',j!==i)
      if(j!==i)p.style.setProperty('display','none','important')
      else p.style.setProperty('display',...displays[j])
    })
    reveal(pages[i])
    fragmentSteps(pages[i],step)
    if(i!==old){
      motion.enter(pages[i],Math.sign(i-old))
      motion.automatic(pages[i])
    }
    const s=Math.min(innerWidth/1280,innerHeight/720)||1
    document.body.style.transform='translate(-50%,-50%) scale('+s+')'
  }
  function next(direction){
    const total=fragmentSteps(pages[i],step)
    if(direction>0&&step<total||direction<0&&step>0){
      step+=direction
      fragmentSteps(pages[i],step,motion)
    }else if(pages[i+direction]){
      step=direction<0?fragmentSteps(pages[i-1],Infinity):0
      draw(i+direction)
    }
  }
  window.onresize=()=>draw(i)
  window.onclick=e=>{
    if(!interactive||e.target.matches('[data-page],body,html'))next(1)
  }
  window.onkeydown=e=>{
    if(interactive&&e.target.closest('button,input,select,textarea,[contenteditable]'))return
    if(['ArrowRight','ArrowDown',' '].includes(e.key))next(1)
    if(['ArrowLeft','ArrowUp'].includes(e.key))next(-1)
    if(e.key==='Home'){step=0;draw(0)}
    if(e.key==='End'){step=fragmentSteps(pages.at(-1),Infinity);draw(pages.length-1)}
  }
  draw(0)
  motion.enter(pages[0],1)
  motion.automatic(pages[0])
}
$('save').onclick=()=>{
  finish()
  const name=title.value.trim()||'Deckly'
  const nonce=crypto.randomUUID().replaceAll("-","")
  const html=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${policy}; script-src 'nonce-${nonce}'">
<title>${name.replaceAll('&','&amp;').replaceAll('<','&lt;')}</title>
<style data-player>${base}html{background:black}body{width:1280px;height:720px;position:absolute;left:50%;top:50%}[data-page][data-off]{display:none!important}</style></head>
${styles()}<body>${layout(slides())}<script data-player nonce="${nonce}">(${player.toString()})(${reveal.toString()},${fragmentSteps.toString()},${createMotion.toString()})</script></body></html>`
  downloadHtml(html,name)
}
function downloadHtml(html,name){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([html],{type:'text/html'}))
  a.download=name+'.html';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  if(!$('state').classList.contains('warn'))$('state').textContent='已请求导出'
}



const draftKey='deckly.draft.v1'
let timer,zoom=1,movingPage,dirty=false
function saveDraft(html=source()){
  clearTimeout(timer)
  try{
    localStorage.setItem(draftKey,JSON.stringify({html,pos,name:title.value}))
    dirty=false
    $('state').className=''
    $('state').textContent='已存本机草稿'
  }catch{
    $('state').className='warn'
    $('state').textContent='草稿未保存，请导出'
  }
}
function schedule(){
  dirty=true
  clearTimeout(timer)
  $('state').textContent='保存中…'
  timer=setTimeout(saveDraft,300)
}
title.oninput=schedule
title.onchange=()=>snapshot()
window.addEventListener('pagehide',()=>{
  finish()
  if(dirty)saveDraft()
})
function zoomBy(f){
  zoom=f?Math.min(3,Math.max(.5,zoom*f)):1
  fit()
  desk.scrollLeft=(desk.scrollWidth-desk.clientWidth)/2
  desk.scrollTop=(desk.scrollHeight-desk.clientHeight)/2
}
$('minus').onclick=()=>zoomBy(1/1.2)
$('plus').onclick=()=>zoomBy(1.2)
$('zoom').onclick=()=>zoomBy(0)
desk.onpointerdown=e=>{if(e.target===desk){finish();select(null)}}
$('fresh').onclick=()=>{
  if(!confirm('新建文稿将替换当前草稿，可撤销。重要内容请先导出。'))return
  parse('<section data-page></section>')
  title.value='未命名演示'
  zoom=1;snapshot();render()
}
function sortable(item,i){
  item.draggable=true
  item.ondragstart=e=>{
    movingPage=i
    e.dataTransfer.setData('text/plain',String(i))
    e.dataTransfer.effectAllowed='move'
  }
  item.ondragover=e=>{
    if(movingPage==null||movingPage===i)return
    e.preventDefault()
    item.classList.add(movingPage<i?'after':'before')
  }
  item.ondragleave=()=>item.classList.remove('before','after')
  item.ondragend=()=>{movingPage=null}
  item.ondrop=e=>{
    e.preventDefault()
    if(movingPage==null||movingPage===i)return
    finish()
    const pages=slides()
    if(movingPage<i)pages[i].after(pages[movingPage])
    else pages[i].before(pages[movingPage])
    movingPage=null;pos=i;snapshot();render()
  }
}
function boot(){
  let draft
  try{draft=JSON.parse(localStorage.getItem(draftKey))}catch{}
  if(typeof draft?.html==='string'){
    try{
      parse(draft.html)
      title.value=typeof draft.name==='string'?draft.name:'未命名演示'
      pos=Number.isInteger(draft.pos)&&slides()[draft.pos]?draft.pos:0
      $('state').textContent='已恢复本机草稿'
    }catch{
      parse(sample)
      $('state').className='warn'
      $('state').textContent='草稿读取失败，已打开示例'
    }
  }else parse(sample)
  snapshot(false);render()
}
