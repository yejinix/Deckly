// Ribbon commands share the inspector's handlers and history.
const ribbonIcons={
  undo:'M8 5 3 10l5 5M4 10h10a6 6 0 0 1 0 12',
  redo:'M16 5l5 5-5 5m4-5H10a6 6 0 0 0 0 12',
  newSlide:'M12 5H3v15h18v-9M18 2v7m-3.5-3.5h7M6 10h5m-5 4h9',
  dupSlide:'M6 7V3h15v13h-3M3 8h14v13H3zM6 12h8m-8 4h4',
  text:'M3 4h18v16H3zM8 10V8h8v2m-4-2v8m-2 0h4',
  pic:'M3 4h18v16H3zM3 17l5-5 4 4 4-6 5 6M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  shape:'M3 5h18v14H3zM3 9h18',
  table:'M2 4h20v16H2zM2 9h20M2 14h20M9 9v11m6-11v11',
  arrange:'M12 2 1 8l11 6 11-6zM2 12l10 6 10-6M2 16l10 6 10-6',
  crop:'M6 2v16h16M2 6h16v16M10 14 21 3',
  animations:'M12 2l3 7 7 .6-5.5 5 1.7 7L12 18l-6.2 3.6 1.7-7L2 9.6 9 9z',
  transitions:'M3 4h18v16H3zM12 4v16M6 12h12m-3-3 3 3-3 3',
  code:'M7 6l-5 6 5 6M17 6l5 6-5 6M14 3l-4 18',
  left:'M2 4h20M2 10h12M2 16h20M2 22h12',
  center:'M2 4h20M6 10h12M2 16h20M6 22h12',
  right:'M2 4h20M10 10h12M2 16h20M10 22h12'
}
for(const button of document.querySelectorAll('nav button')){
  const id=button.dataset.for,path=ribbonIcons[id||button.id]
  if(path)button.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>')
  if(id)button.onclick=()=>$(id).click()
}
$('newSlide').onclick=()=>$('add').click()
$('dupSlide').onclick=()=>$('copy').click()
$('quickFont').innerHTML=$('font').innerHTML
for(const [a,b] of [['quickFont','font'],['quickSize','size']]){
  $(a).onchange=()=>{$(b).value=$(a).value;$(b).dispatchEvent(new Event('change'))}
}
function syncRibbon(el){
  for(const b of document.querySelectorAll('.format button')){
    b.disabled=!el
    b.classList.toggle('on',!!el&&$(b.dataset.for).classList.contains('on'))
  }
  $('quickFont').disabled=$('quickSize').disabled=!el
  $('quickFont').value=el?$('font').value:''
  $('quickSize').value=el?$('size').value:''
  const cell=el?.closest('td,th'),table=el?.closest('table')
  const image=el?.matches('img,[data-dk-crop]')&&selection.length===1
  $('crop').disabled=!image
  const panel=$('contextTools')
  panel.replaceChildren()
  panel.hidden=!image&&!table
  $('resize').hidden=!!cell
  if(cell)$('hint').textContent=selection.length>1?'已选 '+selection.length+' 格 · 右键合并':'拖动选格 · 双击编辑 · Tab 换格'
  if(image)$('hint').textContent='点击「裁剪」调整图片范围'
  if(image||cell)$('tag').textContent=image?'图片':'单元格'
  $('props').querySelector('.panel').hidden=!!cell
  $('props').querySelector('.arrange').hidden=!!cell
  $('clone').hidden=!!cell
  $('remove').textContent=cell?'清空单元格':'删除元素'
  if(image){
    panel.innerHTML='<strong>图片格式</strong><div class="tools"><button>裁剪图片</button><button>重置裁剪</button><button id="trimPicture">删除图片的裁剪区域</button></div>'
    const [crop,reset]=panel.querySelectorAll('button')
    crop.onclick=()=>$('crop').click()
    reset.disabled=$('trimPicture').disabled=!el.dataset.dkCrop||el.dataset.dkCrop==='0,0,1,1'
    $('trimPicture').onclick=()=>{openCrop(true)}
    reset.onclick=()=>applyCrop(el,[0,0,1,1])
  }
  if(table)cellTools(table,cell?.matches("td,th")&&el===cell?cell:null)
  if(el!==syncRibbon.last&&(table||image)&&!fxMode&&!paneOpen)panel.closest('aside').scrollTop=0
  syncRibbon.last=el
}

// Table contents are ordinary HTML, including after export.
const grid=$('tableGrid')
function sizeGrid(cols,rows){
  $('tableInfo').textContent=cols+' 列 × '+rows+' 行'
  Array.from(grid.children).forEach((b,i)=>b.classList.toggle('lit',i%10<cols&&i<rows*10))
}
for(let i=0;i<80;i++){
  const b=document.createElement('button'),c=i%10+1,r=Math.floor(i/10)+1
  b.title=c+' 列 × '+r+' 行'
  b.onmouseenter=b.onfocus=()=>sizeGrid(c,r)
  b.onclick=()=>insertTable(c,r)
  grid.append(b)
}
grid.onmouseleave=$('rows').oninput=$('cols').oninput=()=>sizeGrid(+$('cols').value,+$('rows').value)
$('table').onclick=()=>{finish();grid.onmouseleave();$('tableDialog').showModal()}
$('cancelTable').onclick=()=>$('tableDialog').close()
$('insertTable').onclick=()=>{
  if($('cols').reportValidity()&&$('rows').reportValidity())insertTable(+$('cols').value||1,+$('rows').value||1)
}
function decorateTable(t){
  if(!t.hasAttribute('data-dk-table'))return
  for(const row of t.rows){
    if(!row.style.height)row.style.height='var(--dk-row,52px)'
    const head=(!row.rowIndex||row.hasAttribute('data-dk-header-part'))&&t.dataset.header==='yes'
    row.style.background=head?t.dataset.theme:row.rowIndex%2?'white':'#eff2fa'
    row.style.color=head?'white':'#25324b'
    row.style.fontWeight=head?'600':'400'
  }
}
function addCell(row,i=-1){
  const c=row.insertCell(i)
  c.style.cssText='border:1px solid #cad2e1;padding:var(--dk-pad,9px) .55em;overflow-wrap:anywhere;white-space:pre-wrap'
  return c
}
function insertTable(cols,rows){
  $('tableDialog').close()
  pane(false)
  const t=document.createElement('table')
  Object.assign(t.dataset,{dkTable:'',theme:'#5145b7',header:'yes'})
  const width=Math.min(1160,Math.max(440,cols*170))
  t.style.cssText='position:absolute;z-index:100;left:'+(640-width/2)+'px;width:'+width+'px;table-layout:fixed;border-collapse:collapse;font:24px/1.25 Arial,sans-serif;text-align:left'
  const rowHeight=Math.min(52,Math.floor(660/rows))
  t.style.setProperty('--dk-row',rowHeight+'px')
  t.style.setProperty('--dk-pad',Math.floor(rowHeight*.16)+'px')
  t.style.fontSize=Math.min(24,Math.floor(rowHeight*.48),Math.floor(width/cols/4))+'px'
  t.style.top=(360-rowHeight*rows/2)+'px'
  for(let i=0;i<rows;i++){
    const row=t.insertRow()
    for(let j=0;j<cols;j++)addCell(row)
  }
  root().append(t)
  decorateTable(t)
  select(t.rows[0].cells[0]);commit()
  $('designPanel').parentElement.scrollTop=0
}
function cellTools(t,cell){
  const panel=$('contextTools'),grid=cellGrid(t)
  panel.innerHTML='<strong>表格布局</strong><div class="tools"></div><p>拖动或 Shift 点选多格 · Alt 拖动整表</p>'
  const controls=panel.querySelector('.tools')
  function button(label,action,enabled=true,id=''){
    const b=document.createElement('button')
    b.textContent=label
    b.disabled=!enabled
    if(id)b.id=id
    b.onclick=action
    controls.append(b)
  }
  if(grid&&cell){
    const b=cellBounds(grid,selection)
    const sameSection=t.rows[b.top].parentElement===t.rows[b.bottom-1].parentElement
    const mergeable=selection.length>1&&sameSection&&new Set(region(grid,b).flat()).size===selection.length
    button('合并单元格',()=>mergeCells(t,grid,b),mergeable,'mergeCells')
    button('拆分单元格',()=>openSplit(t,grid,cell,b),selection.length===1,'splitCells')
    if(!sameSection)panel.querySelector('p').textContent='请在同一表头或表体内合并。'
  }
  button('选择整表',()=>select(t))
  if(t.hasAttribute('data-dk-table')){
    button(t.dataset.header==='yes'?'取消标题行':'启用标题行',()=>{t.dataset.header=t.dataset.header==='yes'?'no':'yes';decorateTable(t);commit()})
    const theme=document.createElement('input')
    theme.type='color';theme.title='标题行颜色';theme.value=t.dataset.theme
    theme.onchange=()=>{t.dataset.theme=theme.value;decorateTable(t);commit()}
    panel.querySelector('strong').after(theme)
  }
  if(!grid){
    panel.querySelector('p').textContent='表格网格不完整，暂时只能编辑内容。'
    return
  }
  const b=cellBounds(grid,cell?selection:[grid[0][0]])
  for(const [d,row,col] of [['before','上方插入行','左侧插入列'],['after','下方插入行','右侧插入列'],['delete','删除行','删除列']]){
    button(row,()=>editGridLine(t,grid,b,false,d))
    button(col,()=>editGridLine(t,grid,b,true,d))
  }
}
function cellKey(e,k){
  if(!selected?.matches('td,th')||e.ctrlKey||e.metaKey||e.altKey)return false
  const cell=selected,t=cell.closest('table')
  if(k==='Tab'||!editing&&k.startsWith('Arrow')){
    e.preventDefault();finish()
    const list=Array.from(t.rows).flatMap(r=>Array.from(r.cells))
    const delta=k==='Tab'?(e.shiftKey?-1:1):k==='ArrowRight'?1:-1
    const grid=cellGrid(t)
    let next=list[list.indexOf(cell)+delta]
    if(grid&&k!=='Tab'){
      const {top,left,right,bottom}=cellBounds(grid,[cell])
      next=grid[k==='ArrowUp'?top-1:k==='ArrowDown'?bottom:top]?.[k==='ArrowLeft'?left-1:k==='ArrowRight'?right:left]
    }
    if(!next&&k==='Tab'&&delta===1&&grid){
      editGridLine(t,grid,{top:grid.length-1,bottom:grid.length,left:0},false,'after')
    }else if(next){
      if(e.shiftKey&&k!=='Tab')selectCells(cellAnchor||cell,next)
      else select(next)
      frame.contentWindow.focus()
    }
    return true
  }
  if(!editing&&(k==='Enter'||k==='F2'||e.key.length===1)){
    if(selection.length>1)select(cellAnchor||cell)
    edit()
    if(e.key.length===1)frame.contentWindow.getSelection().selectAllChildren(selected)
    else e.preventDefault()
    return true
  }
  return false
}
function copyCell(e){
  if(editing||showing||!selected?.matches('td,th')||document.querySelector('dialog[open]')||e.target.matches('input,textarea,select'))return
  e.preventDefault()
  const grid=cellGrid(selected.closest('table')),seen=new Set()
  const text=selection.length>1&&grid?region(grid,cellBounds(grid,selection)).map(row=>row.map(c=>{
    if(seen.has(c))return ''
    seen.add(c)
    return c.innerText
  }).join('\t')).join('\n'):selected.innerText
  e.clipboardData.setData('text/plain',text)
  if(e.type==='cut')removeObjects()
}
document.oncopy=document.oncut=copyCell
function pasteCells(e){
  if(showing||!selected?.matches('td,th')||document.querySelector('dialog[open]')||e.target.matches('input,textarea,select'))return false
  const text=e.clipboardData.getData('text/plain')
  if(!text||editing&&!text.includes('\t'))return false
  e.preventDefault()
  const t=selected.closest('table'),grid=cellGrid(t)
  const rows=text.replace(/\r/g,'').replace(/\n$/,'').split('\n').map(row=>row.split('\t'))
  if(rows.length===1&&rows[0].length===1){
    finish()
    for(const cell of selection)cell.textContent=text
    commit();return true
  }
  if(!grid){alert('表格网格不完整，无法批量粘贴。');return true}
  const {top:r,left:c}=cellBounds(grid,selection)
  const width=c+Math.max(...rows.map(row=>row.length))
  if(rows.length+r>100||width>50){
    alert('批量粘贴范围最多为 100 行、50 列。');return true
  }
  for(const [y,row] of rows.entries()){
    for(let x=0;x<row.length;x++){
      const cell=grid[r+y]?.[c+x]
      if(cell&&(cell.rowSpan!==1||cell.colSpan!==1)){
        alert('粘贴范围与合并单元格重叠，请先拆分或选择其他位置。');return true
      }
    }
  }
  finish()
  while(grid.length<r+rows.length){
    const row=t.insertRow()
    grid.push(grid[0].map(()=>addCell(row)))
  }
  grid.forEach((row,i)=>{
    while(row.length<width)row.push(addCell(t.rows[i]))
  })
  rows.forEach((row,i)=>row.forEach((v,j)=>grid[r+i][c+j].textContent=v))
  decorateTable(t);commit()
  return true
}

// Crop coordinates use fractions of the source, independent of the slide zoom.
const cropStage=$('cropStage'),cropBox=$('cropBox'),cropImage=$('cropImage')
let cropRect
function paintCrop(x,y,w,h){
  const W=cropStage.clientWidth,H=cropStage.clientHeight
  w=Math.min(W,w);h=Math.min(H,h)
  x=Math.max(0,Math.min(W-w,x));y=Math.max(0,Math.min(H-h,y))
  cropRect=[x,y,w,h]
  const {width,height}=cropBounds()
  $('cropPixels').textContent=width+' × '+height+' px'
  Object.assign(cropBox.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'})
  for(const handle of cropBox.children){
    const dir=handle.dataset.dir
    const cx=dir.includes('w')?0:dir.includes('e')?w:w/2
    const cy=dir.includes('n')?0:dir.includes('s')?h:h/2
    handle.style.left=Math.max(8-x,Math.min(W-x-8,cx))+'px'
    handle.style.top=Math.max(8-y,Math.min(H-y-8,cy))+'px'
  }
}
function fitCrop(){
  const W=cropStage.clientWidth,H=cropStage.clientHeight,r=+$('ratio').value||W/H
  const w=Math.min(W,H*r),h=w/r
  paintCrop((W-w)/2,(H-h)/2,w,h)
}
$('ratio').onchange=fitCrop
$('resetCrop').onclick=()=>{$('ratio').value='0';fitCrop()}
$('crop').onclick=()=>openCrop(false)
$('trimCrop').onchange=()=>{
  $('trimNote').hidden=!$('trimCrop').checked
  $('applyCrop').textContent=$('trimCrop').checked?'裁剪并删除':'应用裁剪'
}
function openCrop(trim){
  $('trimCrop').checked=trim
  $('trimCrop').onchange()
  const img=selected.matches('img')?selected:selected.querySelector('img')
  if(!img?.naturalWidth||!img.src.startsWith('data:'))return alert('图片尚未加载完成，无法裁剪。')
  const k=Math.min((innerWidth*.8-50)/img.naturalWidth,(innerHeight*.7-110)/img.naturalHeight,4)
  cropStage.style.width=img.naturalWidth*k+'px'
  cropStage.style.height=img.naturalHeight*k+'px'
  cropImage.src=img.currentSrc||img.src
  $('ratio').value='0'
  $('cropDialog').showModal()
  const fractions=selected.dataset.dkCrop?.split(',').map(Number)
  if(fractions?.length===4&&fractions.every(Number.isFinite))paintCrop(...fractions.map((v,i)=>v*(i%2?cropStage.clientHeight:cropStage.clientWidth)))
  else fitCrop()
  cropBox.focus({preventScroll:true})
}
$('cropDialog').onkeydown=e=>{
  if(e.target.matches('select,button,input'))return
  if(e.key==='Enter'){e.preventDefault();$('applyCrop').click();return}
  if(!e.key.startsWith('Arrow'))return
  e.preventDefault()
  const [x,y,w,h]=cropRect,step=e.shiftKey?10:1
  const dx=(e.key==='ArrowRight')-(e.key==='ArrowLeft')
  const dy=(e.key==='ArrowDown')-(e.key==='ArrowUp')
  paintCrop(x+dx*step*cropStage.clientWidth/cropImage.naturalWidth,y+dy*step*cropStage.clientHeight/cropImage.naturalHeight,w,h)
}
for(const dir of ['nw','n','ne','e','se','s','sw','w']){
  const handle=document.createElement('i')
  handle.dataset.dir=dir
  handle.style.cursor=dir+'-resize'
  cropBox.append(handle)
}
cropBox.onpointerdown=e=>{
  e.preventDefault()
  cropBox.focus({preventScroll:true})
  const [x,y,w,h]=cropRect,d=e.target.dataset.dir
  const W=cropStage.clientWidth,H=cropStage.clientHeight
  cropBox.setPointerCapture(e.pointerId)
  cropBox.onpointermove=p=>{
    const dx=p.clientX-e.clientX,dy=p.clientY-e.clientY
    if(!d)return paintCrop(x+dx,y+dy,w,h)
    const west=d.includes('w'),north=d.includes('n')
    const maxW=west?x+w:W-x,maxH=north?y+h:H-y
    let a=Math.min(maxW,Math.max(10,w+(west?-dx:d.includes('e')?dx:0)))
    let b=Math.min(maxH,Math.max(10,h+(north?-dy:d.includes('s')?dy:0)))
    const r=+$('ratio').value
    if(r){
      a=Math.min(maxW,maxH*r,d==='n'||d==='s'?b*r:a)
      b=a/r
    }
    paintCrop(west?x+w-a:x,north?y+h-b:y,a,b)
  }
  cropBox.onlostpointercapture=()=>cropBox.onpointermove=null
}
$('cancelCrop').onclick=()=>$('cropDialog').close()
$('cropDialog').onclose=()=>cropImage.removeAttribute('src')
$('applyCrop').onclick=()=>{
  const fractions=cropFractions()
  let pixels
  if($('trimCrop').checked){
    try{
      pixels=croppedPixels()
    }catch{
      alert('无法生成裁剪后的图片，请检查图片尺寸或格式。原图未更改。')
      return
    }
  }
  $('cropDialog').close()
  applyCrop(selected,fractions,pixels)
}
function cropFractions(){
  return cropRect.map((v,i)=>v/(i%2?cropStage.clientHeight:cropStage.clientWidth))
}
function cropBounds(){
  const [x,y,w,h]=cropFractions()
  const img=selected.matches('img')?selected:selected.querySelector('img')
  const W=img.naturalWidth,H=img.naturalHeight
  // Round inward to avoid copying any pixels beyond the selection.
  const left=Math.ceil(x*W-1e-6),top=Math.ceil(y*H-1e-6)
  const width=Math.floor((x+w)*W+1e-6)-left,height=Math.floor((y+h)*H+1e-6)-top
  return {left,top,width:Math.max(0,width),height:Math.max(0,height)}
}
function croppedPixels(){
  if(!cropImage.complete||!cropImage.naturalWidth)throw Error('Image unavailable')
  const {left,top,width,height}=cropBounds()
  if(width<1||height<1||width*height>64000000)throw Error('Invalid crop bounds')
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  canvas.getContext('2d').drawImage(cropImage,left,top,width,height,0,0,width,height)
  const src=canvas.toDataURL('image/png')
  if(!src.startsWith('data:image/png'))throw Error('PNG encoding failed')
  return src
}
function applyCrop(el,[x,y,w,h],pixels){
  const img=el.matches('img')?el:el.querySelector('img')
  if(!img?.naturalWidth)return
  const ratio=img.naturalWidth/img.naturalHeight
  const old=el.dataset.dkCrop?.split(',').map(Number)
  const originalWidth=old?.[2]>0?el.offsetWidth/old[2]:Math.min(el.offsetWidth,el.offsetHeight*ratio)
  const originalHeight=old?.[3]>0?el.offsetHeight/old[3]:originalWidth/ratio
  const width=originalWidth*w
  const height=originalHeight*h
  const dx=old?(x-old[0])*originalWidth:(el.offsetWidth-originalWidth)/2+x*originalWidth
  const dy=old?(y-old[1])*originalHeight:(el.offsetHeight-originalHeight)/2+y*originalHeight
  let box=el
  if(img===el){
    box=el.ownerDocument.createElement('span')
    for(const a of Array.from(img.attributes)){
      if(['style','id','class'].includes(a.name)||a.name.startsWith('data-dk-')){
        box.setAttribute(a.name,a.value);img.removeAttribute(a.name)
      }
    }
    if(getComputedStyle(el).position==='static')box.style.position='relative'
    el.replaceWith(box);box.append(img)
  }
  box.dataset.dkCrop=[x,y,w,h].join(',')
  Object.assign(box.style,{display:'inline-block',overflow:'hidden',width:width+'px',height:height+'px',maxHeight:'none',maxWidth:'none'})
  img.style.cssText='position:absolute;display:block;max-width:none;max-height:none;object-fit:fill;margin:0;padding:0;transform:none;pointer-events:none'
  Object.assign(img.style,{width:100/w+'%',height:100/h+'%',left:-100*x/w+'%',top:-100*y/h+'%'})
  shift([box],dx,dy)
  if(pixels){
    const output=img.ownerDocument.createElement('img')
    for(const a of Array.from(box.attributes)){
      if(a.name!=='data-dk-crop')output.setAttribute(a.name,a.value)
    }
    output.alt=img.alt
    output.style.objectFit='fill'
    output.src=pixels
    box.replaceWith(output)
    box=output
  }
  select(box);commit()
}
