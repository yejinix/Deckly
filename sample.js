// A self-contained demo with procedurally drawn waves.
function sea() {
  let lines = ''
  for(let j=0;j<62;j++){
    let path=''
    for(let x=0;x<=1280;x+=8){
      const y=410+j*6+86*Math.sin(x/236+j*.031)+34*Math.sin(x/113-j*.05)
      path+=(x?'L':'M')+x+' '+Math.round(y)
    }
    lines+='<path d="'+path+'V740H0Z" fill="#293bba" stroke="#f9f6ee" stroke-width="1.6"/>'
  }
  return '<svg viewBox="0 0 1280 720" style="position:absolute;inset:0"><circle cx="985" cy="274" r="117" fill="#ff754d"/>'+lines+'</svg>'
}
const sample = `<style>
.slide{background:#faf7ed;color:#202fab;font:24px Arial,"Microsoft YaHei",sans-serif;padding:65px 78px}
.slide>*{position:relative}
h1{font-size:116px;letter-spacing:5px;margin:86px 0 12px}
h2{font-size:72px;margin:64px 0 24px}
small{font:bold 19px Arial;letter-spacing:4px}
footer{position:absolute!important;bottom:50px;left:80px;font:20px Arial;letter-spacing:3px}
</style>
<section class="slide">${sea()}
<small>FIELD NOTES　 /　 01</small>
<h1 style="width:720px">潮汐之间</h1>
<div style="width:630px;letter-spacing:6px">一场关于海洋与时间的视觉探索</div>
<footer style="color:white">OCEAN STUDIES　　 —　　 2026</footer>
</section>
<section class="slide" style="background:#2538b5;color:#faf7ed">
<small>02　 /　 RHYTHM</small>
<div style="position:absolute;right:100px;top:128px;border:2px solid;border-radius:50%;width:460px;height:460px"></div>
<div style="position:absolute;right:190px;top:218px;border-radius:50%;width:280px;height:280px;background:#ff754d"></div>
<h2 style="width:600px;margin-top:170px">海的节律</h2>
<p style="width:560px;line-height:2">沿着岸边走一段，记下浪花抵达的位置。<br>几小时后，海岸线已悄然移动。</p>
</section>
<section class="slide"><small>03　 /　 OBSERVATION</small><h2>观察一片海</h2>
${['潮位','波纹','光线'].map((s,i)=>`<div style="border-top:2px solid;padding:34px 0;font-size:36px">0${i+1}　　　 ${s}　　　　　　　 ${['Water level','Ripples','Sunlight'][i]}</div>`).join('')}
</section>
<section class="slide" style="background:#ff815e"><small>04　 /　 END</small><h1 style="margin-top:175px;text-align:center">谢谢观看</h1><footer>OCEAN STUDIES</footer></section>`
