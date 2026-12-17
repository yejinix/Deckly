// Selection lives outside the imported document. Only groups and locks persist.
let selection=[], paneOpen=false, clipboard=null
const nodes=()=>Array.from(root().children)
const locked=el=>!!el.closest('[data-dk-lock]')
const rect=el=>el.getBoundingClientRect()
// IDs run from the innermost group to the outermost. A legacy single ID is a valid path.
function groupPath(el){return (el.dataset.dkGroup||'').split(' ').filter(Boolean)}
function outerGroup(el){return groupPath(el).at(-1)}
function members(el){
  const id=outerGroup(el)
  return id?Array.from(root().querySelectorAll('[data-dk-group]')).filter(n=>outerGroup(n)===id):[el]
}
function units(items){
  const map=new Map()
  for(const el of items){
    const key=outerGroup(el)||el
    if(!map.has(key))map.set(key,[])
    map.get(key).push(el)
  }
  return [...map.values()]
}
function bounds(items){
  const rs=items.map(rect)
  const x=Math.min(...rs.map(r=>r.x)),y=Math.min(...rs.map(r=>r.y))
  return new DOMRect(x,y,Math.max(...rs.map(r=>r.right))-x,Math.max(...rs.map(r=>r.bottom))-y)
}
function place(el,r){
  Object.assign(el.style,{left:r.x*scale+'px',top:r.y*scale+'px',width:r.width*scale+'px',height:r.height*scale+'px'})
}
function drawMarks(){
  $('marks').classList.toggle('cells',!!selected?.matches('td,th'))
  if(selection.length<2||editing||showing)return
  for(const el of selection){
    const mark=document.createElement('i')
    place(mark,rect(el))
    $('marks').append(mark)
  }
}
function setSelection(items){
  const unique=[...new Set(items.flatMap(members))].filter(n=>!locked(n))
  selection=unique.filter(n=>!unique.some(p=>p!==n&&p.contains(n)))
  selected=selection.at(-1)
  if(selection.length<2)cellAnchor=selected?.matches('td,th')?selected:null
  properties(selected)
  syncRibbon(selected)
  syncEffects()
  for(const b of $('layers').querySelectorAll('button'))b.classList.toggle('on',selection.includes(b.obj))
}
function select(el){setSelection(el?[el]:[])}
function toggle(el){
  const group=members(el)
  setSelection(selection.includes(el)?selection.filter(n=>!group.includes(n)):[...selection,...group])
}
// Map screen-space displacement into the coordinate system of nested containers.
function ancestorMatrix(el){
  const matrix=new DOMMatrix()
  for(let n=el.parentElement;n&&n!==root();n=n.parentElement){
    const css=getComputedStyle(n)
    const m=new DOMMatrix()
    if(css.rotate.endsWith('deg'))m.rotateSelf(parseFloat(css.rotate)||0)
    if(css.scale!=='none'){
      const [x,y=x]=css.scale.split(' ').map(Number)
      m.scaleSelf(x,y)
    }
    if(css.transform!=='none')m.multiplySelf(new DOMMatrix(css.transform))
    matrix.preMultiplySelf(m)
  }
  return matrix.is2D&&Math.abs(matrix.a*matrix.d-matrix.b*matrix.c)>1e-6?matrix:new DOMMatrix()
}
function geometry(items){
  return items.map(el=>{
    const r=rect(el)
    const [x,y]=getComputedStyle(el).translate.split(' ').map((v,i)=>(parseFloat(v)||0)*(v.endsWith('%')?(i?r.height:r.width)/100:1))
    return {el,r,x,y:y||0,inverse:ancestorMatrix(el).inverse(),w:el.offsetWidth||r.width,h:el.offsetHeight||r.height}
  })
}
function translate(g,dx,dy){
  if(getComputedStyle(g.el).display==='inline')g.el.style.display='inline-block'
  const m=g.inverse
  g.el.style.translate=(g.x+m.a*dx+m.c*dy)+'px '+(g.y+m.b*dx+m.d*dy)+'px'
}
function shift(items,dx,dy){for(const g of geometry(items))translate(g,dx,dy)}
function resizeObjects(data,box,w,h){
  const sx=w/Math.max(1,box.width),sy=h/Math.max(1,box.height)
  for(const g of data){
    g.el.style.width=Math.max(1,g.w*sx)+'px'
    g.el.style.height=Math.max(1,g.h*sy)+'px'
    translate(g,(g.r.x-box.x)*(sx-1),(g.r.y-box.y)*(sy-1))
  }
}
function targetOf(e){
  const el=e.target.closest('[data-dk-group]')||e.target.closest('[data-dk-crop]')||(e.altKey&&e.target.closest('table'))||e.target.closest('img,svg,td,th')||e.target
  return el!==root()&&root().contains(el)&&!locked(el)?el:null
}
function start(e){
  closeMenu()
  if(showing||e.button!==0||editing?.contains(e.target))return
  finish()
  const el=targetOf(e),add=e.ctrlKey||e.shiftKey||e.metaKey
  e.preventDefault()
  frame.contentWindow.focus()
  const point={sx:e.clientX,sy:e.clientY}
  if(!el){
    if(!add)select(null)
    root().setPointerCapture(e.pointerId)
    drag={...point,marquee:true,prior:selection}
    return
  }
  if(el.matches('td,th')){beginCellSelection(e,el);return}
  if(selected?.matches('td,th'))select(null)
  if(add)toggle(el)
  else if(!selection.includes(el))select(el)
  if(!selection.includes(el))return
  el.setPointerCapture(e.pointerId)
  const others=nodes().filter(n=>!selection.some(s=>n.contains(s)||s.contains(n)))
  drag={...point,data:geometry(selection),box:bounds(selection),others:units(others).map(bounds)}
}
// Compare the moving bounds to slide edges, object edges and equal gaps.
function snap(axis,delta,off){
  const horizontal=axis==='x',size=horizontal?'width':'height',total=horizontal?1280:720
  const start=drag.box[axis]+delta,len=drag.box[size]
  const guide=$(horizontal?'guideX':'guideY')
  guide.hidden=true
  if(off)return delta
  let best=5/scale,correction=0
  function tryPoint(d,point,gap){
    if(Math.abs(d)>=best)return
    best=Math.abs(d);correction=d
    guide.hidden=false
    guide.style[horizontal?'left':'top']=point*scale+'px'
    if(gap!=null){
      $('gap').hidden=false
      $('gap').textContent=(horizontal?'水平':'垂直')+'等距 '+Math.round(gap)+' px'
    }
  }
  const anchors=[0,total/2,total]
  for(const r of drag.others)anchors.push(r[axis],r[axis]+r[size]/2,r[axis]+r[size])
  for(const a of anchors)for(const b of [start,start+len/2,start+len])tryPoint(a-b,a)
  const sorted=drag.others.slice().sort((a,b)=>a[axis]-b[axis])
  for(let i=1;i<sorted.length;i++){
    const a=sorted[i-1],b=sorted[i],end=a[axis]+a[size],gap=b[axis]-end
    if(gap<0)continue
    const after=b[axis]+b[size]+gap,before=a[axis]-gap-len
    if(gap>=len)tryPoint(end+(gap-len)/2-start,end+(gap-len)/2,(gap-len)/2)
    tryPoint(after-start,after,gap)
    tryPoint(before-start,before+len,gap)
  }
  return delta+correction
}
function move(x,y,alt=false,shiftKey=false){
  if(!drag)return
  $('guideX').hidden=$('guideY').hidden=true
  if(drag.anchor){
    const cell=frame.contentDocument.elementFromPoint(x,y)?.closest('td,th')
    if(cell&&cell!==drag.focus&&cell.closest('table')===drag.anchor.closest('table')){
      drag.focus=cell
      selectCells(drag.anchor,cell)
    }
    return
  }
  let dx=x-drag.sx,dy=y-drag.sy
  if(!drag.moved&&Math.abs(dx)+Math.abs(dy)<3)return
  drag.moved=true
  if(drag.marquee){
    const r=new DOMRect(Math.min(x,drag.sx),Math.min(y,drag.sy),Math.abs(dx),Math.abs(dy))
    place($('marquee'),r);$('marquee').hidden=false
    const inside=units(nodes()).filter(group=>{
      const a=bounds(group)
      return a.width&&a.height&&a.x>=r.x&&a.y>=r.y&&a.right<=r.right&&a.bottom<=r.bottom
    })
    setSelection([...drag.prior,...inside.flat()])
    return
  }
  if(drag.resize){
    const w=Math.max(10,drag.box.width+dx)
    const h=shiftKey?w*drag.box.height/Math.max(1,drag.box.width):Math.max(10,drag.box.height+dy)
    resizeObjects(drag.data,drag.box,w,h)
  }else{
    $('gap').hidden=true
    const horizontal=Math.abs(dx)>=Math.abs(dy)
    dx=shiftKey&&!horizontal?0:snap('x',Math.round(dx),alt)
    dy=shiftKey&&horizontal?0:snap('y',Math.round(dy),alt)
    for(const g of drag.data)translate(g,dx,dy)
  }
  outline()
}
function end(){
  if(!drag)return
  const changed=drag.moved&&!drag.marquee
  drag=null
  for(const key of ['guideX','guideY','gap','marquee'])$(key).hidden=true
  if(changed)commit()
}
$('resize').onpointerdown=e=>{
  e.target.setPointerCapture(e.pointerId)
  drag={resize:true,sx:e.clientX/scale,sy:e.clientY/scale,data:geometry(selection),box:bounds(selection)}
}
$('resize').onpointermove=e=>move(e.clientX/scale,e.clientY/scale,e.altKey,e.shiftKey)
$('resize').onpointerup=$('resize').onpointercancel=end

function align(axis,amount,distribute=false){
  const groups=units(selection)
  if(!groups.length||distribute&&groups.length<3)return
  const area=groups.length===1?new DOMRect(0,0,1280,720):bounds(selection)
  const size=axis==='x'?'width':'height'
  const entries=groups.map(items=>({items,r:bounds(items)})).sort((a,b)=>a.r[axis]-b.r[axis])
  const gap=(area[size]-entries.reduce((sum,o)=>sum+o.r[size],0))/(groups.length-1)
  let cursor=area[axis]
  for(const {items,r} of entries){
    const d=(distribute?cursor:area[axis]+amount*(area[size]-r[size]))-r[axis]
    shift(items,axis==='x'?d:0,axis==='y'?d:0)
    cursor+=r[size]+gap
  }
  commit()
}
$('midX').onclick=()=>align('x',.5)
$('midY').onclick=()=>align('y',.5)
function groupObjects(split){
  if(!selected||(!split&&units(selection).length<2))return
  const id=crypto.randomUUID()
  for(const el of selection){
    const path=groupPath(el)
    if(split)path.pop()
    else path.push(id)
    if(path.length)el.dataset.dkGroup=path.join(' ')
    else delete el.dataset.dkGroup
  }
  commit()
}
function stack(parent){
  return Array.from(parent.children).sort((a,b)=>(parseInt(getComputedStyle(a).zIndex)||0)-(parseInt(getComputedStyle(b).zIndex)||0))
}
function order(direction,extreme=false){
  for(const parent of new Set(selection.map(el=>el.parentElement))){
    const list=stack(parent)
    if(direction>0)list.reverse()
    for(let i=1;i<list.length;i++){
      if(!selection.includes(list[i]))continue
      let j=i
      while(j>0&&!selection.includes(list[j-1])){
        const tmp=list[j];list[j]=list[j-1];list[j-1]=tmp;j--
        if(!extreme)break
      }
    }
    if(direction>0)list.reverse()
    list.forEach((el,i)=>{
      if(getComputedStyle(el).position==='static')el.style.position='relative'
      el.style.zIndex=String(i+1)
    })
  }
  commit()
}
function lock(items,on){
  // Keep locks reachable in the top-level selection pane.
  items=items.map(el=>{while(el.parentElement&&el.parentElement!==root())el=el.parentElement;return el})
  for(const el of items.flatMap(members))el.toggleAttribute('data-dk-lock',on)
  select(null);commit()
}
const expanded=new WeakSet()
function layers(){
  const list=$('layers')
  list.replaceChildren()
  function add(el,level){
    const nested=paneOpen&&!el.matches('svg,video,[data-dk-crop],table')&&el.children.length>0
    const opened=expanded.has(el)
    const row=document.createElement('div'),b=document.createElement('button'),label=document.createElement('span')
    row.style.paddingLeft=Math.min(50,level*12)+'px'
    if(nested){
      const arrow=document.createElement('button')
      arrow.className='expand'
      arrow.textContent=opened?'▾':'▸'
      arrow.title=opened?'折叠子元素':'展开子元素'
      arrow.onclick=()=>{
        if(opened)expanded.delete(el)
        else expanded.add(el)
        layers()
      }
      row.append(arrow)
    }
    b.className='layerName'
    b.classList.toggle('on',selection.includes(el))
    b.obj=el
    const depth=groupPath(el).length
    label.textContent=depth?depth+' 层组':el.localName.toUpperCase()
    if(depth)b.title='属于 '+depth+' 层组合，Ctrl+Shift+G 逐层取消组合'
    b.append(label,el.matches('svg,img,[data-dk-crop]')?'图片 / 图形':el.matches('table')?'表格':el.textContent.trim().slice(0,60)||'形状')
    b.disabled=locked(el)
    b.onclick=e=>{if(e.shiftKey||e.ctrlKey)toggle(el);else select(el);frame.contentWindow.focus()}
    const key=document.createElement('button')
    key.textContent=locked(el)?'解锁':'锁定'
    key.onclick=()=>lock([el],!locked(el))
    row.append(b)
    if(!level)row.append(key)
    list.append(row)
    if(nested&&opened)for(const child of stack(el).reverse())add(child,level+1)
  }
  for(const el of stack(root()).reverse())add(el,0)
  if(!list.childElementCount)list.textContent='空白页 · 从上方工具栏添加内容'
}
function pane(on){
  closeEffects()
  paneOpen=on
  layers()
  $('pane').classList.toggle('on',on)
  $('design').classList.toggle('on',!on)
  $('designPanel').hidden=on
  $('layerPanel').hidden=!on&&!!selected
}
$('design').onclick=()=>pane(false)
$('pane').onclick=()=>pane(true)

function removeObjects(){
  if(selected?.matches('td,th')){for(const c of selection)c.replaceChildren();commit();return}
  for(const el of selection)el.remove()
  select(null);commit()
}
// Allow system text and image pastes while keeping object data inside this tab.
function externalPaste(e){
  if(pasteCells(e))return
  if(editing||showing||dialog.open||preview.open||e.target.matches('input,textarea,select'))return
  const file=Array.from(e.clipboardData.files).find(f=>/^image\/(png|jpeg|gif|webp)$/.test(f.type))
  const text=e.clipboardData.getData('text/plain')
  if(!file&&!text)return
  e.preventDefault()
  if(file){
    const page=current(),reader=new FileReader()
    reader.onload=()=>{if(page===current())insert('image',reader.result)}
    reader.readAsDataURL(file)
  }else insert('text',null,text)
}
document.onpaste=externalPaste
function copyObjects(){
  return selection.map(el=>(el.matches('td,th')?el.closest('table'):el).cloneNode(true))
}
function pasteObjects(items,delta=20){
  if(!items?.length)return
  const ids=new Map()
  const copies=items.map(original=>{
    const el=original.cloneNode(true)
    for(const node of [el,...el.querySelectorAll('[data-dk-group]')]){
      if(!node.dataset.dkGroup)continue
      node.dataset.dkGroup=groupPath(node).map(id=>{
        if(!ids.has(id))ids.set(id,crypto.randomUUID())
        return ids.get(id)
      }).join(' ')
    }
    root().append(el)
    return el
  })
  setSelection(copies)
  shift(selection,delta,delta)
  commit()
}
function duplicate(){pasteObjects(copyObjects(),25)}
function copySelection(cut=false){
  clipboard=selected?{objects:copyObjects(),step:cut?0:1}:{page:current().cloneNode(true)}
  if(cut){
    if(selected)removeObjects()
    else $('del').click()
  }
}
function paste(){
  if(clipboard?.page){
    current().after(clipboard.page.cloneNode(true))
    pos++;snapshot();render()
  }else if(clipboard)pasteObjects(clipboard.objects,20*clipboard.step++)
}
$('underline').onclick=()=>style('textDecorationLine',$('underline').classList.contains('on')?'none':'underline')
$('line').onchange=e=>style('lineHeight',e.target.value)
for(const [id,k] of Object.entries({spacing:'letterSpacing',indent:'textIndent',after:'marginBottom'})){
  $(id).onchange=e=>style(k,Number(e.target.value)+'px')
}
function movePage(step){
  const next=slides()[pos+step]
  if(!next)return
  if(step<0)next.before(current())
  else next.after(current())
  pos+=step
  snapshot();render()
}
function shortcut(e,k,mod){
  const actions={
    a:()=>setSelection(nodes()),c:copySelection.bind(null,false),x:()=>copySelection(true),
    v:paste,g:()=>groupObjects(e.shiftKey),b:()=>$('bold').click(),i:()=>$('italic').click(),
    u:()=>$('underline').click(),l:()=>$('left').click(),r:()=>$('right').click(),
    e:()=>$('center').click(),j:()=>$('justify').click(),
    ']':()=>order(1,e.shiftKey),'[':()=>order(-1,e.shiftKey),
    '}':()=>order(1,true),'{':()=>order(-1,true)
  }
  let action
  if(mod&&Object.hasOwn(actions,k)&&(selected||['a','c','x','v'].includes(k)))action=actions[k]
  if(mod&&!selected&&['ArrowUp','ArrowDown'].includes(k))action=()=>movePage(k==='ArrowUp'?-1:1)
  if(k==='F5')action=()=>{if(!e.shiftKey)go(0);show(true)}
  if(k==='F2'&&selected)action=edit
  if(k==='Tab'&&frame.contentDocument.hasFocus()){
    action=()=>{
      const items=units(nodes().filter(n=>!locked(n)))
      const i=items.findIndex(g=>g.includes(selected))
      if(items.length)setSelection(items[(i+(e.shiftKey?-1:1)+items.length)%items.length])
    }
  }
  if(k==='v'&&(selected?.matches('td,th')||!clipboard||e.shiftKey))return false
  if(!action)return false
  e.preventDefault();action();return true
}
function closeMenu(){$('menu').hidden=true}
document.addEventListener('pointerdown',e=>{if(!$('menu').contains(e.target))closeMenu()})
window.addEventListener('resize',closeMenu)
function menuAt(x,y,arrange=false,slideMenu=false){
  const menu=$('menu')
  menu.replaceChildren()
  function add(text,run,enabled=true,key=''){
    const b=document.createElement('button'),note=document.createElement('span')
    note.textContent=key;b.append(text,note);b.disabled=!enabled
    b.onclick=()=>{closeMenu();run()}
    menu.append(b)
  }
  const divider=()=>menu.append(document.createElement('hr'))
  if(selected?.matches('td,th')&&!slideMenu){
    add('编辑文字',edit,selection.length===1,'F2')
    add('清空单元格',removeObjects,true,'Delete')
    add('选择整表',()=>select(selected.closest('table')))
    for(const b of $('contextTools').querySelectorAll('button')){
      if(b.textContent!=='选择整表')add(b.textContent,()=>b.click(),!b.disabled)
    }
    return placeMenu(menu,x,y)
  }
  if(!arrange){
    add('剪切',()=>copySelection(true),true,'Ctrl+X')
    add('复制',()=>copySelection(),true,'Ctrl+C')
    add('粘贴',paste,!!clipboard,'Ctrl+V')
    add(selected?'创建副本':'复制幻灯片',()=>$(selected?'clone':'copy').click(),true,'Ctrl+D')
    add(selected?'删除':'删除幻灯片',()=>$(selected?'remove':'del').click(),true)
    divider()
  }
  const count=units(selection).length
  if(slideMenu){
    add('新建幻灯片',()=>$('add').click(),true,'Ctrl+M')
    add('上移一页',()=>movePage(-1),pos>0,'Ctrl+↑')
    add('下移一页',()=>movePage(1),pos<slides().length-1,'Ctrl+↓')
    add('设置切换',()=>{if(fxMode!=='transitions')openEffects('transitions')})
    add('从当前页放映',()=>show(true),true,'Shift+F5')
  }else if(selected){
    if(!$('crop').disabled)add('裁剪图片',()=>$('crop').click())
    if($('trimPicture')&&!$('trimPicture').disabled)add('删除图片的裁剪区域',()=>$('trimPicture').click())
    add('添加动画',()=>{if(fxMode!=='animations')openEffects('animations');adding=true;syncEffects()})
    add('组合',()=>groupObjects(false),count>1,'Ctrl+G')
    add('取消组合',()=>groupObjects(true),selection.some(el=>el.dataset.dkGroup),'Ctrl+Shift+G')
    add('锁定',()=>lock(selection,true))
    divider()
    add('置于顶层',()=>order(1,true),true,'Ctrl+Shift+]')
    add('上移一层',()=>order(1),true,'Ctrl+]')
    add('下移一层',()=>order(-1),true,'Ctrl+[')
    add('置于底层',()=>order(-1,true),true,'Ctrl+Shift+[')
    divider()
    for(const [i,label] of ['左对齐','水平居中','右对齐','顶端对齐','垂直居中','底端对齐'].entries()){
      add(label,()=>align(i<3?'x':'y',(i%3)/2))
    }
    add('横向分布',()=>align('x',0,true),count>=3)
    add('纵向分布',()=>align('y',0,true),count>=3)
  }else{
    add('全选对象',()=>setSelection(nodes()),true,'Ctrl+A')
    add('新建幻灯片',()=>$('add').click(),true,'Ctrl+M')
  }
  if(!slideMenu)add('选择窗格',()=>pane(true))
  placeMenu(menu,x,y)
}
function placeMenu(menu,x,y){
  menu.hidden=false
  menu.style.left=Math.max(4,Math.min(innerWidth-menu.offsetWidth-6,x))+'px'
  menu.style.top=Math.max(4,Math.min(innerHeight-menu.offsetHeight-6,y))+'px'
  menu.scrollTop=0
}
function contextMenu(e){
  if(showing||editing)return
  e.preventDefault()
  const el=targetOf(e)
  if(!selection.includes(el))select(el)
  const r=rect(frame)
  menuAt(r.x+scale*e.clientX,r.y+scale*e.clientY)
}
$('arrange').onclick=e=>{
  const r=rect(e.currentTarget)
  menuAt(r.x,r.bottom,true)
}
