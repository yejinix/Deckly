// The inspector edits persistent data attributes, shared by both export formats.
let fxMode=''
const galleries={
  animations:[
    ['none','∅','无'],['fade','✧','淡入'],['up','↑','上浮'],['left','→','左飞入'],
    ['right','←','右飞入'],['zoom','⤢','缩放'],['pulse','◎','脉冲'],['spin','↻','旋转'],['out','◌','淡出']
  ],
  transitions:[
    ['none','∅','无'],['fade','◐','淡化'],['slide','←','推进'],['pushUp','↑','上推'],
    ['zoom','⤢','缩放'],['flip','◫','翻转']
  ]
}
function updateIndicators(){
  const items=$('list').children
  slides().forEach((page,i)=>{
    const has=!!page.querySelector('[data-dk-fx]')||!!(page.dataset.dkTransition&&page.dataset.dkTransition!=='none')
    items[i]?.classList.toggle('hasEffect',has)
  })
}
function closeEffects(){
  fxMode=''
  $('effects').hidden=true
  for(const key of Object.keys(galleries))$(key).classList.remove('on')
  localMotion.stop()
}
function openEffects(mode){
  finish()
  if(mode===fxMode){pane(false);return}
  closeEffects()
  fxMode=mode
  paneOpen=false
  $(mode).classList.add('on')
  $('pane').classList.remove('on')
  $('design').classList.remove('on')
  $('designPanel').hidden=true
  $('effects').hidden=false
  const gallery=$('gallery')
  gallery.replaceChildren()
  for(const [key,icon,text] of galleries[mode]){
    const b=document.createElement('button')
    b.dataset.effect=key
    b.dataset.kind=mode==='transitions'||key==='none'?'page':key==='out'?'exit':['pulse','spin'].includes(key)?'accent':'enter'
    b.innerHTML='<b aria-hidden="true">'+icon+'</b>'+text
    b.onclick=()=>applyEffect(key)
    gallery.append(b)
  }
  syncEffects()
  $('effects').parentElement.scrollTop=0
}
for(const key of Object.keys(galleries))$(key).onclick=()=>openEffects(key)
function ordered(){
  return Array.from(root()?.querySelectorAll('[data-dk-fx]')||[])
    .sort((a,b)=>Number(a.dataset.dkOrder)-Number(b.dataset.dkOrder))
}
function syncEffects(){
  if(!fxMode)return
  $('layerPanel').hidden=true
  const page=fxMode==='transitions'
  const target=page?current():selected
  const key=page?target?.dataset.dkTransition:target?.dataset.dkFx
  $('fxHeading').textContent=page?'幻灯片切换 · 第 '+(pos+1)+' 页':'对象动画'
  $('fxHelp').textContent=page?'点击效果预览进入本页的方式。':selected?'已选 '+selection.length+' 个对象，点击效果即可应用。':'先在画布上点选文字、图片或形状，再选择动画。'
  for(const b of $('gallery').children){
    b.disabled=!target
    b.classList.toggle('on',!!target&&b.dataset.effect===(key||'none'))
  }
  $('duration').value=(page?target?.dataset.dkDuration:target?.dataset.dkMs)/1000||.5
  $('duration').disabled=!target
  $('duration').title='持续时间（秒）'
  $('triggerRow').hidden=$('sequence').hidden=page
  $('trigger').value=target?.dataset.dkStart||'click'
  $('trigger').disabled=!target||selection.some(el=>el.dataset.dkFx==='out')
  $('fxAll').hidden=!page
  $('fxPreview').disabled=!key||key==='none'
  $('fxAll').disabled=!key
  if(!page)sequence()
}
function sequence(){
  const list=$('fxList'),items=ordered()
  list.replaceChildren()
  if(!items.length)list.textContent='本页还没有对象动画'
  let number=0
  items.forEach((el,i)=>{
    const row=document.createElement('div')
    const link=document.createElement('button')
    const prefix=el.dataset.dkStart==='auto'?'自动':++number
    const name=galleries.animations.find(x=>x[0]===el.dataset.dkFx)?.[2]||''
    link.textContent=prefix+' · '+name+' '+(el.textContent.trim()||el.localName)
    link.classList.toggle('on',selection.includes(el))
    link.onclick=()=>{select(el);previewEffects()}
    row.append(link)
    for(const step of [-1,1]){
      const b=document.createElement('button')
      b.textContent=step===1?'↓':'↑'
      b.title=step===1?'稍后播放':'提前播放'
      b.disabled=!items[i+step]
      b.onclick=()=>{
        items.splice(i,1)
        items.splice(i+step,0,el)
        items.forEach((node,j)=>node.dataset.dkOrder=j+1)
        commit()
      }
      row.append(b)
    }
    list.append(row)
  })
}
function ms(){return Math.round(1000*Math.min(10,Math.max(.1,Number($('duration').value)||.5)))}
function applyEffect(key){
  if(fxMode==='transitions'){
    root().dataset.dkTransition=key
    root().dataset.dkDuration=ms()
  }else{
    let order=Math.max(0,...ordered().map(el=>Number(el.dataset.dkOrder)||0))
    for(const el of selection){
      if(key==='none'){
        for(const k of ['dkFx','dkMs','dkOrder','dkStart'])delete el.dataset[k]
      }else{
        el.dataset.dkFx=key
        el.dataset.dkMs=ms()
        el.dataset.dkStart=key==='out'?'click':$('trigger').value
        el.dataset.dkOrder||=++order
      }
    }
  }
  commit()
  previewEffects()
}
function previewEffects(){
  localMotion.capture(null)
  if(fxMode==='transitions')localMotion.enter(root(),1)
  else for(const el of selection)if(el.dataset.dkFx)localMotion.object(el)
}
$('duration').onchange=$('trigger').onchange=()=>{
  if(fxMode==='transitions'){
    if(!root().dataset.dkTransition)return
    root().dataset.dkDuration=ms()
  }else{
    if(!selection.some(el=>el.dataset.dkFx))return
    for(const el of selection)if(el.dataset.dkFx){
      el.dataset.dkMs=ms()
      el.dataset.dkStart=el.dataset.dkFx==='out'?'click':$('trigger').value
    }
  }
  commit()
  previewEffects()
}
$('fxPreview').onclick=previewEffects
$('fxAll').onclick=()=>{
  const {dkTransition,dkDuration}=root().dataset
  if(!dkTransition)return
  for(const page of slides())Object.assign(page.dataset,{dkTransition,dkDuration})
  snapshot()
  updateIndicators()
  $('fxHelp').textContent='已应用到全部 '+slides().length+' 页。按 Ctrl+Z 可撤销。'
}

// Search operates on the current selection. Never treat an unmatched query as markup.
const finder=$('finder'),query=$('query'),matches=$('matches')
function findCommands(){
  const term=query.value.toLowerCase().replace(/\s/g,'')
  matches.replaceChildren()
  function add(name,run,tip='',enabled=true){
    if(!(name+tip).replace(/\s/g,'').toLowerCase().includes(term))return
    const button=document.createElement('button'),note=document.createElement('span')
    note.textContent=enabled?tip:'请先选择对象'
    button.append(name,note)
    button.disabled=!enabled
    button.onclick=()=>{finder.close();run()}
    matches.append(button)
  }
  const click=id=>()=>$(id).click()
  const panel=mode=>{if(fxMode!==mode)openEffects(mode)}
  add('添加动画 · 文字、图片、形状',()=>panel('animations'),'动画顺序 / 时间')
  add('切换 · 幻灯片转场',()=>panel('transitions'),'应用到全部')
  add('选择窗格 · 图层与解锁',()=>pane(true))
  add('设计 · 字体、段落、颜色、位置',()=>pane(false))
  add('排列 · 对齐、分布与组合',click('arrange'))
  for(const [id,name,key] of [['text','插入文本框'],['pic','插入图片'],['shape','插入矩形'],['add','新建幻灯片','Ctrl+M'],['copy','复制幻灯片'],['del','删除幻灯片','Delete'],['play','从当前页放映','Shift+F5'],['save','导出 HTML','Ctrl+S'],['open','导入 HTML'],['code','编辑源码'],['undo','撤销','Ctrl+Z'],['redo','重做','Ctrl+Y']]){
    if(!$(id).disabled)add(name,click(id),key)
  }
  for(const [mode,choices] of Object.entries(galleries)){
    const page=mode==='transitions'
    for(const [key,,text] of choices){
      add((page?'切换 · ':'动画 · ')+(key==='none'?'移除效果':text),()=>{
        panel(mode)
        if(page||selected)applyEffect(key)
      },page?'当前页':selected?'选中对象':'打开动画面板')
    }
  }
  for(const [i,name] of ['左对齐','水平居中','右对齐','顶端对齐','垂直居中','底端对齐'].entries()){
    add(name,()=>align(i<3?'x':'y',(i%3)/2),'排列',!!selected)
  }
  add('锁定对象',()=>lock(selection,true),'选择窗格',!!selected)
  add('组合对象',()=>groupObjects(false),'Ctrl+G',units(selection).length>1)
  add('取消组合',()=>groupObjects(true),'Ctrl+Shift+G',selection.some(el=>el.dataset.dkGroup))
  if(!matches.childElementCount)matches.textContent='没有匹配的功能，请换个关键词。'
}
$('findAction').onclick=()=>{
  finish();query.value='';findCommands();finder.showModal();query.focus()
}
$('dismissFinder').onclick=()=>finder.close()
query.oninput=findCommands
finder.onkeydown=e=>{
  if(e.isComposing)return
  const options=Array.from(matches.querySelectorAll('button:enabled'))
  if(e.key==='Enter'&&e.target===query){e.preventDefault();options[0]?.click()}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault()
    const index=options.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)
    ;(options[index]||query).focus()
  }
}
