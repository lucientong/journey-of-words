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
const names=unit=>unit.usages.map(u=>u.form.text).join(' → ')
const date=claim=>claim.date.label || t('日期未详','Date unavailable')
const heading=unit=>join(date(unit.relation||unit.usages[0]),names(unit))
const group=unit=>topics.findIndex(label=>label.zh===unit.topic.zh && label.en===unit.topic.en)
const link=unit=>'#'+new URLSearchParams({review:catalog.review,lang:state.lang,scope:state.scope,
  kind:state.kind,version:unit.version,digest:unit.digest,id:unit.id,rev:unit.rev})
const visible=()=>catalog.units.filter(u=>(state.scope==='all'||u.focus) &&
  (state.kind==='both'||(u.relation?'pair':'usage')===state.kind))
function choose(unit,replace=false) {
  if(replace) history.replaceState(null,'',link(unit))
  else history.pushState(null,'',link(unit))
  render(unit)
}
function filter(key,value) {
  state[key]=value
  if(!visible().length) state.kind='both'
  const list=visible()
  const next=list.includes(state.unit)?state.unit:list.find(u=>group(u)===group(state.unit))||list[0]
  choose(next)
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
  const rows=list.filter(u=>group(u)===current)
  $('#topics').replaceChildren()
  topics.forEach((topic,i)=>{
    const subset=list.filter(u=>group(u)===i)
    if(!subset.length) return
    const a=make('a',localized(topic))
    a.href=link(i===current?unit:subset[0])
    if(i===current) a.setAttribute('aria-current','page')
    $('#topics').append(a)
  })
  options($('#scope'),t('选集','Collection'),[
    ['focus',t('首选核读','Selection')],['all',t('全部核读','Full set')]],state.scope)
  options($('#kind'),t('类型','Type'),[
    ['both',t('全部类型','All types')],['usage',t('文献用例','Usages')],
    ['pair',t('文内对译','Pairs')]],state.kind)
  const collection=catalog.units.filter(u=>state.scope==='all'||u.focus)
  $('#kind').options[1].disabled=!collection.some(u=>!u.relation)
  $('#kind').options[2].disabled=!collection.some(u=>u.relation)
  $('#count').textContent=count(rows)
  $('#topics').setAttribute('aria-label',t('主题','Topics'))
  $('#items').setAttribute('aria-label',t('记录','Records'))
  $('#items').replaceChildren(...rows.map((u,i)=>{
    const a=make('a')
    a.href=link(u)
    a.append(make('small',join(String(i+1).padStart(2,'0'),date(u.relation||u.usages[0]))),
      make('span',names(u)),make('small',u.relation?t('文内对译','Translation pair'):u.usages[0].sense.community))
    if(u===unit) a.setAttribute('aria-current','page')
    return a
  }))
  options($('#select'),t('打开记录','Open record'),rows.map((u,i)=>[link(u),(i+1)+' · '+heading(u)]),link(unit))
  $('#caution').textContent=count(list)+'　'+t(
    '仅核读指定版本的文字与明示对译。草稿保留原语种，无法据此推断历史事实或传播路径。',
    'Drafts in their submitted languages. Only text and explicit translations in these editions are under review. Historical events and transmission remain unverified.')
}
function detail(claim) {
  const section=make('section',null,'claim')
  const place=claim.place
  if(claim.form) {
    const {form,sense}=claim
    section.append(make('h3',form.text),p(join(form.language,form.script,sense.community),'meta'),
      p(localized(sense.definition),'sense'))
  }
  section.append(p(claim.limit,'limit'),p(claim.rationale),
    p(join(date(claim),claim.date.basis,claim.date.note),'meta'))
  if(claim.form) section.append(p(place?join(place.role==='use'?t('适用语境','Use context'):
    t('出版地','Place of publication'),place.label,place.note):t('地点未列','Place not listed'),'meta'))
  section.append(p(join(claim.status==='attested'?t('版本文字可见','Text present in this edition'):
    t('明示对译','Explicit translation'),t('凭据 ','Sources ')+claim.refs.join(', ')),'refs'))
  return section
}
function citation(e,i) {
  const box=make('section',null,'citation'), s=e.source
  box.append(p(join(String(i+1).padStart(2,'0'),e.language,!e.original?t('仅供定位','Reference only'):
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
  if(e.note || s.note) box.append(p(join(e.note,s.note),'note'))
  return box
}
function render(unit) {
  state.unit=unit
  document.documentElement.lang=state.lang
  $('#error').hidden=true
  $('#workspace').hidden=false
  $('#intro').hidden=false
  $('#locale').hidden=false
  $('#local').textContent=t('仅本机策展核读 · 草稿未获公开许可','Local review only · Unpublished drafts')
  $('#locale').textContent=t('English','中文')
  navigation(unit)
  const article=$('article')
  article.replaceChildren(p(join(localized(unit.topic),unit.relation?t('文内对译','Translation in the text'):
    t('文献用例','Documented usage')),'refs'),make('h2',names(unit)))
  if(unit.relation) article.append(detail(unit.relation))
  const endpoints=make('div',null,'grid usages')
  endpoints.append(...unit.usages.map(detail))
  article.append(endpoints,make('h3',join(t('凭据与出处','Evidence and attribution'),unit.citations.length)))
  const sources=make('div',null,'grid sources')
  sources.append(...unit.citations.map(citation))
  article.append(sources,p(join(catalog.openEndLabel,t(null,'Later evidence unverified')),'limit'),
    p(join(unit.version,unit.id,'rev '+unit.rev),'meta'))
}
function fail() {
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
  state={lang:q.get('lang'),scope:q.get('scope'),kind:q.get('kind')}
  const unit=visible().find(u=>u.id===q.get('id') && u.version===q.get('version'))
  if(!['zh','en'].includes(state.lang) || !['all','focus'].includes(state.scope) ||
     !['both','pair','usage'].includes(state.kind) || !unit || link(unit)!==location.hash) return fail()
  render(unit)
  window.scrollTo(0,0)
}

try {
  const response=await fetch('/catalog.json',{headers:{'X-Local-Reader':'1'},cache:'no-store'})
  if(!response.ok) throw Error()
  catalog=await response.json()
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
