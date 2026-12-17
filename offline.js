// Files are matched by basename only. Stored source is never evaluated in the editor.
function moduleReferences(code){
  try{return parseModuleImports(code)[0]}
  catch{return []}
}
function assetGraph(fragment,assets,missing,entries){
  let meta=fragment.querySelector('style[data-dk-bundle]')
  const saved=meta?decode(meta,'data-dk-bundle'):{}
  const files=new Map(Object.entries(saved?.files||{}))
  const aliases=new Map(Object.entries(saved?.aliases||{}))
  for(const tag of fragment.querySelectorAll('script[type="importmap"]:not([data-player])')){
    try{
      const map=JSON.parse(tag.textContent)
      for(const [key,value] of Object.entries(map.imports||{})){
        if(typeof value==='string')aliases.set(key,value)
      }
    }catch{missing.add('无法解析 importmap')}
  }
  for(const [name,body] of assets){
    if(/\.(json|csv|tsv|txt)$/i.test(name))files.set(name,body)
  }
  const visited=new Set()
  let dynamic=false
  const resolve=moduleResolver(Object.fromEntries(aliases),new Set([...assets.keys(),...files.keys()]))
  function scan(code){
    if(typeof code!=='string')return
    for(const ref of moduleReferences(code)){
      if(typeof ref.n!=='string'){
        if(ref.d>=0)dynamic=true
        continue
      }
      const path=aliases.get(ref.n)||ref.n
      const name=resolve(ref.n)
      if(visited.has(name))continue
      visited.add(name)
      const body=files.get(name)??assets.get(name)
      if(typeof body!=='string'||!/\.m?js$/i.test(name)){
        missing.add(path)
        continue
      }
      files.set(name,body)
      scan(body)
    }
    // Discover common literal resource reads. Computed URLs are matched at run time.
    const calls=/\b(?:fetch\s*\(\s*|open\s*\(\s*['"]GET['"]\s*,\s*)['"]([^'"]+)['"]/gi
    for(const [,url] of code.matchAll(calls)){
      const name=localNameOf(url)
      if(/\.(json|csv|tsv|txt)$/i.test(name)&&!files.has(name))missing.add(url)
    }
  }
  for(const {scripts} of entries)for(const s of scripts){
    if(!Array.isArray(s))continue
    if(s[0]==='module'&&s[3]&&typeof s[1]==='string')files.set(localNameOf(s[3]),s[1])
  }
  for(const {scripts} of entries)for(const s of scripts)if(Array.isArray(s))scan(s[1])
  for(const el of fragment.querySelectorAll('[data-dk-events]')){
    for(const handler of Object.values(decode(el,'data-dk-events')||{}))scan(handler)
  }
  // An expression can select any supplied module. Keep these inert until preview.
  if(dynamic){
    for(const [name,body] of assets)if(/\.m?js$/i.test(name))files.set(name,body)
    for(const [name,body] of files){
      if(/\.m?js$/i.test(name)&&!visited.has(name)){
        visited.add(name)
        scan(body)
      }
    }
  }
  function cssImports(text,trail){
    return text.replace(/@import\s+(?:url\(\s*)?["']?([^"'\s;)]+)["']?\s*\)?\s*([^;]*);/gi,(full,path,media)=>{
      const name=localNameOf(path)
      if(trail.has(name))return ''
      const css=files.get(name)??assets.get(name)
      if(typeof css!=='string'||!name.endsWith('.css')){
        missing.add(path)
        return full
      }
      files.set(name,css)
      const body=cssImports(css,new Set([...trail,name]))
      return media?'@media '+media+'{'+body+'}':body
    })
  }
  for(const sheet of fragment.querySelectorAll('style:not([data-dk-css])')){
    if(/@import\s/i.test(sheet.textContent)){
      sheet.textContent=cssImports(sheet.textContent,new Set()).replace(/<\/style/gi,'<\\/style')
    }
  }
  if(!files.size&&!aliases.size)return
  if(!meta){
    meta=document.createElement('style')
    fragment.append(meta)
  }
  meta.dataset.dkBundle=JSON.stringify({files:Object.fromEntries(files),aliases:Object.fromEntries(aliases)})
}

// Use one import-map key per module. Data URLs can refer back to these keys,
// so a cycle does not require recursive string expansion.
function moduleResolver(aliases,names){
  const prefixes=Object.keys(aliases).filter(k=>k.endsWith('/')).sort((a,b)=>b.length-a.length)
  return spec=>{
    let path=String(spec)
    const prefix=prefixes.find(k=>path.startsWith(k))
    if(Object.hasOwn(aliases,path))path=aliases[path]
    else if(prefix)path=aliases[prefix]+path.slice(prefix.length)
    let name=String(path).split(/[?#]/)[0].split('/').pop()
    try{name=decodeURIComponent(name)}catch{}
    if(!names.has(name)){
      const candidates=[name+'.js',name+'.mjs'].filter(n=>names.has(n))
      if(candidates.length===1)return candidates[0]
    }
    return name
  }
}
function rewriteModule(code,resolve,filename='entry.js'){
  for(const {s,e,d,n,ss} of moduleReferences(code).reverse()){
    if(d===-2){
      // Data URL modules lack a hierarchical base for new URL(..., import.meta.url).
      const suffix=code.slice(e).match(/^\s*\.\s*url\b/)
      if(suffix)code=code.slice(0,s)+JSON.stringify('https://deckly.invalid/'+encodeURIComponent(filename))+code.slice(e+suffix[0].length)
    }else if(d>=0){
      // Replace only the callee, retaining nested expressions and import options.
      code=code.slice(0,ss)+'globalThis.__dkImport'+code.slice(ss+6)
    }else if(typeof n==='string'){
      code=code.slice(0,s)+'deckly/'+encodeURIComponent(resolve(n))+code.slice(e)
    }
  }
  return code
}
function dataUrl(mime,text){
  const bytes=new TextEncoder().encode(text)
  let binary=''
  for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384))
  return 'data:'+mime+';base64,'+btoa(binary)
}
function offlineRuntime(files,origins,aliases,names,moduleResolver){
  const resolve=moduleResolver(aliases,new Set(names))
  globalThis.__dkImport=async(spec,options)=>{
    const name=resolve(spec)
    if(!names.includes(name)){
      parent.postMessage({decklyMissing:'模块 '+name.slice(0,120)},'*')
      throw new TypeError('未找到本地模块 '+name)
    }
    return import('deckly/'+encodeURIComponent(name),options)
  }
  const remote=input=>{
    if(!origins.length)return null
    try{
      const url=new URL(String(input?.url??input),origins[0]+'/')
      return origins.includes(url.origin)&&!url.username&&!url.password?url.href:null
    }catch{return null}
  }
  const lookup=input=>{
    const path=String(input?.url??input).split(/[?#]/)[0]
    let name=path.split('/').pop()
    try{name=decodeURIComponent(name)}catch{}
    if(Object.hasOwn(files,name))return files[name]
    if(!name.includes('.')&&Object.hasOwn(files,name+'.json'))return files[name+'.json']
    return null
  }
  const unavailable=input=>{
    const path=String(input?.url??input).split(/[?#]/)[0].slice(0,180)
    parent.postMessage({decklyMissing:path},'*')
    return new TypeError('Deckly 离线资源不可用：'+path)
  }
  const original=window.fetch.bind(window)
  window.fetch=async(input,opts={})=>{
    const method=(opts.method||input?.method||'GET').toUpperCase()
    const endpoint=remote(input)
    if(endpoint){
      const request=input instanceof Request?input:endpoint
      return original(request,{...opts,mode:'cors',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})
    }
    const url=lookup(input)
    if(url&&method==='GET'){
      const signal=opts.signal||input?.signal
      if(signal?.aborted)throw signal.reason
      const response=await original(url,{signal})
      return response
    }
    throw unavailable(input)
  }
  const open=XMLHttpRequest.prototype.open
  XMLHttpRequest.prototype.open=function(method,url,...args){
    const endpoint=remote(url)
    if(endpoint)return open.call(this,method,endpoint,args[0]!==false)
    const local=String(method).toUpperCase()==='GET'&&lookup(url)
    if(!local)throw unavailable(url)
    return open.call(this,method,local,...args)
  }
}
function runtimeTags(fragment,origins){
  const meta=fragment.querySelector('style[data-dk-bundle]')
  const bundle=meta?decode(meta,'data-dk-bundle'):{}
  const files=bundle?.files
  const imports=Object.create(null),data=Object.create(null)
  const names=Object.keys(files||{}).filter(n=>/\.m?js$/i.test(n))
  const aliases=bundle?.aliases||{}
  const resolve=moduleResolver(aliases,new Set(names))
  for(const [name,code] of Object.entries(files||{})){
    if(typeof code!=='string')continue
    if(/\.m?js$/i.test(name)){
      imports['deckly/'+encodeURIComponent(name)]=dataUrl('text/javascript',rewriteModule(code,resolve,name))
    }else if(/\.(json|csv|tsv|txt)$/i.test(name)){
      const type={json:'application/json',csv:'text/csv',tsv:'text/tab-separated-values',txt:'text/plain'}[name.split('.').pop().toLowerCase()]
      data[name]=dataUrl(type+';charset=utf-8',code)
    }
  }
  const json=value=>JSON.stringify(value).replaceAll('<','\\u003c')
  const tags='<script data-player type="importmap">'+json({imports})+'</script>'+
    '<script data-player>('+offlineRuntime.toString()+')('+json(data)+','+json(origins)+','+json(aliases)+','+json(names)+','+moduleResolver.toString()+')</script>'
  return {tags,resolve}
}
