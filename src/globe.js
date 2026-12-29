import { renderer, project } from './sphere.js'
import { point, geographicEdge } from './model.js'

const rad = Math.PI / 180
const clamp = (x,min,max) => Math.max(min,Math.min(max,x))
const wrap = x => Math.atan2(Math.sin(x),Math.cos(x))
const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')

// Normalized chord interpolation follows the minor great-circle arc.
// Opposite points have no unique shortest path.
export function route(a,b) {
  const vector=({lon,lat})=>[Math.cos(lat*rad)*Math.cos(lon*rad),
    Math.cos(lat*rad)*Math.sin(lon*rad),Math.sin(lat*rad)]
  const u=vector(a),v=vector(b)
  if (Math.hypot(...u.map((n,i)=>n+v[i]))<1e-6) return []
  return Array.from({length:49},(_,i)=>{
    const [x,y,z]=u.map((n,j)=>n+(v[j]-n)*i/48)
    return {lon:Math.atan2(y,x)/rad,lat:Math.atan2(z,Math.hypot(x,y))/rad}
  })
}

export function globe(root, choose) {
  const canvas = root.querySelector('canvas')
  const flat = root.querySelector('img')
  const pins = root.querySelector('.pins')
  const arc = root.querySelector('.arcs')
  let lon = 75*rad, lat = 25*rad, zoom = 1, draw, focus, drag, frame
  let markers = [], routes = [], selected

  function paint() {
    const w = root.clientWidth, h = root.clientHeight
    if (!w || !h) return
    const r = Math.min(w*.45,h*.45)*zoom
    draw?.(w,h,r,lon,lat)
    const scale = Math.min(w*.94,h*1.84)
    function location({lon:x,lat:y}) {
      if (!draw) return [w/2+scale*x/360,h/2-scale*y/360,1]
      const [a,b,z] = project(x*rad,y*rad,lon,lat)
      return [w/2+r*a,h/2+r*b,z]
    }
    for (const {place,button} of markers) {
      const [x,y,z] = location(place)
      button.hidden = z <= 0 || x < 0 || x > w || y < 0 || y > h
      button.style.left = x+'px'
      button.style.top = y+'px'
      button.classList.toggle('west', x > w*.68)
    }
    arc.replaceChildren()
    for (const path of routes) {
      const pts=path.map(location)
      if (!pts.length || pts.some(([x,y,z],i)=>z<=0 || x<0 || y<0 || x>w || y>h ||
        !draw && i>0 && Math.abs(x-pts[i-1][0])>scale/2)) continue
      const curve=document.createElementNS(arc.namespaceURI,'path')
      const [x,y]=pts[24], [u,v]=pts[25]
      const angle=Math.atan2(v-y,u-x)
      const wing=turn=>[x-8*Math.cos(angle+turn),y-8*Math.sin(angle+turn)].join(' ')
      const arrow=' M'+wing(-.55)+' L'+x+' '+y+' L'+wing(.55)
      curve.setAttribute('d','M'+pts.map(([a,b])=>a+' '+b).join(' L')+arrow)
      arc.append(curve)
    }
  }

  function move(x,y,scale) {
    cancelAnimationFrame(frame)
    lon = wrap(x)
    lat = clamp(y,-Math.PI/2,Math.PI/2)
    zoom = clamp(scale,.72,2.4)
    paint()
  }
  function center(animate = false) {
    const x = (focus?.lon ?? 75)*rad, y = (focus?.lat ?? 25)*rad
    if (!animate || reduced.matches || !draw) return move(x,y,1)
    const a=lon, b=lat, delta=wrap(x-a), start=performance.now()
    cancelAnimationFrame(frame)
    function step(time) {
      const t = 1-(1-clamp((time-start)/540,0,1))**3
      lon=wrap(a+delta*t)
      lat=b+(y-b)*t
      paint()
      if (t<1) frame=requestAnimationFrame(step)
    }
    frame=requestAnimationFrame(step)
  }
  function fallback() {
    draw = null
    root.dataset.mode = flat.naturalWidth ? 'flat' : 'text'
    paint()
  }
  canvas.addEventListener('webglcontextlost',fallback)
  flat.decode().then(() => {
    draw = renderer(canvas,flat)
    if (!draw) return fallback()
    root.dataset.mode='globe'
    paint()
  }).catch(fallback)
  new ResizeObserver(paint).observe(root)
  root.querySelector('[data-action="reset"]').onclick=()=>center()
  for (const [name,factor] of [['plus',1.2],['minus',1/1.2]]) {
    root.querySelector('[data-action="'+name+'"]').onclick=()=>move(lon,lat,zoom*factor)
  }
  canvas.onkeydown = e => {
    const delta = {ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key]
    if (delta) move(lon+delta[0]*.16,lat+delta[1]*.16,zoom)
    else if (e.key === 'Home') center()
    else return
    e.preventDefault()
  }
  canvas.onpointerdown = e => {
    if (!e.isPrimary) return
    cancelAnimationFrame(frame)
    canvas.setPointerCapture(e.pointerId)
    drag = {x:e.clientX,y:e.clientY,lon,lat,id:e.pointerId}
  }
  canvas.onpointermove = e => {
    if (drag?.id !== e.pointerId) return
    const speed = 2.5/Math.min(root.clientWidth,root.clientHeight)/zoom
    move(drag.lon+(drag.x-e.clientX)*speed,drag.lat+(e.clientY-drag.y)*speed,zoom)
  }
  canvas.onlostpointercapture = () => { drag=null }
  return (active, visible, edges, color, end, start) => {
    const groups = new Map()
    for (const item of visible.values()) {
      if (!point(item.place)) continue
      const key = [item.place.lon,item.place.lat].join()
      if (!groups.has(key)) groups.set(key,[])
      groups.get(key).push(item)
    }
    markers = Array.from(groups.values(),items => {
      const index = items.indexOf(active)
      const current = items[Math.max(index,0)]
      const button = document.createElement('button')
      button.className='pin '+current.place.role
      const next = items[(index+1)%items.length]
      button.setAttribute('aria-label',next.place.label+' · '+next.date.label+' · '+next.id)
      button.setAttribute('aria-pressed', String(index>=0))
      button.style.setProperty('--tone',color(current))
      const label = document.createElement('span')
      label.textContent=current.place.label+(items.length>1?' ×'+items.length:'')
      button.append(label)
      button.onclick = () => { choose(next.id); pins.querySelector('[aria-pressed=true]')?.focus({preventScroll:true}) }
      return {place:current.place,button}
    })
    pins.replaceChildren(...markers.map(m=>m.button))
    routes = edges.filter(e => geographicEdge(e,visible,end,start))
      .map(e => route(visible.get(e.from).place,visible.get(e.to).place))
    if (selected !== active || !active) {
      focus = point(active?.place) ? active.place : null
      if (focus) center(!!selected)
      else paint()
      selected=active
    } else paint()
  }
}
