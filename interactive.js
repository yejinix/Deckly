// Keep inline code inert during editing and in standard exports.
// Match only explicitly selected local files. Never fetch URLs from an imported deck.
function localNameOf(ref){
  const tail=ref.split(/[?#]/)[0].split(/[\\/]/).pop()
  try{return decodeURIComponent(tail)}catch{return tail}
}
async function readAssets(files){
  const map=new Map()
  for(const file of files){
    if(!/\.(?:m?js|css|json|csv|tsv|txt)$/i.test(file.name))continue
    if(map.has(file.name))throw Error('文件重名，请只选一份 '+file.name)
    map.set(file.name,await file.text())
  }
  return map
}
function dependencies(fragment,assets){
  const missing=new Set(),refs=new Map()
  const entries=[]
  for(const meta of fragment.querySelectorAll('style[data-dk-scripts]')){
    const scripts=decode(meta,'data-dk-scripts')
    if(!Array.isArray(scripts))continue
    entries.push({meta,scripts})
    for(const s of scripts)if(Array.isArray(s)&&typeof s[2]==='string')refs.set(s[2],'js')
  }
  const sheets=fragment.querySelectorAll('style[data-dk-css]')
  for(const sheet of sheets)refs.set(sheet.dataset.dkCss,'css')
  const names=new Map()
  for(const ref of refs.keys()){
    const name=localNameOf(ref)
    names.set(name,(names.get(name)||0)+1)
  }
  function resolve(ref,type){
    const name=localNameOf(ref)
    if(names.get(name)===1&&assets.has(name)&&(type==='js'?/\.m?js$/i:/\.css$/i).test(name))return assets.get(name)
    missing.add(ref)
    return null
  }
  for(const {meta,scripts} of entries){
    for(const entry of scripts){
      if(!Array.isArray(entry)||typeof entry[2]!=='string')continue
      const code=resolve(entry[2],'js')
      if(code!=null){
        if(entry[0]==='module')entry[3]=entry[2]
        entry[1]=code
        entry[2]=null
      }
    }
    meta.dataset.dkScripts=JSON.stringify(scripts)
  }
  for(const sheet of sheets){
    const css=resolve(sheet.dataset.dkCss,'css')
    if(css!=null){
      sheet.textContent=css.replace(/<\/style/gi,'<\\/style')
      delete sheet.dataset.dkCss
    }
  }
  assetGraph(fragment,assets,missing,entries)
  const button=$('deps')
  button.hidden=!missing.size&&!entries.length&&!fragment.querySelector('[data-dk-events]')
  button.textContent='补充依赖 ('+missing.size+')'
  button.title='选择本地同名依赖或数据文件。缺少：\n'+[...missing].join('\n')
  if(!missing.size){
    button.textContent='添加数据'
    button.title='添加供离线脚本读取的 JSON、CSV、TSV 或 TXT 文件'
  }
  if(assets.size&&missing.size)alert('仍有未匹配或重名的依赖：\n'+[...missing].join('\n'))
}
$('deps').onclick=()=>$('libraries').click()
$('libraries').onchange=async e=>{
  const files=Array.from(e.target.files)
  e.target.value=''
  if(!files.length)return
  if(files.some(f=>/\.(m?js|json|csv|txt|tsv)$/i.test(f.name))&&!confirm('所选数据文件会完整写入文稿。动态导入时，所选模块也会写入。继续吗？'))return
  try{
    const assets=await readAssets(files),old=pos
    parse(source(),assets)
    pos=old;snapshot();render()
  }catch(err){alert(err.message)}
}
function preserve(fragment,assets){
  const wrapper=fragment.querySelector('iframe[data-deckly-live]')
  if(wrapper){
    const t=document.createElement('template')
    t.innerHTML=wrapper.getAttribute('srcdoc')||wrapper.getAttribute('data-online-doc')||''
    fragment.replaceChildren(t.content)
  }
  const scripts=[]
  for(const script of fragment.querySelectorAll('script')){
    const type=(script.getAttribute('type')||'').trim().toLowerCase()
    const legacyPlayer=script.hasAttribute('nonce')&&script.textContent.startsWith('(function player(')
    if(!legacyPlayer&&!script.hasAttribute('data-player')&&['','text/javascript','application/javascript','module'].includes(type)){
      const src=script.getAttribute('src')
      scripts.push(src?[type,null,src]:[type,script.textContent])
    }
    if(type!=='importmap'||script.hasAttribute('data-player'))script.remove()
  }
  if(scripts.length){
    const meta=document.createElement('style')
    meta.dataset.dkScripts=JSON.stringify(scripts)
    fragment.append(meta)
  }
  for(const el of fragment.querySelectorAll('*')){
    const handlers={}
    for(const a of [...el.attributes]){
      if(/^on[a-z]+$/i.test(a.name))handlers[a.name]=a.value
    }
    if(Object.keys(handlers).length)el.setAttribute('data-dk-events',JSON.stringify(handlers))
  }
  for(const link of fragment.querySelectorAll('link[rel~="stylesheet"][href]')){
    const style=document.createElement('style')
    style.dataset.dkCss=link.getAttribute('href')
    if(link.media)style.media=link.media
    link.replaceWith(style)
  }
  dependencies(fragment,assets)
  $('live').hidden=!fragment.querySelector('[data-dk-events],[data-dk-scripts]')
}
function decode(el,attr){
  try{return JSON.parse(el.getAttribute(attr))||{}}catch{return {}}
}
function interactiveDocument(origins=[]){
  const t=document.createElement('template')
  t.innerHTML=presentation()
  const f=t.content
  for(const el of f.querySelectorAll('[data-dk-events]')){
    for(const [key,value] of Object.entries(decode(el,'data-dk-events'))){
      if(/^on[a-z]+$/i.test(key))el.setAttribute(key,String(value))
    }
    el.removeAttribute('data-dk-events')
  }
  const {tags:runtime,resolve}=runtimeTags(f,origins)
  const scripts=[]
  for(const meta of f.querySelectorAll('style[data-dk-scripts]')){
    const entries=decode(meta,'data-dk-scripts')
    if(Array.isArray(entries))for(const entry of entries){
      if(!Array.isArray(entry)||typeof entry[1]!=='string')continue
      const script=document.createElement('script')
      if(entry[0]==='module')script.type='module'
      script.dataset.player=''
      const code=entry[0]==='module'&&entry[3]
        ?'import '+JSON.stringify('deckly/'+encodeURIComponent(localNameOf(entry[3])))
        :rewriteModule(entry[1],resolve)
      script.textContent=code.replace(/<\/script/gi,'<\\/script')
      scripts.push(script.outerHTML)
    }
  }
  const sheets=Array.from(f.querySelectorAll('style'),el=>{el.remove();return el.outerHTML}).join('')
  const css=base+'html{background:black}body{width:1280px;height:720px;position:absolute;top:50%;left:50%}[data-page][data-off]{display:none!important}'
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy};script-src 'unsafe-inline' data:;connect-src data: ${origins.join(' ')};base-uri 'none';form-action 'none'">
${runtime}${sheets}<style data-player>${css}</style><body>${t.innerHTML}<script data-player>(${player.toString()})(${reveal.toString()},${fragmentSteps.toString()},${createMotion.toString()},true)</script>${scripts.join('')}</body>`
}
const preview=$('preview'), liveFrame=preview.querySelector('iframe')
$('live').onclick=()=>{
  finish()
  const warning=$('deps').hidden||$('deps').textContent==='添加数据'?'':$('deps').title+'\n缺少依赖，交互可能不完整。\n'
  if(!confirm(warning+'仅预览可信文稿。文稿脚本和所选脚本库将在隔离窗口中运行，可能导致页面卡顿。继续吗？'))return
  preview.showModal()
  restartPreview([])
}
$('closeLive').onclick=()=>preview.close()
window.addEventListener('message',event=>{
  if(!preview.open||event.source!==liveFrame.contentWindow||typeof event.data?.decklyMissing!=='string')return
  $('liveStatus').textContent=(approvedOrigins.length?'请求未获授权或模块缺失':'离线请求未匹配')+' · '+event.data.decklyMissing.slice(0,180)
})
let approvedOrigins=[]
function restartPreview(origins){
  approvedOrigins=origins
  $('network').classList.toggle('on',!!origins.length)
  $('liveStatus').textContent=origins.length?'联网 · '+origins.join('、'):'隔离运行 · 仅使用文稿内资源'
  liveFrame.srcdoc=interactiveDocument(origins)
}
const netDialog=$('networkDialog')
$('network').onclick=()=>{
  $('origins').value=approvedOrigins.join('\n')
  $('netError').textContent=''
  netDialog.showModal()
}
$('netCancel').onclick=()=>netDialog.close()
$('netOff').onclick=()=>{netDialog.close();restartPreview([])}
$('netApply').onclick=()=>{
  try{
    const origins=$('origins').value.split(/\s+/).filter(Boolean).map(value=>{
      const url=new URL(value)
      if(!/^https:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(value)||url.protocol!=='https:')throw Error()
      return url.origin
    })
    netDialog.close()
    restartPreview([...new Set(origins)])
  }catch{
    $('netError').textContent='请输入完整 HTTPS 站点，不含路径、通配符、账号或查询参数。'
  }
}
preview.onclose=()=>{
  approvedOrigins=[]
  $('origins').value=''
  liveFrame.removeAttribute('srcdoc')
}
$('liveSave').onclick=()=>{
  const shell=liveFrame.cloneNode(false)
  shell.dataset.decklyLive=''
  shell.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0'
  let gate=''
  if(approvedOrigins.length){
    shell.dataset.onlineDoc=shell.getAttribute('srcdoc')
    shell.removeAttribute('srcdoc')
    shell.hidden=true
    gate='<main style="max-width:550px;margin:14vh auto;font:16px/1.8 system-ui"><h2>Deckly 联网演示</h2><p>启动后，文稿脚本可向以下站点发送数据。请确认来源可信。</p><p>'+approvedOrigins.join('<br>')+'</p><button>允许联网并放映</button></main>'+
      '<script data-player>document.querySelector("button").onclick=()=>{const f=document.querySelector("iframe");document.querySelector("main").remove();f.hidden=false;f.srcdoc=f.dataset.onlineDoc}</script>'
  }
  const html='<!doctype html><meta charset="utf-8"><title>Deckly</title>'+shell.outerHTML+gate
  downloadHtml(html,(title.value||'Deckly')+'-交互版')
}
boot()
