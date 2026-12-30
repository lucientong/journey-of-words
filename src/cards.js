import { timeState, sourceURL } from './model.js'

export function el(tag,text,cls) {
  const element=document.createElement(tag)
  if (text) element.textContent=text
  if (cls) element.className=cls
  return element
}

export function card(root,item,{by,data,t,label,choose,color,start,end,visible,filter,evidenceId,showEvidence,locale},compact=false) {
  root.replaceChildren()
  if (!item) return
  const status={
    attested:t('模拟用例','Demo example'), documented:t('模拟论证','Demo argument'),
    hypothesis:t('假说','Hypothesis'), contested:t('有争议','Contested'),
    unknown:t('未知','Unknown'),context:t('仅背景','Context only')
  }
  const kind={
    semantic_borrowing:t('语义借入','Semantic borrowing'), semantic_extension:t('义项引申','Extension'),
    translation:t('对译选择','Translation pairing'),lexical_borrowing:t('词形借入','Lexical borrowing'),
    reborrowing:t('再次借入','Reborrowing'),split:t('分化','Split'),merge:t('汇合','Merge'),
    passage:t('原文','Passage'),argument:t('论证','Argument'),negative:t('负证据','Negative evidence'),
    documented_break:t('明确中断','Documented break'),revival:t('复兴','Revival'),
    calque:t('借译','Calque'),continued_use:t('持续使用','Continued use'),evidence_gap:t('证据空白','Gap')
  }
  const add=(tag,text,cls)=>root.appendChild(el(tag,text,cls))
  const link=(id,caption)=>{
    const btn=add('button',caption,'related')
    btn.onclick=()=>choose(id)
  }
  const form=by.get(item.formId), sense=by.get(item.senseId)
  const place=item.place
  const title=item.kind ? kind[item.kind] || status[item.kind] || item.kind : form.text
  const state=item.kind==='context'?null:status[item.status]
  const when=item.date?.label
  add('div',[when,place?.label,state].filter(Boolean).join('   ·   '),'stamp')
  const name=add('h3',title)
  if (form && !item.kind) {
    name.lang=form.language
    name.dir='auto'
    name.append(el('span',form.language+'  ·  '+form.script))
    const definition=add('strong', label(sense.definition),'definition')
    definition.style.color=color(item)
  }
  if (!compact && item.date) {
    add('p',[item.date.basis,item.date.note,place && t({use:'使用地',archive:'馆藏地',publication:'出版地'}[place.role],place.role)].filter(Boolean).join(' · '),'meta')
  }
  if (item.date) {
    const state=timeState(item.date,start,end)
    if (compact && (state==='outside' || !filter(item))) add('p',t('筛选外','Outside filters'),'stamp')
    if (state==='unknown') add('p',t('年代未定','Date unknown'),'stamp')
    else if (item.date.lo===null || item.date.hi===null) add('p',t('开放区间','Open date interval'),'stamp')
    else if (state==='possible') add('p',t('仅部分落入当前范围','Only partly in range'),'stamp')
  }
  if (data.continuities.some(c=>c.kind==='evidence_gap' && c.anchors.includes(item.id) &&
      c.date.hi!=null && item.date?.lo!=null && c.date.hi<item.date.lo))
    add('p',t('再次见到，期间未明。','Observed again. The intervening period is uncertain.'))
  if (item.from) {
    const from=by.get(item.from), to=by.get(item.to)
    for (const x of [from,to]) link(x.id,x.date.label+' · '+by.get(x.formId).text+' · '+label(by.get(x.senseId).definition))
    add('p',item.direction==='forward'? t('方向由上至下','Direction from first to second') : t('方向未知，不连线','Direction unknown · No line'))
  }
  if (item.scope) add('p',item.scope)
  if (item.anchors) for (const id of item.anchors) link(id,by.get(id).date.label+' · '+id)

  function evidence(e,caption) {
    const source=by.get(e.sourceId)
    if (e.original) {
      add('h4',caption || t('原文','Original'))
      const quote=add('blockquote',e.original)
      quote.dir='auto'
      quote.lang=e.language
      if (e.translation?.[locale]) {
        add('h4',t('译文','Translation')+' · '+e.translator)
        const translation=add('p',e.translation[locale])
        translation.lang=locale
        translation.dir='auto'
      } else add('p',t('暂无译文','Translation unavailable'))
    } else add('h4',caption || t('凭据','Evidence'))
    if (!compact) add('p',e.note)
    if (source.rights==='link_only') add('p',t('仅列出处，不展示摘录','Reference only. No excerpt.'))
    if (!compact) {
      const btn=add('button',t('定位凭据','Locate evidence')+' · '+e.id,'locate')
      btn.onclick=()=>showEvidence(e.id,source.id)
    }
    const details=add('details')
    details.dataset.evidence=e.id
    details.open=!compact && evidenceId===e.id
    details.append(el('summary',source.title+' · '+e.locator),
      el('p',[source.edition,source.provenance,source.credit,source.rights,source.id,'rev '+source.rev,e.id,'rev '+e.rev].join(' · ')))
    const url=sourceURL(source.url)
    if (url) {
      const a=el('a',t('打开来源（新窗口）','Source (new window)'))
      a.target='_blank'
      a.rel='noopener noreferrer'
      a.href=url
      details.append(a)
    }
  }
  if (item.sourceId) evidence(item)
  for (const id of item.support || []) evidence(by.get(id))
  if (item.rationale) {
    add('h4',t('解读','Interpretation'))
    add('p',item.rationale)
  }
  for (const id of item.geographicSupport || []) evidence(by.get(id),t('地理依据','Geographic evidence'))
  for (const id of item.counter || []) evidence(by.get(id),t('反证与异议','Counterevidence'))
  for (const id of item.alternatives || []) link(id,by.get(id).rationale)
  if (compact) return
  const related=[...data.relations,...data.continuities].filter(e=>
    (e.from===item.id || e.to===item.id || e.anchors?.includes(item.id)))
  if (related.length) add('h4',t('关系与时段','Relations and periods'))
  for (const e of related) {
    const name=(kind[e.kind]||e.kind)+' · '+status[e.status]
    if (e.date.hi!==null && e.date.hi<=end && (e.anchors || [e.from,e.to]).every(id=>visible.has(id))) {
      link(e.id,name+' ↗')
      continue
    }
    const details=add('details',null,'outside')
    details.append(el('summary',name+' · '+t('部分记录在筛选外','Outside filters')))
    details.append(el('p',e.date.label+' · '+e.rationale))
    for (const id of [...e.support,...(e.geographicSupport||[]),...e.counter]) {
      const ev=by.get(id)
      details.append(el('h4',e.counter.includes(id)?t('反证与异议','Counterevidence'):t('依据','Support')),
        el('p',ev.note),el('p',by.get(ev.sourceId).title+' · '+ev.locator,'meta'))
    }
  }
  add('p',data.datasetVersion+' · '+item.id+' · rev '+item.rev,'meta')
}
