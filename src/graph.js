import { bounded, edgeStyle, yearIndex } from './model.js'

export function graph(root, {data,by,visible,active,start,end,hyp,color,choose,t,label,follow}) {
  const view = document.createElement('div')
  view.className = 'plot'
  const nodes = [...visible.values()].filter(a => bounded(a.date))
  const first=new Map()
  for (const a of nodes) if (!first.has(a.senseId)) first.set(a.senseId,a)
  const lanes = [...new Set(data.attestations.map(a => a.senseId))].filter(id=>first.has(id))
  const rows = new Map(lanes.map((id,i)=>[id,i]))
  const narrow=root.clientWidth<650
  const offset=narrow?110:154, rowHeight=52
  // Leave a relation target between successive visits to the same lane.
  // The list remains the complete alternative for coincident records.
  const counts=new Map()
  for (const a of nodes) counts.set(a.senseId,(counts.get(a.senseId)??0)+1)
  const denseWidth=Math.min(8000,offset+32+Math.max(...counts.values(),0)*104)
  const width=Math.max(narrow?600:650,root.clientWidth,denseWidth)
  const height = lanes.length*rowHeight + 38
  view.style.width=width+'px'
  view.style.height=height+'px'
  const x = year => offset + (width-offset-32)*(yearIndex(year)-yearIndex(start))/
    Math.max(1,yearIndex(data.last)-yearIndex(start))
  const y = id => rows.get(id)*rowHeight+58
  function put(el,left,top) {
    el.style.left = left+'px'
    el.style.top = top+'px'
    view.append(el)
    return el
  }
  function control(item,name,left,top,cls) {
    const el=document.createElement('button')
    el.className=cls
    el.dataset.id=item.id
    el.setAttribute('aria-label',name)
    el.title=name
    el.setAttribute('aria-pressed',String(item===active))
    el.onclick=()=>choose(item.id)
    return put(el,left,top)
  }
  let prev = -Infinity
  for (const year of [...new Set([...data.years,end])].sort((a,b)=>a-b)) {
    const left=x(year)
    if (year!==end && (left-prev<48 || Math.abs(x(end)-left)<48)) continue
    const tick=put(document.createElement('span'),left,0)
    tick.className=year===end?'tick now':'tick'
    tick.textContent=year
    prev=left
  }
  const cursor=put(document.createElement('span'),x(end),26)
  cursor.className='cursor'
  for (const id of lanes) {
    const a=first.get(id)
    const el=put(document.createElement('div'),0,y(id))
    el.className='lane'
    el.style.color=color(a)
    el.title=label(by.get(id).definition)
    el.textContent = by.get(a.formId).language+(narrow?'\n':'  ·  ')+label(by.get(id).definition)
    if (narrow) el.classList.add('compact')
  }
  for (const c of data.continuities) {
    if (!bounded(c.date) || c.date.hi>end || c.date.lo<start ||
        !c.anchors.every(id=>visible.has(id) && visible.get(id).date.hi<=end)) continue
    if (c.kind==='continued_use' && c.status==='documented') {
      // The endpoint buttons own the first and last 22px of the span.
      const left=x(c.date.lo), right=x(c.date.hi)
      const band=control(c,c.rationale,(left+right)/2,y(c.senseId),'band')
      band.style.width=right-left-44+'px'
      band.style.setProperty('--tone',color(c))
    } else if (c.kind==='evidence_gap') {
      const gap=control(c,c.rationale,(x(c.date.lo)+x(c.date.hi))/2,y(c.senseId),'gap')
      gap.textContent=t('[ 证据空白 ]','[ Gap ]')
    }
  }
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg')
  svg.setAttribute('aria-hidden','true')
  view.append(svg)
  for (const e of data.relations) {
    const style=edgeStyle(e,visible,hyp,end,start)
    if (!style) continue
    const a=visible.get(e.from), b=visible.get(e.to)
    const x1=x(a.date.lo), y1=y(a.senseId), x2=x(b.date.lo), y2=y(b.senseId)
    // Keep the crossing clear of intermediate attestations.
    const near = Math.abs(y1-y2)<rowHeight*1.5
    const mid = near ? (x1+x2)/2 : x1+(x2-x1)*.74
    const path=document.createElementNS(ns,'path')
    // Attach the relation control to its source lane. Crossings are never targets.
    const handle=near ? Math.max(x1,x2)+48 : x1+(mid-x1)*.55
    const d=near
      ? `M${x1} ${y1} C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`
      : `M${x1} ${y1} H${handle} Q${mid} ${y1} ${mid} ${(y1+y2)/2} T${x2} ${y2}`
    path.setAttribute('d',d)
    path.setAttribute('class',style)
    svg.append(path)
    const button=control(e,e.rationale,handle,y1,'edge '+style)
    button.textContent=style==='solid'?'→':'?'
    if (style==='solid' && x2<x1) button.textContent='←'
  }
  for (const a of nodes) {
    const form=by.get(a.formId)
    const el=control(a,a.date.label+' · '+form.text+' · '+label(by.get(a.senseId).definition),
      x(a.date.lo),y(a.senseId),'node')
    el.style.setProperty('--tone',color(a))
    el.style.setProperty('--range',x(a.date.hi)-x(a.date.lo)+'px')
    el.textContent=['◆','●','▲','■','✦'][data.senses.findIndex(s=>s.id===a.senseId)%5]
    if (a.date.hi>end) el.textContent='?'
  }
  root.replaceChildren(view)
  // Follow time only for an explicit time command. Other renders preserve manual scrolling.
  const current=view.querySelector('[aria-pressed=true]')
  const span=root.clientWidth
  const changed=root.dataset.last!==active?.id || !root.dataset.shown
  root.dataset.last=active?.id || ''
  if (!span) { delete root.dataset.shown; return }
  root.dataset.shown='yes'
  const clock=follow==='time' || follow==='tour'
  const target=current && (follow==='tour' || (!clock && changed))
  if (!target && !clock) return
  let left=x(end)-28, right=x(end)+28
  if (target) {
    const half=current.offsetWidth/2+6
    const a=current.offsetLeft-half, b=current.offsetLeft+half
    if (clock && Math.max(right,b)-Math.min(left,a)<=span) {
      left=Math.min(left,a)
      right=Math.max(right,b)
    } else { left=a; right=b }
  }
  if (left<root.scrollLeft) root.scrollLeft=left
  else if (right>root.scrollLeft+span) root.scrollLeft=right-span
}
