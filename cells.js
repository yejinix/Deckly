// Each grid slot references the actual cell covering it, including spanned slots.
// The grid is transient. Exported slides only need native rowspan and colspan.
function cellGrid(table){
  const rows=Array.from(table.rows),grid=rows.map(()=>[])
  for(const [y,row] of rows.entries()){
    let x=0
    for(const cell of row.cells){
      while(grid[y][x])x++
      const end=cell.rowSpan?y+cell.rowSpan:row.parentNode.rows.length-row.sectionRowIndex+y
      if(end>rows.length||x+cell.colSpan>500||end* (x+cell.colSpan)>100000)return null
      for(let j=y;j<end;j++){
        if(rows[j].parentNode!==row.parentNode)return null
        for(let i=x;i<x+cell.colSpan;i++){
          if(grid[j][i])return null
          grid[j][i]=cell
        }
      }
      x+=cell.colSpan
    }
  }
  const width=grid[0]?.length
  if(!width||grid.some(row=>row.length!==width||row.includes(undefined)))return null
  return grid
}
function cellBounds(grid,cells){
  const wanted=new Set(cells)
  let top=Infinity,left=Infinity,right=0,bottom=0
  grid.forEach((row,y)=>row.forEach((cell,x)=>{
    if(!wanted.has(cell))return
    top=Math.min(y,top);bottom=Math.max(y+1,bottom)
    left=Math.min(x,left);right=Math.max(x+1,right)
  }))
  return {top,left,right,bottom}
}
function region(grid,b){
  return grid.slice(b.top,b.bottom).map(row=>row.slice(b.left,b.right))
}
let cellAnchor
function selectCells(anchor,focus){
  const table=anchor.closest('table')
  if(focus.closest('table')!==table)return
  const grid=cellGrid(table)
  if(!grid){select(focus);return}
  // Expand the rectangle until no merged cell crosses its boundary.
  let cells=new Set([anchor,focus])
  while(true){
    const next=new Set(region(grid,cellBounds(grid,cells)).flat())
    if(cells.size===next.size){cells=next;break}
    cells=next
  }
  cells.delete(focus)
  setSelection([...cells,focus])
  cellAnchor=anchor
}
function beginCellSelection(e,cell){
  const anchor=e.shiftKey&&cellAnchor?.closest('table')===cell.closest('table')?cellAnchor:cell
  if(anchor===cell)select(cell)
  else selectCells(anchor,cell)
  cell.setPointerCapture(e.pointerId)
  drag={anchor,focus:cell}
}
function blankCell(template){
  const cell=template.ownerDocument.createElement(template.localName)
  cell.style.cssText=template.style.cssText
  cell.className=template.className
  return cell
}
function writeGrid(t,grid,target){
  if(!grid.length||!grid[0].length){
    t.remove();select(null);commit();return
  }
  const seen=new Set()
  grid.forEach((row,y)=>{
    const cells=[]
    row.forEach((cell,x)=>{
      if(seen.has(cell))return
      seen.add(cell)
      let w=1,h=1
      while(row[x+w]===cell)w++
      while(grid[y+h]?.[x]===cell)h++
      if(h===1)cell.removeAttribute('rowspan')
      else cell.rowSpan=h
      if(w===1)cell.removeAttribute('colspan')
      else cell.colSpan=w
      cells.push(cell)
    })
    t.rows[y].replaceChildren(...cells)
  })
  decorateTable(t)
  select(seen.has(target)?target:grid[0][0])
  commit()
}
function mergeCells(t,grid,b){
  const cells=new Set(region(grid,b).flat())
  if(cells.size!==selection.length||cells.size<2)return
  const first=grid[b.top][b.left]
  for(const c of cells){
    if(c===first||(!c.textContent.trim()&&!c.querySelector('img,svg,video')))continue
    if(first.textContent.trim()||first.querySelector('img,svg,video'))first.append(first.ownerDocument.createElement('br'))
    first.append(...c.childNodes)
  }
  for(let y=b.top;y<b.bottom;y++)grid[y].fill(first,b.left,b.right)
  writeGrid(t,grid,first)
}
// Introduce only the new boundaries needed by the split. Other cells span
// the extra slots, so they keep their contents and visual position.
function splitAxis(length,start,span,count){
  const cuts=new Set(Array.from({length:length+1},(_,i)=>i*count))
  for(let i=1;i<count;i++)cuts.add(start*count+i*span)
  const sorted=[...cuts].sort((a,b)=>a-b)
  return sorted.slice(0,-1).map((n,i)=>({
    index:Math.floor(n/count),part:Math.floor((n-start*count)/span),weight:(sorted[i+1]-n)/count
  }))
}
function openSplit(t,grid,cell,b){
  const w=b.right-b.left,h=b.bottom-b.top
  $('splitCols').value=w*h===1?2:w
  $('splitRows').value=h
  $('splitNote').textContent='内容保留在左上格，其他单元格留空。'
  $('splitForm').onsubmit=e=>{
    e.preventDefault()
    const cols=+$('splitCols').value,rows=+$('splitRows').value
    const xs=splitAxis(grid[0].length,b.left,w,cols),ys=splitAxis(grid.length,b.top,h,rows)
    if(cols*rows===1||xs.length>50||ys.length>100){
      $('splitNote').textContent='请至少拆为两格，拆分后整表最多 50 列、100 行。'
      return
    }
    const newCells=Array.from({length:rows},()=>Array.from({length:cols},()=>blankCell(cell)))
    newCells[0][0]=cell
    const result=ys.map(y=>xs.map(x=>grid[y.index][x.index]===cell?newCells[y.part][x.part]:grid[y.index][x.index]))
    const original=Array.from(t.rows),heights=original.map(row=>row.offsetHeight)
    ys.forEach(({index,weight},i)=>{
      const row=original[index]
      if(ys[i-1]?.index===index){
        const extra=row.ownerDocument.createElement('tr')
        extra.style.cssText=row.style.cssText
        if(index===0||row.hasAttribute('data-dk-header-part'))extra.setAttribute('data-dk-header-part','')
        row.parentElement.insertBefore(extra,original[index+1]?.parentNode===row.parentNode?original[index+1]:null)
      }
      if(weight<1)t.rows[i].style.height=heights[index]*weight+'px'
    })
    if(xs.length!==grid[0].length&&t.hasAttribute('data-dk-table')){
      const group=t.querySelector(':scope > colgroup')||t.ownerDocument.createElement('colgroup')
      const weights=Array.from(group.children,c=>parseFloat(c.style.width))
      group.replaceChildren(...xs.map(({index,weight})=>{
        const col=t.ownerDocument.createElement('col')
        col.style.width=weight*(weights[index]||100/grid[0].length)+'%'
        return col
      }))
      t.prepend(group)
    }
    $('splitDialog').close()
    writeGrid(t,result,cell)
  }
  $('splitDialog').showModal()
  $('splitCols').select()
}
$('cancelSplit').onclick=()=>$('splitDialog').close()

function editGridLine(t,grid,b,vertical,operation){
  const index=vertical?b.left:b.top,end=vertical?b.right:b.bottom
  const at=operation==='after'?end:index
  const count=operation==='delete'?end-index:0
  function change(line){
    if(count){line.splice(at,count);return}
    const before=line[at-1],after=line[at]
    line.splice(at,0,before===after?before:blankCell(line[index]))
  }
  if(vertical){
    grid.forEach(change)
    const group=t.querySelector(':scope > colgroup')
    if(t.hasAttribute('data-dk-table')&&group&&grid[0].length){
      const weights=Array.from(group.children,c=>parseFloat(c.style.width))
      if(count)weights.splice(at,count)
      else weights.splice(at,0,weights[index])
      const total=weights.reduce((sum,v)=>sum+v,0)
      group.replaceChildren(...weights.map(weight=>{
        const col=t.ownerDocument.createElement('col')
        col.style.width=weight/total*100+'%'
        return col
      }))
    }
  }else if(count){
    grid.splice(at,count)
    for(let n=0;n<count;n++)t.deleteRow(at)
  }else{
    const source=t.rows[operation==='after'?end-1:index]
    const row=source.parentNode.insertRow(source.sectionRowIndex+(operation==='after'?1:0))
    if(at>0&&t.rows[at+1]?.hasAttribute('data-dk-header-part'))row.setAttribute('data-dk-header-part','')
    if(at===0)for(const part of t.querySelectorAll('tr[data-dk-header-part]'))part.removeAttribute('data-dk-header-part')
    const inserted=grid[index].map((cell,x)=>grid[at-1]?.[x]===grid[at]?.[x]?grid[at][x]:blankCell(cell))
    grid.splice(at,0,inserted)
  }
  const y=Math.min(grid.length-1,vertical?b.top:at)
  const x=Math.min((grid[0]?.length||0)-1,vertical?at:b.left)
  writeGrid(t,grid,grid[y]?.[x])
}
