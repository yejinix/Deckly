// Serialized with the player. Keep the motion engine independent of editor state.
function createMotion(){
  const animations=new Set()
  const timers=new Set(), positionsByPage=new WeakMap()
  let previous
  function stop(){
    for(const animation of animations)animation.cancel()
    animations.clear()
    for(const timer of timers)clearTimeout(timer)
    timers.clear()
  }
  function play(el,from,to,duration){
    if(!el.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const animation=el.animate(Array.isArray(from)?from:[from,to],{duration,easing:'cubic-bezier(.2,.72,.28,1)'})
    animation.id='deckly'
    animations.add(animation)
    animation.onfinish=animation.oncancel=()=>animations.delete(animation)
  }
  function object(el,effect=el.dataset.dkFx,ms=Number(el.dataset.dkMs)||500){
    ms=Math.min(10000,Math.max(100,ms))
    const opacity=getComputedStyle(el).opacity
    const from={opacity:0},to={opacity}
    if(effect==='pulse')return play(el,[{scale:'1'},{scale:'1.13'},{scale:'1'}],null,ms)
    if(effect==='spin')return play(el,{rotate:'0deg'},{rotate:'360deg'},ms)
    if(effect==='out')return play(el,{opacity:1},{opacity:0},ms)
    if(effect==='zoom'){from.scale='.45';to.scale='1'}
    if(effect==='up'||effect==='left'||effect==='right'){
      const base=getComputedStyle(el).transform
      const delta={up:'translateY(90px)',left:'translateX(-140px)',right:'translateX(140px)'}[effect]
      from.transform=delta+(base==='none'?'':' '+base)
      to.transform=base
    }
    play(el,from,to,ms)
  }
  function positions(page){
    const items=new Map(),area=page.getBoundingClientRect()
    const k=area.width/1280||1
    for(const el of page.querySelectorAll('[data-id]')){
      const r=el.getBoundingClientRect()
      if(r.width&&r.height)items.set(el.dataset.id,{el,x:(r.x-area.x+r.width/2)/k,y:(r.y-area.y+r.height/2)/k,w:r.width/k,h:r.height/k})
    }
    return items
  }
  function capture(page){
    stop()
    previous=page?{...page.dataset,items:page.hasAttribute('data-auto-animate')?positions(page):null}:null
  }
  function enter(page,direction){
    const last=previous
    previous=null
    if(!direction)return
    if(!last&&!page.dataset.dkTransition)return
    const d=page.dataset,kind=d.dkFramework
    const auto=!d.dkTransition&&last?.items&&page.hasAttribute('data-auto-animate')
    if(auto){
      const duration=Math.max(0,Math.min(5000,1000*Number(d.autoAnimateDuration??1)))||0
      for(const [id,r] of positions(page)){
        const a=last.items.get(id)
        if(a)play(r.el,{translate:(a.x-r.x)+'px '+(a.y-r.y)+'px',scale:a.w/r.w+' '+a.h/r.h},{translate:'0px',scale:'1'},duration)
        else play(r.el,{opacity:0},{opacity:1},duration)
      }
      return
    }
    if(!kind&&!d.transition&&!d.dkTransition)return
    const raw=d.dkTransition||d.transition||page.closest('[data-effect]')?.dataset.effect||'slide'
    const type=raw.split(' ')[0].replace(/-(in|out)$/,'')
    if(type==='none')return
    const duration=Number(d.dkDuration)||(d.transitionSpeed==='fast'?240:d.transitionSpeed==='slow'?800:460)
    const from={opacity:0}
    if(kind==='impress'&&!d.dkTransition){
      const dx=(Number(d.x)||0)-(Number(last.x)||0)
      const dy=(Number(d.y)||0)-(Number(last.y)||0)
      from.translate=Math.max(-640,Math.min(640,dx))+'px '+Math.max(-360,Math.min(360,dy))+'px'
      from.rotate=((Number(d.rotateZ||d.rotate)||0)-(Number(last.rotateZ||last.rotate)||0))+'deg'
      from.scale=String(Math.min(4,Math.max(.25,(Number(d.scale)||1)/(Number(last.scale)||1))))
    }else if(type==='zoom')from.scale='.65'
    else if(['cube','flip','convex','concave','coverflow'].includes(type)){
      from.rotate='y '+direction*(type==='concave'?-65:65)+'deg'
      from.scale='.85'
    }else if(type!=='fade'){
      const vertical=type==='pushUp'||!d.dkTransition&&(page.closest('[data-stack]')||page.closest('.swiper-vertical'))
      from.translate=vertical?'0 '+direction*100+'%':direction*100+'% 0'
      if(type==='slide')from.opacity=.8
    }
    play(page,from,{opacity:1,translate:'0px',rotate:'0deg',scale:'1'},duration)
  }
  function timeline(page){
    const items=[]
    for(const el of page?.querySelectorAll('[data-dk-fx]')||[]){
      const d=el.dataset
      let list
      if(d.dkChain)try{list=JSON.parse(d.dkChain)}catch{}
      if(!Array.isArray(list)||!list.length)list=[{fx:d.dkFx,start:d.dkStart,ms:d.dkMs,order:d.dkOrder}]
      for(const item of list)if(typeof item?.fx==='string'){
        items.push({el,fx:item.fx,ms:Math.min(10000,Math.max(100,+item.ms||500)),
          start:['auto','with','after'].includes(item.start)?item.start:'click',order:+item.order||0})
      }
    }
    let clicks=0,step=0,delay=0
    const ends=new Map()
    return items.sort((a,b)=>a.order-b.order).map(item=>{
      if(item.start==='click'){step=++clicks;delay=0}
      if(item.start==='auto'){step=0;delay=0}
      if(item.start==='after')delay=ends.get(step)||0
      ends.set(step,Math.max(ends.get(step)||0,delay+item.ms))
      return {...item,step,delay}
    })
  }
  function display(page,index,animate,initial=false){
    const list=timeline(page),last=positionsByPage.get(page)
    if(!initial&&index===last)return Math.max(0,...list.map(x=>x.step))
    positionsByPage.set(page,index)
    const playing=animate&&(initial?index===0:index>last)
    if(animate&&!initial)stop()
    const groups=new Map()
    for(const item of list){
      if(!groups.has(item.el))groups.set(item.el,[])
      groups.get(item.el).push(item)
    }
    for(const [el,items] of groups){
      const visible=fx=>!['pulse','spin','out'].includes(fx)
      const state=fx=>{
        if(visible(fx))el.removeAttribute('data-dk-pending')
        if(visible(fx)||fx==='out')el.toggleAttribute('data-dk-out',fx==='out')
      }
      items.sort((a,b)=>a.step-b.step||a.delay-b.delay)
      el.toggleAttribute('data-dk-pending',index!==Infinity&&visible(items[0].fx))
      el.removeAttribute('data-dk-out')
      if(index===Infinity)continue
      for(const {step,delay,fx,ms} of items){
        if(step>index)break
        if(!playing||step!==index){state(fx);continue}
        const run=()=>{state(fx);object(el,fx,ms)}
        if(delay){
          const id=setTimeout(()=>{timers.delete(id);run()},delay)
          timers.add(id)
        }else run()
      }
    }
    return Math.max(0,...list.map(x=>x.step))
  }
  function automatic(page){display(page,positionsByPage.get(page),true,true)}
  return {capture,enter,stop,play,object,automatic,timeline,display}
}
