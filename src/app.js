import { indexOf, bounded, point, timeState, sourceURL, tables } from './model.js'
import { globe } from './globe.js'
import { graph } from './graph.js'
import { card, el } from './cards.js'

const $ = selector => document.querySelector(selector)
const all = selector => [...document.querySelectorAll(selector)]
const langText = all('[data-en]').map(e=>[e,e.textContent])
const dialog = $('dialog')
const palette = ['#90dce0','#c6acff','#ffc097','#9edaaf','#efa8bd']
const demoTour = [
  [120,'a.2','同形的两条用例，能说明它们之间有联系吗？','Two matching forms. What links them?'],
  [150,'a.3','新义出现时，旧义还有用例吗？','Does the earlier sense persist?'],
  [175,'a.5','哪一条关系还只是假说？','Which link is a hypothesis?'],
  [240,'k.2','记录的空白能说明用法消失吗？','Does a gap prove that a sense disappeared?'],
  [250,'a.7','两种解读各自有什么依据？','What supports each interpretation?']
]

async function init() {
  const response = await fetch('./atlas.json')
  if (!response.ok) throw Error('Exhibit unavailable')
  const data = await response.json()
  if (data.mode!=='synthetic' || data.datasetVersion!=='synthetic-atlas-01' || data.schemaVersion!=='1.0.0')
    throw Error('Package mismatch')
  const by=indexOf(data)
  // Reject mismatched files before any data reaches the interactive UI.
  if (data.concepts.length!==1 || by.size!==tables.reduce((n,k)=>n+data[k].length,0) ||
      [...by.values()].some(x=>x.review!=='reviewed') ||
      data.sources.some(s=>!['link_only','excerpt'].includes(s.rights) || (s.url!==null && !sourceURL(s.url))) ||
      data.evidence.some(e=>!by.get(e.sourceId)?.rights || (by.get(e.sourceId).rights==='link_only' && (e.original || e.translation))))
    throw Error('Unreviewed or inconsistent exhibit')
  const colors=new Map(data.senses.map((s,i)=>[s.id,palette[i%palette.length]]))
  const color=a=>colors.get(a.senseId)??'var(--muted)'
  const tour=demoTour.every(([,id])=>by.has(id)) ? demoTour : []
  $('#tour').hidden=!tour.length
  const initial=tour.length?'a.3':(data.attestations[0]??data.evidence[0]).id
  const concept=data.concepts[0]
  const background=data.evidence.filter(e=>e.kind==='context')
  const dated=data.attestations.filter(a=>bounded(a.date))
  const timeline=dated.length?dated:background.filter(e=>bounded(e.date))
  data.years=[...new Set(timeline.flatMap(a=>[a.date.lo,a.date.hi]))].sort((a,b)=>a-b)
  const hasTime=data.years.length>0
  const start=data.years[0]??-Infinity
  const last=data.last=data.years.at(-1)??Infinity
  const contextOnly=!data.attestations.length && background.length===data.evidence.length
  const params=new URLSearchParams(location.hash.slice(1))
  const valid=!params.size || (params.get('v')===data.datasetVersion && params.get('c')===concept.id)
  let en=params.get('lang')==='en'
  let end=valid && params.has('t') ? Number(params.get('t')) : last
  const initialView=dated.length?'branch':'list'
  let view=valid && ['earth','list','branch'].includes(params.get('view')) ? params.get('view') : initialView
  let selected=valid ? (params.get('sel') ?? initial) : ''
  let evidenceId=valid ? params.get('e') : null
  let sourceId=valid ? params.get('src') : null
  let pinned=valid ? by.get(params.get('pin')) : null
  if (!data.attestations.includes(pinned)) pinned=null
  let invalid=!valid || new Set(params.keys()).size!==params.size ||
    ((params.has('e') || params.has('src')) && !params.get('sel')) ||
    (params.has('t') && (!hasTime || !Number.isSafeInteger(end) || !end || end<start || end>last))
  if (invalid) { end=last; selected=''; pinned=null }
  let historyStack=[], timer, step=-1, shareURL
  const jumps=all('a[data-focus]')
  const t=(zh,eng)=>en?eng:zh
  const locale=()=>en?'en':'zh'
  const label=obj=>obj[locale()] ?? Object.values(obj)[0]+' · '+t('暂无译文','Translation unavailable')
  const earth=globe($('#earth'),choose)
  const year=$('#time')
  // A continuous slider cannot contain the historical year zero.
  const sliderValue=y=>y<0?y+1:y
  if (hasTime) {
    year.min=sliderValue(start)
    year.max=sliderValue(last)
  }
  year.disabled=data.years.length<2
  $('#play').disabled=year.disabled
  $('#hyp').checked=valid && params.get('hyp')==='1'
  $('#search').value=valid ? params.get('q') || '' : ''
  const listItems=[...dated,...background]
  const evidenceLabel=e=>by.get(e.sourceId).title+' · '+e.locator
  const description=a=>[a.date?.label??t('未定年','Undated'),a.place?.label || t('未定位','Unlocated'),
    a.kind?t('背景','Context')+' · '+evidenceLabel(a):
    by.get(a.formId).text+' · '+by.get(a.formId).language+' · '+label(by.get(a.senseId).definition)].join('   /   ')
  const searchIndex=new Map([...data.attestations,...data.evidence].map(a=>{
    const form=by.get(a.formId), sense=by.get(a.senseId)
    const sources=[...(a.support??[a.id]),...(a.counter??[])].flatMap(id=>{
      const ev=by.get(id)
      return [ev.id,ev.sourceId,evidenceLabel(ev)]
    })
    const fields=[a.id,...Object.values(concept.labels),form?.text,form?.language,a.language,
      a.place?.label,...Object.values(sense?.definition || {}),...sources]
    return [a.id,fields.filter(Boolean).map(x=>x.normalize().toLowerCase())]
  }))

  function stop() {
    clearInterval(timer)
    timer=null
    $('#play').textContent=t('播放','Play')
  }
  function choose(id) {
    stop()
    step=-1
    if (selected && id!==selected) historyStack.push(selected)
    const focus=document.activeElement
    const holder=focus.closest('#records,#graph,#undated,#evidence-list')
    if (dialog.open) dialog.close()
    selected=id
    evidenceId=sourceId=null
    render()
    if (holder) holder.querySelector('[data-id="'+id+'"]')?.focus({preventScroll:true})
    else if (!focus.isConnected && !focus.closest('.pin')) $('#card').focus({preventScroll:true})
  }
  function setView(name) {
    stop()
    view=name
    render()
  }
  function localize() {
    document.documentElement.lang=t('zh-CN','en')
    document.title=t('词语的旅行 · 虚构演示','The Journey of Words · Synthetic demo')
    for (const [e,zh] of langText) e.textContent=t(zh,e.dataset.en)
    $('#lang').textContent=t('EN','中文')
    $('#search').placeholder=t('查词形、语言、文献…','Form, language, source…')
    for (const [selector,zh,eng] of [
      ['#search','查词形、语言、文献','Form, language, source'],['#prev','上一时点','Previous date'],
      ['#next','下一时点','Next date'],['#time','截至年份','Through year'],
      ['canvas','拖动或方向键旋转，Home 复位','Drag or arrow keys to rotate. Home to reset.'],
      ['[data-action=plus]','放大','Zoom in'],['[data-action=minus]','缩小','Zoom out'],
      ['[data-action=reset]','复位','Reset globe']
    ]) $(selector).setAttribute('aria-label',t(zh,eng))
  }
  function render(follow='selection') {
    const q=$('#search').value.trim().normalize().toLowerCase()
    const hyp=$('#hyp').checked
    const filter=a=>!q || searchIndex.get(a.id)?.some(x=>x.includes(q))
    const evidenceList=data.evidence.filter(e=>filter(e) && timeState(e.date,start,end)!=='outside')
    const matches=listItems.filter(a=>filter(a) && timeState(a.date,start,end)!=='outside')
    const uncertain=data.attestations.filter(a=>!bounded(a.date) && filter(a))
    const visible=new Map(matches.filter(a=>a.formId).map(a=>[a.id,a]))
    const active=by.get(selected)
    const included=x=>matches.includes(x) || uncertain.includes(x) || evidenceList.includes(x) || (data.relations.includes(x) || data.continuities.includes(x)) &&
      timeState(x.date,start,end)==='inside' && (x.anchors || [x.from,x.to]).every(id=>visible.has(id))
    if (selected && (!active || !included(active))) { selected=''; invalid=true }
    if (evidenceId!==null || sourceId!==null) {
      const refs=active?.sourceId?[active.id]:[...(active?.support??[]),...(active?.counter??[]),...(active?.geographicSupport??[])]
      if (!selected || !refs.includes(evidenceId) || by.get(evidenceId)?.sourceId!==sourceId) {
        selected=''
        invalid=true
        evidenceId=sourceId=null
      }
    }
    const record=selected ? active : null
    const ctx={by,data,t,label,color,choose,visible,active:record,start,end,hyp,follow,filter,evidenceId,locale:locale(),
      showEvidence:(id,source)=>{
        stop()
        evidenceId=id
        sourceId=source
        render()
        $('#card details[open] summary')?.focus()
      }
    }
    $('#notice').textContent=!matches.length && !uncertain.length && !evidenceList.length ? t('无匹配用例，请重置。','No matches. Reset filters.') :
      invalid ? t('版本或选择不在当前范围。','Version or selection outside this view.') :
      !record ? t('请选择一条记录。','Select a record.') :
      contextOnly ? t('仅收录背景，暂无用例','Context only. No attestations yet.') : ''
    invalid=false
    $('#title').textContent=label(concept.labels)
    $('#coverage').textContent=[new Set(data.forms.map(f=>f.language)).size+t(' 种语言',' languages'),
      hasTime?(start===last?String(last):start+'–'+last):t('未定年','Undated'), data.attestations.filter(a=>!point(a.place)).length+t(' 条未定位',' unlocated')].join('   ·   ')
    $('#atlas').dataset.view=view
    for (const e of all('[data-view]')) e.setAttribute('aria-pressed',String(view===e.dataset.view))
    $('#list').textContent=view==='list'?t('分支','Branches'):t('列表','List')
    const place=uncertain.includes(record)?null:record?.place
    $('#location').textContent=uncertain.includes(record)?t('年代待定','Date uncertain'):place?.label || (record && !record.kind ? t('未定位','Unlocated') : label(concept.labels))
    $('#coords').textContent=point(place) ? Math.abs(place.lat)+'°'+(place.lat<0?'S':'N')+'  '+Math.abs(place.lon)+'°'+(place.lon<0?'W':'E') : ''
    const located=matches.some(a=>a.formId && point(a.place))
    $('#map-note').textContent=t('现代海岸示意','Modern coastlines')
    if (!located) $('#coords').textContent=t('无可定位用例','No mapped attestations')
    if (hasTime) year.value=sliderValue(end)
    $('#year').value=hasTime?end:t('未定年','Undated')
    year.setAttribute('aria-valuetext',$('#year').value)
    $('#prev').disabled=!hasTime || end<=start
    $('#next').disabled=!hasTime || end>=last
    historyStack=historyStack.filter(id=>included(by.get(id)))
    $('#back').disabled=!historyStack.length
    $('#play').textContent=timer?t('暂停','Pause'):t('播放','Play')
    $('#tour').textContent=step<0?t('导览','Tour'):step===tour.length-1?t('结束','Finish'):t('下一站','Next stop')
    $('#question').textContent=step<0?'':tour[step][en?3:2]
    earth(uncertain.includes(record)?null:record,visible,data.relations,color,end,start)
    if (dated.length && visible.size) graph($('#graph'),ctx)
    else $('#graph').replaceChildren(el('p',t('当前没有可绘制的定年用例','No dated attestations to plot'),'meta'))
    $('#legend').hidden=!visible.size
    $('#evidence-count').textContent=t('证据目录','Evidence index')+' · '+evidenceList.length
    const directory=$('#evidence-list')
    directory.replaceChildren()
    for (const ev of evidenceList) {
      const btn=el('button',evidenceLabel(ev),'row')
      btn.dataset.id=ev.id
      btn.setAttribute('aria-pressed',String(record===ev))
      btn.onclick=()=>choose(ev.id)
      directory.append(btn)
    }
    for (const id of ['records','place-list','undated']) {
      const root=$('#'+id)
      root.replaceChildren()
      const rows=id==='undated'?uncertain:[...matches,...uncertain]
      if (id==='undated' && rows.length) {
        const summary=el('summary',t('未定年与开放区间','Undated and open dates')+' · '+rows.length)
        const details=el('details')
        details.open=uncertain.includes(record)
        details.append(summary)
        root.append(details)
      }
      for (const a of rows) {
        const btn=el('button',description(a),'row')
        btn.dataset.id=a.id
        btn.style.setProperty('--tone',color(a))
        btn.setAttribute('aria-pressed',String(a===record))
        btn.onclick=()=>choose(a.id)
        const list=root.querySelector('details') || root
        list.append(btn)
      }
      if (!rows.length && id!=='undated') root.append(el('p',t('暂无记录','No records')))
    }
    card($('#card'),record,ctx)
    $('#pin').hidden=!pinned && !data.attestations.includes(record)
    $('#pin').textContent=pinned?t('移除对照','Remove comparison'):t('加入对照','Compare')
    card($('#compare'),pinned,ctx,true)
    if (pinned) $('#compare').prepend(el('h4',pinned===record?t('选择另一条用例对照','Select another record to compare'):t('对照 · 虚构演示','Comparison · Synthetic demo')))
    const state=new URLSearchParams({v:data.datasetVersion,c:concept.id,sel:selected,lang:locale(),view})
    if (hasTime) state.set('t',end)
    if (evidenceId) { state.set('e',evidenceId); state.set('src',sourceId) }
    if (hyp) state.set('hyp','1')
    if (pinned) state.set('pin',pinned.id)
    if (q) state.set('q',q)
    shareURL=new URL('#'+state,location.href).href
    history.replaceState(null,'',shareURL)
    // Native navigation and Copy Link Address read href without firing click.
    for (const link of jumps) link.href=shareURL
  }
  function manual() { stop(); step=-1; render() }
  function advance(dir) {
    const values=dir>0 ? data.years : [...data.years].reverse()
    end=values.find(y=>(y-end)*dir>0) ?? end
    if (timer && end===last) stop()
    render('time')
  }
  $('#prev').onclick=()=>{stop();step=-1;advance(-1)}
  $('#next').onclick=()=>{stop();step=-1;advance(1)}
  const fromSlider=()=>Number(year.value)-(Number(year.value)<=0?1:0)
  year.oninput=()=>{stop();$('#year').value=fromSlider()}
  year.onchange=()=>{stop();step=-1;end=fromSlider();render('time')}
  $('#play').onclick=()=>{
    if (timer) return stop()
    step=-1
    if (end===last) end=start
    timer=setInterval(()=>advance(1),2400)
    render('time')
  }
  $('#tour').onclick=()=>{
    stop()
    step++
    if (step===tour.length) { step=-1; render(); return }
    evidenceId=sourceId=null
    ;[end,selected]=tour[step]
    $('#search').value=''
    $('#hyp').checked=false
    view='branch'
    render('tour')
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden) stop()})
  $('#lang').onclick=()=>{stop(); en=!en; localize(); render()}
  $('#search').oninput=manual
  $('#hyp').onchange=manual
  $('#clear').onclick=()=>{
    $('#search').value=''
    $('#hyp').checked=false
    evidenceId=sourceId=null
    end=last; selected=initial; pinned=null; historyStack=[]; view=initialView
    manual()
  }
  $('#places').onclick=()=>{stop();dialog.showModal()}
  $('#close').onclick=()=>dialog.close()
  $('#back').onclick=()=>{evidenceId=sourceId=null;selected=historyStack.pop();manual()}
  $('#pin').onclick=()=>{pinned=pinned?null:by.get(selected);manual()}
  for (const link of jumps) link.onclick=event=>{
    if (event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    stop()
    const target=document.getElementById(link.dataset.focus)
    target.focus({preventScroll:true})
    target.scrollIntoView({block:'start',behavior:'instant'})
  }
  $('#copy').onclick=async()=>{
    stop()
    try {
      await navigator.clipboard.writeText(shareURL)
      $('#notice').textContent=t('链接已复制','Link copied')
    } catch { $('#notice').textContent=t('请复制地址栏链接','Copy the URL from the address bar') }
  }
  for (const e of all('[data-view]')) e.onclick=()=>setView(e.dataset.view)
  $('#list').onclick=()=>setView(view==='list'?'branch':'list')
  $('#graph').onkeydown=e=>{
    const nodes=all('.node')
    const current=nodes.indexOf(e.target)
    if (current<0) return
    const order=['ArrowRight','ArrowDown'].includes(e.key)?1:['ArrowLeft','ArrowUp'].includes(e.key)?-1:0
    if (!order && !['Home','End'].includes(e.key)) return
    e.preventDefault()
    nodes[e.key==='Home'?0:e.key==='End'?nodes.length-1:(current+order+nodes.length)%nodes.length].focus()
  }
  localize()
  $('main').hidden=false
  render()
  $('#loading').hidden=true
  window.addEventListener('resize',()=>{
    delete $('#graph').dataset.shown
    render()
  })
}
init().catch(error=>{
  $('main').hidden=true
  $('#loading').prepend('加载失败 / Load failed · ')
  console.error(error)
})
