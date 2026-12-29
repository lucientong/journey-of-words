import { bounded, edgeStyle, yearIndex } from './model.js'

export function graph(root, {data,by,visible,active,start,end,hyp,color,choose,t,label}) {
  const view = document.createElement('div')
  view.className = 'plot'
  const nodes = [...visible.values()].filter(a => bounded(a.date))
  const lanes = [...new Set(data.attestations.map(a => a.senseId))]
    .filter(id => nodes.some(a => a.senseId === id))
  const offset = 154, rowHeight = 52
  const width = Math.max(620,root.clientWidth)
  const height = lanes.length*rowHeight + 38
  view.style.width=width+'px'
  view.style.height=height+'px'
  const x = year => offset + (width-offset-32)*(yearIndex(year)-yearIndex(start))/
    Math.max(1,yearIndex(data.last)-yearIndex(start))
  const y = id => lanes.indexOf(id)*rowHeight+58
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
  for (const year of data.years) {
    const left=x(year)
    if (left-prev<48 && year!==data.last || x(data.last)-left<48 && year!==data.last) continue
    const tick=put(document.createElement('span'),left,0)
    tick.className='tick'
    tick.textContent=year
    prev=left
  }
  const cursor=put(document.createElement('span'),x(end),26)
  cursor.className='cursor'
  for (const id of lanes) {
    const a=nodes.find(a=>a.senseId===id)
    const el=put(document.createElement('div'),0,y(id))
    el.className='lane'
    el.style.color=color(a)
    el.textContent = by.get(a.formId).language+'  ·  '+label(by.get(id).definition)
  }
  for (const c of data.continuities) {
    if (!bounded(c.date) || c.date.hi>end || c.date.lo<start || !c.anchors.every(id=>visible.has(id))) continue
    if (c.kind==='continued_use' && c.status==='documented') {
      const band=control(c,c.rationale,x(c.date.lo),y(c.senseId),'band')
      band.style.width=x(c.date.hi)-x(c.date.lo)+'px'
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
    path.setAttribute('d', 'M'+x1+' '+y1+' C'+mid+' '+y1+' '+mid+' '+(y1+(y2-y1)*.25)+' '+mid+' '+(y1+y2)/2+' S'+mid+' '+y2+' '+x2+' '+y2)
    path.setAttribute('class',style)
    svg.append(path)
    const button=control(e,e.rationale,mid,(y1+y2)/2,'edge '+style)
    button.textContent=style==='solid'?'→':'?'
    if (near) button.style.left=Math.max(x1,x2)+48+'px'
    if (style==='solid') button.style.rotate=Math.sign(y2-y1)*90+'deg'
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
  // Keep an explicitly selected node in view without scrolling the whole page.
  const current=view.querySelector('[aria-pressed=true]')
  if (current && root.clientWidth && (root.dataset.last!==active.id || !root.dataset.shown)) {
    const pad=18
    const left=current.offsetLeft-current.offsetWidth/2
    const right=left+current.offsetWidth
    if (left-pad<root.scrollLeft || right+pad>root.scrollLeft+root.clientWidth)
      root.scrollLeft=Math.max(0,current.offsetLeft-root.clientWidth/2)
    root.dataset.last=active.id
    root.dataset.shown='yes'
  }
  if (!root.clientWidth || !current) delete root.dataset.shown
}
