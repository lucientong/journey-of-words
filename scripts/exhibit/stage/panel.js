import {globe} from './globe.js'
const $=id=>document.getElementById(id)
const make=(tag,text,cls='')=>Object.assign(document.createElement(tag),{textContent:text,className:cls})
const earth=$('earth')
globe(earth,()=>{})
const header=document.querySelector('header'),topics=$('topics'),reader=$('workspace')
const article=reader.querySelector('article')
const demo=make('span','','demo'),brand=document.querySelector('h1')
const drawer=make('dialog','','drawer'),close=make('button','','close')
const chooser=make('select','','chooser'),list=make('button','','list')
const graph=$('selection')
const all=make('nav','','all-records')
const drawerTitle=make('div','','drawer-title')
const title=make('strong','')
drawerTitle.append(title,close)
brand.append(make('span','JOW'))
header.prepend(brand,topics,chooser,demo)
$('filter').append($('kind'))
$('read').after(list)
drawer.append(drawerTitle,all,reader)
document.body.append(drawer)
chooser.onchange=()=>location.hash=chooser.value
let pending,origin,lang,initial=!!location.hash
const t=(zh,en)=>lang==='zh'?zh:en
function mapStatus(){
  const mode=earth.dataset.mode
  $('rotate').textContent=t('拖动或方向键旋转','Drag or use arrow keys')
  $('geography').textContent=(mode==='globe'?t('地理参照','Globe'):
    mode==='text'?t('地图不可用','Map unavailable'):t('平面地理参照','Flat map'))+t(' · 无地点证据',' · No locations')
}
new MutationObserver(mapStatus).observe(earth,{attributes:true,attributeFilter:['data-mode']})
new MutationObserver(()=>{
  if($('exhibit').hidden){
    drawer.close()
    topics.hidden=chooser.hidden=true
  }
}).observe($('exhibit'),{attributes:true,attributeFilter:['hidden']})
function openEvidence(trigger,showList=false){
  origin=trigger
  drawer.classList.toggle('all',showList)
  if(!drawer.open)drawer.showModal()
  drawer.scrollTop=0
  title.textContent=showList?t('全部时点','All dates'):t('凭据与出处','Evidence')
  const focus=showList?all.querySelector('[aria-current]')||close:article
  focus.focus({preventScroll:true})
}
// The shared reader also runs on its own page. Capture its reading
// position inside the modal scroller without changing legacy links.
let savedTop=0
drawer.addEventListener('click',e=>{
  if(e.target.closest('.ref,.reading'))savedTop=drawer.scrollTop
  if(e.target.closest('.return'))queueMicrotask(()=>{drawer.scrollTop=savedTop})
},true)
close.onclick=()=>drawer.close()
drawer.onclose=()=>{
  if($('exhibit').hidden)return
  const restore=origin?.isConnected?origin:graph.querySelector('[aria-current]')||$('read')
  restore.focus({preventScroll:true})
}
$('read').onclick=()=>openEvidence($('read'))
list.onclick=()=>openEvidence(list,true)
function select(u,text,cls,link){
  const a=make('a',text,cls)
  a.href=link(u)
  a.onclick=e=>{
    if(e.metaKey||e.shiftKey||e.altKey||e.ctrlKey||e.button!==0)return
    if(location.hash===a.hash){e.preventDefault();openEvidence(a)}
    else pending=cls
  }
  return a
}
// Positional controls were bound to signed identities before serialization.
// Do not infer edges by string equality, date, community or shared context.
const catalog=JSON.parse($('snapshot').textContent)
const key=u=>JSON.stringify([u.version,u.digest,u.id,u.rev])
const slot=new Map(catalog.units.map((u,i)=>[key(u),i]))
const ports=new Map(catalog.navigation.map(([edge,a,b])=>[edge,[a,b]]))
const main=u=>u.relation||u.usages[0]
function branch(hits,unit,names,link){
  const moment=hits.filter(u=>u.moment===unit.moment)
  graph.replaceChildren()
  graph.className=''
  const legend=$('legend')
  legend.textContent=''
  if(!hits.length){
    const reset=make('button',t('返回全部类型','Show all types'),'reset')
    reset.onclick=()=>{
      $('kind').value='both'
      $('kind').dispatchEvent(new Event('change'))
      $('read').focus()
    }
    graph.append(make('p',t('本题暂无匹配记录','No matches in this topic')),reset)
    return
  }
  const add=(u,cls)=>{
    const a=select(u,names(u),cls,link)
    if(u===unit)a.setAttribute('aria-current','true')
    graph.append(a)
    return a
  }
  const candidates=new Map(hits.map(u=>[slot.get(key(u)),u]))
  const pairs=moment.filter(u=>u.relation)
  const rows=pairs.map(p=>ports.get(slot.get(key(p))).map(i=>candidates.get(i)))
  const sameStation=u=>u.moment===unit.moment||['upper','bounds'].includes(unit.moment)
  if(pairs.length>0&&pairs.length<=2&&rows.every(([a,b])=>a&&b&&a===rows[0][0]&&
      sameStation(a)&&sameStation(b))&&new Set(rows.map(r=>r[1])).size===rows.length&&
      moment.every(u=>u.relation||rows.flat().includes(u))){
    graph.className='fork'+(pairs.length===1?' single':'')
    const source=rows[0][0]
    const context=unit.groupLimit?.[lang]||(!unit.reading&&pairs[0].relation.limit)
    legend.textContent=t('文内对译 · 不表示传播','Translation in the text · No route implied')
    const word=add(source,'source')
    word.toggleAttribute('data-long',names(source).length>11||/^[A-Z]{9}/.test(names(source)))
    if(source.moment!==unit.moment)word.append(make('small',main(source).date.label))
    for(const [i,pair] of pairs.entries()){
      const wire=add(pair,i?'lower':'upper')
      wire.setAttribute('aria-label',t('文内对译 ','Translation ')+names(pair))
      wire.textContent=''
      for(const vertical of [false,true]){
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
        svg.setAttribute('viewBox',vertical?'0 0 120 44':'0 0 120 60')
        svg.setAttribute('preserveAspectRatio','none')
        svg.setAttribute('class',vertical?'down':'across')
        svg.setAttribute('aria-hidden','true')
        const path=document.createElementNS(svg.namespaceURI,'path')
        const one=pairs.length===1
        path.setAttribute('d',vertical?
          (one?'M60 0 V39':'M120 0 V4 Q120 12 110 12 H70 Q60 12 60 24 V39')+' M55 33 L60 40 L65 33':
          (one?'M0 30 H115':'M0 60 H21 C60 60 44 30 82 30 H115')+' M106 24 L116 30 L106 36')
        svg.append(path)
        wire.append(svg)
      }
      const target=rows[i][1],node=add(target,i?'second':'first')
      const meaning=target.usages[0].sense.definition[lang]
      node.append(make('small',meaning))
      if(target.moment!==unit.moment)node.append(make('small',main(target).date.label))
    }
    if(context){
      const note=make('p',context,'condition')
      note.lang=unit.groupLimit?lang:'zh'
      graph.append(note)
    }
  }else{
    legend.textContent=unit.groupLimit?.[lang]||t('文献中的用例与对译','Usages and translations in texts')
    for(const u of moment){
      const a=add(u,'standalone')
      const claim=main(u)
      const text=u.relation?claim.limit||claim.rationale:claim.sense.definition[lang]
      const summary=make('small',text)
      summary.lang=u.relation?'zh':lang
      a.append(summary)
      if(!u.relation&&moment.some(v=>v!==u&&names(v)===names(u)))
        a.append(make('small',u.citations[claim.refs[0]-1].locator))
    }
  }
}
document.addEventListener('exhibit-selection',({detail:{hits,unit,names,link,lang:locale}})=>{
  lang=locale
  $('exhibit').hidden=topics.hidden=chooser.hidden=false
  const claim=main
  const date=u=>u.moment==='undated'?t('无确年','Undated'):u.moment==='upper'?t('时间上界','Upper bound'):
    u.moment==='bounds'?t('时间范围','Date bounds'):claim(u).date.label
  demo.textContent=catalog.synthetic?t('虚构演示 · 仅本机','Synthetic · Local'):
    t('本机 · 未获发布许可','Local · Unreleased')
  $('series').textContent=t('文献时点','Dates')
  $('hint').textContent=t('等距排列，不代表年数','Spacing is not duration')
  $('warning').textContent=t('仅供核读 · 现代海岸示意','Local review · Modern coastlines')
  mapStatus()
  earth.querySelector('canvas').setAttribute('aria-label',t('方向键旋转地球，Home 复位','Rotate with arrows, Home to reset'))
  earth.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-label',
    t(['放大','缩小','复位'],['Zoom in','Zoom out','Reset'])[i]))
  $('read').textContent=t('查看所选依据','View evidence')
  list.textContent=t('列表','List')
  close.textContent=t('关闭  ×','Close  ×')
  drawer.setAttribute('aria-label',t('文献和凭据','Documents and evidence'))
  list.hidden=$('read').hidden=!hits.length
  $('topic').textContent=unit.reading?t('文献中的词义','Meanings in the text'):unit.topic[lang]
  $('topic').title=unit.topic[lang]
  branch(hits,unit,names,link)
  all.replaceChildren()
  for(const u of hits){
    const a=select(u,names(u),'entry',link)
    const citation=u.citations[claim(u).refs[0]-1]
    a.append(make('small',[date(u),claim(u).date.basis,citation.locator].join(' · ')))
    if(u===unit)a.setAttribute('aria-current','true')
    if(u.groupLimit||u.relation||u.reading)
      a.append(Object.assign(make('small',u.groupLimit?.[lang]||u.relation?.limit||u.usages[0].limit),{lang:u.groupLimit?lang:'zh'}))
    all.append(a)
  }
  const dates=$('periods'),notes=$('marginalia')
  dates.setAttribute('aria-label',$('series').textContent)
  notes.setAttribute('aria-label',t('无确年或日期范围','Undated or bounded dates'))
  dates.replaceChildren()
  notes.replaceChildren()
  const keys=new Set(hits.map(u=>u.moment))
  $('hint').hidden=keys.size<2
  for(const key of keys){
    const u=key===unit.moment?unit:hits.find(u=>u.moment===key)
    const a=make('a',date(u))
    a.href=link(u)
    a.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return
      const links=[...$('events').querySelectorAll('a')]
      e.preventDefault()
      links[links.indexOf(a)+(e.key==='ArrowLeft'?-1:1)]?.click()
    }
    if(key===unit.moment)a.setAttribute('aria-current','true')
    a.append(Object.assign(make('small',key==='upper'||key==='bounds'?claim(u).date.label:claim(u).date.basis),{lang:'zh'}))
    a.onclick=e=>{
      if(!e.metaKey&&!e.altKey&&!e.shiftKey&&!e.ctrlKey&&e.button===0&&location.hash!==a.hash)pending='date'
    }
    const lane=typeof key==='number'?dates:notes
    lane.append(a)
  }
  queueMicrotask(()=>{
    const current=document.querySelector('#events a[aria-current]')
    if(current){
      const events=$('events')
      events.scrollLeft+=current.getBoundingClientRect().left-events.getBoundingClientRect().left-6
    }
    $('locale').textContent=t('EN','中文')
    graph.closest('.word').toggleAttribute('data-long',unit.topic[lang].length>11)
    const tabs=[...topics.children]
    const index=tabs.findIndex(a=>a.hasAttribute('aria-current'))
    $('chapter').textContent=t('主题 ','Topic ')+String(index+1).padStart(2,'0')+'   /   '+String(tabs.length).padStart(2,'0')
    chooser.setAttribute('aria-label',t('切换主题','Change topic'))
    chooser.replaceChildren(...tabs.map((a,i)=>new Option(a.firstChild.textContent,a.hash,false,i===index)))
    tabs.forEach(a=>a.onclick=e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&a.hash!==location.hash)pending='topic'})
    if(pending==='date'&&current){
      // The reader restores the page top on hash changes. Only an explicit
      // date step should reveal the new control after the stage has reflowed.
      current.focus({preventScroll:true})
      current.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
    }else if(pending==='topic')tabs[index]?.focus({preventScroll:true})
    else if((pending||initial)&&hits.length)openEvidence(pending==='entry'?list:graph.querySelector('[aria-current]')||$('read'))
    else if(drawer.open)openEvidence(origin)
    pending=null
    initial=false
  })
})
