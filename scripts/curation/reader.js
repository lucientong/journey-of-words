const $=selector=>document.querySelector(selector)
const make=(tag,text,cls)=>{
  const el=document.createElement(tag)
  if(text!=null) el.textContent=text
  if(cls) el.className=cls
  return el
}
const p=(text,cls)=>make('p',text,cls)
const join=(...values)=>values.filter(Boolean).join(' · ')
let catalog, state, topics
const t=(zh,en)=>state.lang==='zh'?zh:en
const localized=obj=>obj[state.lang] || obj.zh || obj.en
function names(unit){
  if(!unit.relation) return unit.usages[0].form.text
  const endpoints=catalog.proposal?unit.endpoints:unit.usages.map(u=>u.form.text)
  if(endpoints?.length!==2 || endpoints.some((name,i)=>!name || name!==unit.usages[i].form.text))
    throw Error('Unverified endpoints')
  return endpoints.join(' → ')
}
const date=claim=>claim.date.label || t('日期未详','Date unavailable')
const primary=u=>u.citations[(u.relation||u.usages[0]).refs[0]-1]
const heading=u=>join(date(u.relation||u.usages[0]),names(u),u.usages[0].form.language,
  primary(u).source.title,u.groupLimit&&primary(u).locator)
const chinese=(text,cls)=>Object.assign(p(text,cls),{lang:'zh'})
const rank=u=>typeof u.moment==='number'?u.moment:['bounds','upper'].includes(u.moment)?Number.MAX_VALUE:Infinity
const byTime=(a,b)=>rank(a)-rank(b)
const moment=u=>u.moment==='undated'?t('无年材料','Undated'):
  u.moment==='upper'?t('时间上界','Upper bound'):
  u.moment==='bounds'?t('时间范围','Bounds'):date(u.relation||u.usages[0])
const group=unit=>topics.findIndex(label=>label.zh===unit.topic.zh && label.en===unit.topic.en)
const link=(unit,at=state.at)=>'#'+new URLSearchParams({review:unit.review||catalog.review,lang:state.lang,scope:state.scope,
  kind:state.kind,version:unit.version,digest:unit.digest,id:unit.id,rev:unit.rev,...(at?{at:'1'}:{})})
const visible=()=>catalog.units.filter(u=>(state.scope==='all'||u.focus) &&
  (state.kind==='both'||(u.relation?'pair':'usage')===state.kind))
const matching=u=>visible().filter(v=>group(v)===group(u)).sort(byTime)
function choose(unit,replace=false) {
  if(replace) history.replaceState(null,'',link(unit))
  else history.pushState(null,'',link(unit))
  render(unit)
}
function filter(key,value) {
  state[key]=value
  const rows=matching(state.unit)
  const next=rows.includes(state.unit)?state.unit:
    rows.find(u=>u.moment===state.unit.moment)||rows[0]
  if(!next || next.moment!==state.unit.moment) state.at=false
  choose(next||state.unit)
}
function options(el,label,choices,selected) {
  el.setAttribute('aria-label',label)
  el.replaceChildren(...choices.map(([value,name])=>new Option(name,value)))
  el.value=selected
}
function navigation(unit) {
  const list=visible(), current=group(unit)
  const count=rows=>{
    const pairs=rows.filter(u=>u.relation).length
    return join((rows.length-pairs)+t(' 条用例',' usages'),pairs+t(' 条对译',' pairs'))
  }
  const hits=matching(unit)
  if($('#exhibit')) document.dispatchEvent(new CustomEvent('exhibit-selection',{
    detail:{hits,unit,names,link:u=>link(u,true),lang:state.lang}
  }))
  const rows=hits.filter(u=>!state.at||u.moment===unit.moment)
  $('#topics').replaceChildren()
  topics.forEach((topic,i)=>{
    const subset=list.filter(u=>group(u)===i).sort(byTime)
    const a=make('a',localized(topic))
    a.append(make('small',String(subset.length)))
    a.href=i===current?link(unit):link(subset[0]||catalog.units.find(u=>group(u)===i),false)
    if(i===current) a.setAttribute('aria-current','page')
    $('#topics').append(a)
  })
  options($('#scope'),t('选集','Collection'),[
    ['focus',t('首选核读','Selection')],['all',t('全部核读','Full set')]],state.scope)
  options($('#kind'),t('类型','Type'),[
    ['both',t('全部类型','All types')],['usage',t('文献用例','Usages')],
    ['pair',t('文内对译','Pairs')]],state.kind)
  $('#scope').hidden=!!catalog.proposal
  const collection=catalog.units.filter(u=>state.scope==='all'||u.focus)
  $('#kind').options[1].disabled=!collection.some(u=>!u.relation)
  $('#kind').options[2].disabled=!collection.some(u=>u.relation)
  $('#count').textContent=count(rows)
  const times=$('#moments')
  times.setAttribute('aria-label',t('文献时点','Document dates'))
  times.replaceChildren()
  const moments=hits.filter((u,i)=>hits.findIndex(v=>v.moment===u.moment)===i)
  times.hidden=moments.length<2
  if(!times.hidden) {
    const add=(item,label,active)=>{
      const a=make('a',label)
      a.href=link(item||unit,!!item)
      if(active) a.setAttribute('aria-current','true')
      times.append(a)
    }
    add(null,t('全部时点','All dates'),!state.at)
    for(const item of moments) add(item,moment(item),state.at && item.moment===unit.moment)
  }
  $('#select').hidden=!rows.length
  $('#items').hidden=!rows.length
  $('#topics').setAttribute('aria-label',t('主题','Topics'))
  $('#items').setAttribute('aria-label',t('记录','Records'))
  $('#items').replaceChildren(...rows.map((u,i)=>{
    const a=make('a')
    a.href=link(u)
    a.append(Object.assign(make('small',join(date(u.relation||u.usages[0]),(u.relation||u.usages[0]).date.basis)),{lang:'zh'}),
      make('span',names(u)),make('small',u.relation?t('文内对译','Translation pair'):u.usages[0].sense.community))
    if(u.groupLimit&&!u.relation&&rows.some(v=>v!==u&&names(v)===names(u)))
      a.append(make('small',primary(u).locator))
    if(u===unit) a.setAttribute('aria-current','page')
    return a
  }))
  options($('#select'),t('打开记录','Open record'),rows.map((u,i)=>[link(u),(i+1)+' · '+heading(u)]),link(unit))
  $('#caution').textContent=count(list)+'　'+t(
    '仅核读指定版本的文字与明示对译。草稿保留原语种，无法据此推断历史事实或传播路径。',
    'Drafts in their submitted languages. Only text and explicit translations in these editions are under review. Historical events and transmission remain unverified.')
}
function jump(n,label) {
  const button=make('button',label||String(n).padStart(2,'0'),'ref')
  button.type='button'
  button.setAttribute('aria-label',join(label,t('凭据 ','Source ')+n))
  button.onclick=()=>goToSource(n,button)
  return button
}
function goToSource(n,button) {
  const box=document.getElementById('citation-'+n)
  const back=box.querySelector('.return')
  const y=window.scrollY
  back.onclick=()=>{
    button.focus({preventScroll:true})
    window.scrollTo(0,y)
  }
  back.hidden=false
  box.focus({preventScroll:true})
  box.scrollIntoView({block:'start'})
}
function detail(claim) {
  const section=make('section',null,'claim')
  const place=claim.place
  if(claim.form) {
    const {form,sense}=claim
    section.append(make('h3',form.text),p(join(form.language,form.script,sense.community),'meta'),
      p(localized(sense.definition),'sense'))
  }
  if(claim.limit) section.append(chinese(claim.limit,'limit'))
  if(claim.rationale) section.append(chinese(claim.rationale))
  section.append(chinese(join(date(claim),claim.date.basis,claim.date.note),'meta'))
  if(claim.form && !catalog.proposal) section.append(p(place?join(place.role==='use'?t('适用语境','Use context'):
    t('出版地','Place of publication'),place.label,place.note):t('地点未列','Place not listed'),'meta'))
  const links=p(join(claim.form?t('文献用例','Documented usage'):
    t('明示对译','Explicit translation'),t('凭据','Sources')),'refs')
  links.append(...claim.refs.map(n=>jump(n)))
  section.append(links)
  return section
}
function citation(e,i) {
  const box=make('section',null,'citation'), s=e.source
  box.id='citation-'+(i+1)
  box.tabIndex=-1
  const back=make('button',t('返回阅读位置','Return to reading'),'return')
  back.hidden=true
  box.append(back,p(join(String(i+1).padStart(2,'0'),e.language,!e.original?t('仅供定位','Reference only'):
    e.kind==='passage'?t('用例摘句','Passage'):t('相关论据','Context')),'refs'))
  if(e.original) {
    const quote=make('blockquote',e.original)
    quote.lang=e.language
    box.append(quote)
    for(const [lang,text] of Object.entries(e.translation)) {
      const line=p(join(t('工作译文','Working translation'),lang,e.translator),'translation')
      const translation=make('span',text)
      translation.lang=lang
      line.append(translation)
      box.append(line)
    }
  }
  const a=make('a',s.title+' ↗')
  a.href=s.url
  a.target='_blank'
  a.rel='noopener noreferrer'
  box.append(a,p(e.locator),p(join(s.edition,s.credit),'meta'))
  if(state.unit.groupLimit) box.append(p(join(new URL(s.url).hostname,
    t('含此链接的页面须免费访问','Pages with this link must remain free to access')),'meta'))
  if(e.note || s.note) box.append(chinese(join(e.note,s.note),'note'))
  return box
}
function comparison(unit) {
  const {usages,choices}=unit.reading
  const box=make('section',null,'comparison')
  box.append(make('h2',usages[0].form.text),p(localized(usages[0].sense.definition)))
  choices.forEach(({id,anchor},i)=>{
    const usage=usages[i+1]
    const row=make('div',null,'choice')
    const select=make('button',null,'reading')
    select.append(make('b',usage.form.text),make('span',localized(usage.sense.definition)))
    select.setAttribute('aria-pressed',String(unit.id===id))
    select.onclick=()=>{
      const pair=catalog.units.find(u=>u.version===unit.version && u.digest===unit.digest && u.id===id)
      if(state.kind==='usage') state.kind='both'
      choose(pair)
      const active=$('.reading[aria-pressed=true]')
      $('.comparison').scrollIntoView({block:'start'})
      goToSource(anchor,active)
    }
    row.append(select,jump(anchor))
    box.append(row)
  })
  return box
}
function render(unit) {
  state.unit=unit
  document.documentElement.lang=state.lang
  $('#error').hidden=true
  $('#workspace').hidden=false
  $('#intro').hidden=false
  $('#locale').hidden=false
  $('#local').textContent=catalog.localGroups?t('仅限本机核读 · 未获发布许可','Local review only · Release not approved'):
    catalog.proposal?t('拟公开候选 · 仅限本机 · 未获发布许可','Local proposal only · Release not approved'):
    t('仅本机策展核读 · 草稿未获公开许可','Local review only · Unpublished drafts')
  $('#locale').textContent=t('English','中文')
  navigation(unit)
  const article=$('article')
  if(!matching(unit).length) {
    const reset=make('button',t('返回全部类型','Show all types'),'reset')
    reset.onclick=()=>{
      state.scope=unit.focus?state.scope:'all'
      filter('kind','both')
      article.focus()
    }
    article.replaceChildren(make('h2',localized(unit.topic)),p(state.kind==='pair'?
      t('当前选集中没有已核准的文内对译。','No translation pairs approved for this selection.'):
      t('当前选集中没有符合条件的记录。','No matching records in this selection.')),reset)
    return
  }
  const panel=unit.reading||unit
  const claim=unit.relation||unit.usages[0]
  const intro=p(join(localized(unit.topic),unit.relation?t('文内对译','Translation in the text'):
    t('文献用例','Documented usage')),'refs')
  intro.append(Object.assign(make('span',' · '+join(date(claim),claim.date.basis)),{lang:'zh'}))
  article.replaceChildren(intro)
  if(unit.reading) article.append(comparison(unit))
  else article.append(make('h2',names(unit)))
  if(unit.groupLimit) article.append(Object.assign(p(unit.groupLimit[state.lang],'limit group-limit'),{lang:state.lang}))
  const refs=p(t('凭据与出处','Evidence and attribution'),'refs shortcuts')
  refs.append(...panel.citations.map((_,i)=>jump(i+1)))
  article.append(refs)
  if(unit.reading) {
    const choices=make('div',null,'grid')
    unit.reading.choices.forEach(({claim},i)=>{
      const section=detail(claim)
      section.prepend(make('h3',panel.usages[i+1].form.text))
      choices.append(section)
    })
    article.append(choices)
  } else if(unit.links?.length) {
    const links=make('div',null,'grid pairs')
    for(const pair of unit.links){
      const section=detail(pair.claim)
      section.prepend(make('h3',pair.endpoints.join(' → ')))
      links.append(section)
    }
    article.append(links)
  } else if(unit.relation) article.append(detail(unit.relation))
  const endpoints=make('div',null,'grid usages')
  endpoints.append(...panel.usages.map((usage,i)=>{
    const section=detail(usage)
    if(!unit.groupLimit && !unit.relation && !unit.reading && i>0) section.prepend(p(t('对读语境','Context'),'refs'))
    return section
  }))
  if(panel.usages.length>2) endpoints.classList.add('trio')
  article.append(endpoints,make('h3',join(t('凭据与出处','Evidence and attribution'),panel.citations.length)))
  const sources=make('div',null,'grid sources')
  sources.append(...panel.citations.map(citation))
  article.append(sources,chinese(catalog.openEndLabel,'limit'))
  if(state.lang==='en') article.append(p('Later evidence unverified','meta'))
  if(!unit.groupLimit) article.append(p(join(unit.version,unit.id,'rev '+unit.rev),'meta'))
}
function fail() {
  if($('#exhibit')) $('#exhibit').hidden=true
  $('#workspace').hidden=true
  $('#intro').hidden=true
  $('#locale').hidden=true
  $('article').replaceChildren()
  $('#error').hidden=false
}
function restore() {
  const q=new URLSearchParams(location.hash.slice(1))
  if(!location.hash) {
    state={lang:'zh',scope:'focus',kind:'both'}
    return choose(visible()[0],true)
  }
  state={lang:q.get('lang'),scope:q.get('scope'),kind:q.get('kind'),at:q.get('at')==='1'}
  const unit=catalog.units.find(u=>u.id===q.get('id') && u.version===q.get('version'))
  if((catalog.proposal && state.scope!=='focus') || !['zh','en'].includes(state.lang) || !['all','focus'].includes(state.scope) ||
     !['both','pair','usage'].includes(state.kind) || !unit || link(unit)!==location.hash ||
     (!visible().includes(unit) && (state.at||matching(unit).length))) return fail()
  render(unit)
  window.scrollTo(0,0)
}

try {
  const snapshot=$('#snapshot')
  if(snapshot) catalog=JSON.parse(snapshot.textContent)
  else {
    const response=await fetch('/catalog.json',{headers:{'X-Local-Reader':'1'},cache:'no-store'})
    if(!response.ok) throw Error()
    catalog=await response.json()
  }
  if(catalog.proposal) catalog.units.forEach(names)
  if($('#exhibit')) {
    if(!catalog.proposal) throw Error()
    await import('/exhibit.js')
  }
  topics=[]
  for(const u of [...catalog.units.filter(u=>u.focus),...catalog.units]) {
    if(group(u)<0) topics.push(u.topic)
  }
  $('#scope').onchange=e=>filter('scope',e.target.value)
  $('#kind').onchange=e=>filter('kind',e.target.value)
  $('#locale').onclick=()=>filter('lang',t('en','zh'))
  $('#select').onchange=e=>{ location.hash=e.target.value }
  window.addEventListener('hashchange',restore)
  restore()
} catch { fail() }
