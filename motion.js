// Serialized with the player. Keep the motion engine independent of editor state.
function createMotion(){
  const animations=new Set()
  let previous
  function stop(){
    for(const animation of animations)animation.cancel()
    animations.clear()
  }
  function play(el,from,to,duration){
    if(!el.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const animation=el.animate(Array.isArray(from)?from:[from,to],{duration,easing:'cubic-bezier(.2,.72,.28,1)'})
    animation.id='deckly'
    animations.add(animation)
    animation.onfinish=animation.oncancel=()=>animations.delete(animation)
  }
  function object(el){
    const effect=el.dataset.dkFx
    const ms=Math.min(10000,Math.max(100,Number(el.dataset.dkMs)||500))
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
  function automatic(page){
    for(const el of page.querySelectorAll('[data-dk-fx][data-dk-start="auto"]'))object(el)
  }
  return {capture,enter,stop,play,object,automatic}
}
