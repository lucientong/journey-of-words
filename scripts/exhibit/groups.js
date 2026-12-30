// Additional local-only groups are verified independently of the first selection.
// No raw inputs, approvals or source identities are forwarded to the reader.
import {join} from 'node:path'
import Ajv from 'ajv'
import schema from '../../schema/exhibit.json' with {type:'json'}
import {tables} from '../../src/model.js'
import {pinned,projectFields} from './project.js'

const valid=new Ajv().compile(schema)
const check=(ok,reason)=>{if(!ok)throw Error('Local groups refused / '+reason)}
const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&new Set(a).size===a.length&&a.every(k=>b.includes(k))
const approved=g=>g.decision==='CONTENT_ONLY'
const bilingual=x=>typeof x?.zh==='string'&&x.zh.trim()&&typeof x.en==='string'&&x.en.trim()
const sameLimit=(a,b)=>bilingual(a)&&a.zh===b.zh&&a.en===b.en

function inputs(cfg,firstReview){
  const read=(path,sha)=>pinned(join(cfg.root,path),sha)
  const m=JSON.parse(read(cfg.manifest,cfg.manifestHash)),p=m.policy
  check(cfg.firstReview===firstReview&&firstReview!==cfg.manifestHash&&
    m.scope==='LOCAL_STATIC_CONTENT_FIELDS_ONLY'&&m.overall==='PARTIAL'&&m.defaultDecision==='HOLD'&&
    m.publishApproved===false&&m.publicBuildApproved===false&&m.requiresUserReleaseApproval===true&&
    m.packages.length===1&&m.reviewer?.trim()&&m.reviewDate?.trim(),'review boundary')
  check(p.combinePackages===false&&p.claimUnit==='displayClosure'&&p.sourceReview==='draft'&&
    same(p.languages,['zh','en'])&&same(p.key,['datasetVersion','sha256','id','rev'])&&
    ['groupAtomic','requireExactBytes','requireMapping','requireAllDependencies','requireShowTogether',
      'requireVisibleEndpoints','requireVisibleContext','requireFreeAccess','requirePerLinkCredit'].every(k=>p[k]===true)&&
    p.link.rights==='link_only'&&p.link.scheme==='https'&&p.link.target==='_blank'&&p.link.rel==='noopener noreferrer'&&
    p.link.userInitiatedOnly===true&&p.link.requireDestinationRecheck===true&&
    same(p.internalOnly,'date.lo date.hi date.precision from to support dependencies sourceRecord'.split(' '))&&
    same(p.technicalKeyOnly,['id','rev','datasetVersion','sha256'])&&
    same(p.deny,'original translation translator image mirror iframe geo propagation lineage first extinction revival continuous_usage cross_package_edges automatic_translation publish_manifest reuse_local_grants prefetch preview source_text publish_draft bare_relation derive_endpoints_from_context automatic_combination_with_first_selection'.split(' ')),'policy')
  const pkg=m.packages[0]
  check(pkg.selection==='TRIAD_LOCAL_ONLY'&&pkg.includedInFirstSelection===false&&
    pkg.mode==='historical'&&pkg.schemaVersion==='1.0.0','package')
  const data=JSON.parse(read(pkg.path,pkg.sha256))
  check(valid(data)&&data.mode===pkg.mode&&data.datasetVersion===pkg.datasetVersion,'schema')
  const files=new Map(Object.entries(m.reviewInputs).map(([path,sha])=>[path,read(path,sha)]))
  const map=JSON.parse(files.get(cfg.mapping)), prior=JSON.parse(files.get(cfg.prior))
  check(map.review==='draft'&&map.publishApproved===false&&map.publicBuildApproved===false&&
    ['groupRequired','samePanel','requireSummaryAndLimit','requireContextAndCredits'].every(k=>map.policy[k]===true)&&
    map.policy.defaultDecision==='HOLD'&&same(map.allowedClaims,[])&&map.path===pkg.path&&map.datasetVersion===pkg.datasetVersion&&
    map.sha256===pkg.sha256&&map.inputReview===prior.reviewId&&map.reviewSha256===m.reviewInputs[cfg.prior]&&
    files.has(cfg.priorReport)&&map.reportSha256===m.reviewInputs[cfg.priorReport]&&
    prior.scope==='LINK_ONLY_FACT_CHECK_FOR_NEW_CANDIDATE'&&prior.publishApproved===false&&
    prior.publicBuildApproved===false,'mapping')
  const mapped=new Map(),groups=new Map()
  for(const input of map.inputs){
    const base=prior.packages.find(q=>q.path===input.path&&q.datasetVersion===input.datasetVersion&&q.sha256===input.sha256)
    check(base,'source package')
    read(input.path,input.sha256) // verify bytes only, do not import excerpts
    const eligible=base.records.filter(r=>r.decision==='FACT_CHECKED_ONLY')
    check(same(input.mapping.map(v=>v.sourceId),eligible.map(v=>v.id)),'source coverage')
    for(const v of input.mapping){
      const origin=eligible.find(r=>r.id===v.sourceId)
      check(origin.rev===v.sourceRev&&!mapped.has(v.id),'source revision')
      mapped.set(v.id,{input,origin,rev:v.rev})
    }
    for(const g of input.groups){
      check(!groups.has(g.group),'duplicate group')
      groups.set(g.group,g)
    }
  }
  check(mapped.size===pkg.records.length&&same(pkg.groups.map(g=>g.group),[...groups.keys()]),'coverage')
  return {pkg,data,mapped,groups,openEndLabel:p.openEndLabel}
}

function checkDate(row){
  const {x,g}=row,d=x.date
  if(g.timeline==='NO_TIMELINE')
    check(!x.from&&d.precision==='unknown'&&d.lo===null&&d.hi===null,'undated')
  else if(g.timeline==='UPPER_BOUND_ONLY')
    check(x.from&&d.precision==='before'&&d.lo===null&&d.hi!=null,'upper bound')
  else check(g.timeline==='SOURCE_EDITION_ONLY'&&d.precision==='exact'&&d.lo!=null&&d.lo===d.hi,'edition')
}

// Expand reciprocal context as a set. A hidden row is as unavailable as a missing one.
export function requiredMembers(group,id,lookup){
  const closure=new Set([id])
  for(const key of closure){
    const grant=lookup(key)
    check(grant&&approved(grant)&&grant.requiredBy.includes(id)&&grant.groups.includes(group.group),'unavailable member')
    for(const dep of [...grant.dependencies,...(grant.showTogether||[])])closure.add(dep)
  }
  check(same(group.displayClosure,[...closure]),'closure')
  return closure
}

export function projectGroups(config,pin,firstReview){
  const cfg=JSON.parse(pinned(config,pin))
  const {pkg,data,mapped,groups,openEndLabel}=inputs(cfg,firstReview)
  const rows=new Map()
  for(const table of tables)for(const x of data[table]){
    check(!rows.has(x.id)&&x.review==='draft','row identity')
    rows.set(x.id,{x,table,uses:[],groups:new Set()})
  }
  check(rows.size===pkg.records.length,'coverage')
  for(const g of pkg.records){
    const row=rows.get(g.id),source=mapped.get(g.id),r=g.sourceRecord
    check(row&&!row.g&&row.table===g.table&&row.x.rev===g.rev&&source?.rev===g.rev&&
      source.input.datasetVersion===r.datasetVersion&&source.input.sha256===r.sha256&&
      source.origin.id===r.id&&source.origin.rev===r.rev&&source.origin.table===g.table,'record key')
    row.g=g
    if(!approved(g)){
      check(g.decision==='HOLD'&&g.scope==='NONE'&&same(g.allowedFields,[])&&
        same(g.requiredBy,[])&&same(g.groups,[]),'hold')
      continue
    }
    const x=row.x
    row.view=projectFields(x,g)
    if(g.table==='evidence')check(row.view.note,'required note')
    if(x.support){
      checkDate(row)
      check(row.view.rationale&&!x.place&&!x.counter.length&&!x.alternatives.length&&
        !x.geographicSupport?.length&&x.support.length,'claim')
      if(x.from)check(x.from!==x.to&&x.kind==='translation'&&x.direction==='forward'&&x.status==='documented'&&
        ['from','to','kind','direction'].every(k=>x[k]===g[k]),'relation')
      else check(x.status==='attested','usage')
    }else check(!g.showTogether?.length,'context')
  }
  const selected=pkg.groups.filter(approved)
  check(selected.length&&same(cfg.groups,selected.map(g=>g.group))&&
    same(pkg.allowedClaims,selected.flatMap(g=>g.claims))&&
    same(pkg.allowedClaims,[...rows.values()].filter(r=>r.view&&r.x.support).map(r=>r.x.id)),'selection')
  const years=[...new Set(pkg.allowedClaims.map(k=>rows.get(k).x.date.lo).filter(y=>y!=null))].sort((a,b)=>a-b)
  const units=[]
  for(const g of pkg.groups){
    const mappedGroup=groups.get(g.group)
    check(same(g.claims,mappedGroup.claims),'group identity')
    if(!approved(g)){
      check(g.decision==='HOLD'&&same(g.allowedClaims,[])&&same(g.allowedFields,[])&&
        g.claims.every(k=>rows.get(k).g.decision==='HOLD'),'held group')
      continue
    }
    check(g.claims.length&&same(g.claims,g.allowedClaims)&&same(g.allowedFields,['limit.zh','limit.en'])&&
      same(g.extraContext,mappedGroup.extraContext)&&same(g.displayClosure,mappedGroup.displayClosure)&&
      g.dateRule===mappedGroup.dateRule&&sameLimit(g.limit,mappedGroup.limit),'mapped group')
    const keys=g.displayClosure
    check(keys.every(k=>mapped.get(k)?.input.groups.includes(mappedGroup)),'cross-package member')
    const get=(key,type)=>{
      const row=rows.get(key)
      check(keys.includes(key)&&row?.view&&(!type||row.table===type),'missing member')
      return row
    }
    const members=type=>keys.filter(k=>get(k).table===type)
    const usages=members('attestations'),pairs=members('relations'),ev=members('evidence')
    check(same(g.claims,[...usages,...pairs])&&members('concepts').length===1&&
      g.extraContext.every(k=>get(k,'evidence').x.kind==='context'),'composition')
    for(const id of g.claims){
      const grant=get(id).g
      check(sameLimit(grant.limit,g.limit)&&same(grant.displayClosure,keys)&&
        same(grant.showTogether,[...g.claims.filter(k=>k!==id),...g.extraContext]),'mandatory context')
      for(const key of requiredMembers(g,id,k=>get(k).g)){
        const row=get(key)
        row.uses.push(id)
        row.groups.add(g.group)
      }
    }
    // One evidence list per group. Multiple translations may cite the same row.
    const citations=ev.map(k=>{
      const e=get(k,'evidence')
      return {...e.view,source:get(e.x.sourceId,'sources').view}
    })
    const claim=k=>{
      const {x,view}=get(k)
      const refs=x.support.map(key=>{
        get(key,'evidence')
        return ev.indexOf(key)+1
      })
      check(refs.some(n=>citations[n-1].kind===(x.from?'argument':'passage')),'direct evidence')
      return {...view,refs}
    }
    const usage=k=>{
      const {x}=get(k,'attestations')
      const form=get(x.formId,'forms').view,sense=get(x.senseId,'senses').view
      check(form.language===sense.language,'language')
      return {...claim(k),form,sense}
    }
    const links=pairs.map(k=>{
      const {x}=get(k,'relations')
      const endpoints=[x.from,x.to].map(key=>usage(key).form.text)
      return {endpoints,claim:claim(k)}
    })
    for(const id of g.claims){
      const {x,g:grant}=get(id)
      const order=x.from?[x.from,x.to]:[id]
      const pair=links[pairs.indexOf(id)]
      units.push({version:pkg.datasetVersion,digest:pkg.sha256,id,rev:x.rev,review:cfg.manifestHash,focus:true,
        topic:get(members('concepts')[0]).view.labels,groupLimit:{zh:g.limit.zh,en:g.limit.en},
        moment:grant.timeline==='NO_TIMELINE'?'undated':grant.timeline==='UPPER_BOUND_ONLY'?'upper':years.indexOf(x.date.lo),
        usages:[...new Set([...order,...usages])].map(usage),citations,links,
        relation:pair?.claim,endpoints:pair?.endpoints})
    }
  }
  for(const {g,view,uses,groups} of rows.values())if(view)
    check(uses.length&&same(g.requiredBy,uses)&&same(g.groups,[...groups]),'inverse membership')
  return {units,openEndLabel}
}
