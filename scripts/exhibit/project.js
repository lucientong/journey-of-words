// Independent, preview-only contract. No export or release permission.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import Ajv from 'ajv'
import schema from '../../schema/exhibit.json' with {type:'json'}
import {tables,sourceURL} from '../../src/model.js'
import {arrange} from '../curation/readings.js'

const valid=new Ajv().compile(schema)
const check=(ok,key)=>{if(!ok) throw Error('Preview refused / '+key)}
const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&new Set(a).size===a.length&&a.every(x=>b.includes(x))
const scopes={
  concepts:['LABEL','labels.zh labels.en'],
  forms:['TERM_LABEL','text language script'],
  senses:['ORIGINAL_SUMMARY','community language definition.zh definition.en'],
  sources:['CITATION_LINK','title edition credit url'],
  evidence:['SOURCE_LOCATOR','locator language kind','note'],
  attestations:['TEXTUAL_USAGE','date.label date.basis date.note','rationale'],
  relations:['DOCUMENT_TRANSLATION','kind direction date.label date.basis date.note rationale']
}
export function pinned(path,digest) {
  const b=readFileSync(path)
  check(createHash('sha256').update(b).digest('hex')===digest,'digest')
  return b
}

export function projectFields(x,g){
  check(g.decision==='CONTENT_ONLY'&&Object.hasOwn(scopes,g.table),'decision')
  const [scope,base,extra]=scopes[g.table]
  const fields=base.split(' ')
  if(extra&&g.allowedFields.includes(extra)) fields.push(extra)
  check(scope===g.scope&&same(g.allowedFields,fields),'fields')
  // Only scalar paths in the verified grant can enter the view.
  const view={}
  for(const key of fields){
    const [parent,child]=key.split('.')
    const val=child?x[parent][child]:x[parent]
    check(typeof val==='string'&&val.trim(),'empty field')
    if(child)(view[parent]??={})[child]=val
    else view[parent]=val
  }
  const deps=[x.conceptId,x.sourceId,x.formId,x.senseId,x.from,x.to,...(x.support||[])].filter(Boolean)
  check(same(g.dependencies,[...new Set(deps)]),'dependency list')
  if(g.table==='sources') check(x.rights==='link_only'&&g.rights===x.rights&&g.url===x.url&&sourceURL(x.url),'source')
  if(g.table==='evidence') check(g.kind===x.kind&&x.sourceId===g.sourceId&&x.locator===g.locator&&
    !x.original&&!x.translation&&!x.translator,'reference')
  return view
}

export function loadProposal(configPath,pin) {
  const cfg=JSON.parse(pinned(configPath,pin))
  const read=(file,hash)=>pinned(join(cfg.root,file),hash)
  const m=JSON.parse(read(cfg.manifest,cfg.manifestHash)), p=m.policy
  check(m.manifestVersion==='1.0.0'&&m.overall==='PARTIAL'&&m.defaultDecision==='HOLD'&&
    m.scope==='PROPOSED_PUBLIC_STATIC_CONTENT_ONLY'&&m.publishApproved===false&&
    m.requiresUserReleaseApproval===true&&p.combinePackages===false&&p.sourceReview==='draft'&&
    p.mode==='historical'&&p.schemaVersion==='1.0.0'&&p.contentDecision==='CONTENT_ONLY'&&
    p.claimUnit==='displayClosure'&&p.unlisted==='HOLD'&&p.openEndLabel?.trim(),'scope')
  check(['requireExactBytes','requireAllDependencies','requireVisibleContext','requireVisibleEndpoints',
    'requireShowTogether'].every(k=>p[k]===true)&&p.link.rights==='link_only'&&p.link.scheme==='https'&&
    p.link.userInitiatedOnly===true&&p.link.requireDestinationRecheck===true&&p.link.target==='_blank'&&
    p.link.rel==='noopener noreferrer'&&p.language.allowAutomaticTranslation===false&&
    p.language.hideIfQualifierMissing===true&&same(p.key,['datasetVersion','sha256','id','rev'])&&
    same(p.deny,'release publish_draft_package publish_manifest reuse_local_approval source_text translation_text image iframe attachment prefetch mirror place geographic_edge inferred_lineage first_use continuous_usage split extinction revival date_unknown_on_timeline'.split(' ')),'policy')
  check(same(p.requiredSourceFields,['credit','title','edition','url'])&&
    same(p.requiredEvidenceFields,['locator'])&&same(p.requiredDateFields,['date.label','date.basis','date.note'])&&
    same(p.internalDateOnly,['date.lo','date.hi','date.precision'])&&
    same(p.language.summary,['definition.zh','definition.en'])&&p.language.sourceMetadata==='as_supplied'&&
    p.language.rationaleAndNotes==='zh_only','display policy')
  check(Object.keys(m.reviewInputs).length,'inputs')
  for(const [name,sha] of Object.entries(m.reviewInputs)) read(join(cfg.inputs,name),sha)
  const first=m.packages.filter(x=>x.selection==='FIRST_SELECTION')
  const pkg=first[0]
  check(first.length===1&&pkg.includedInFirstSelection===true&&pkg.datasetVersion===p.firstSelectionPackage&&
    pkg.reviewer===m.reviewer&&pkg.reviewDate===m.reviewDate&&m.reviewer?.trim()&&m.reviewDate?.trim(),'selection')
  const data=JSON.parse(read(pkg.path,pkg.sha256))
  check(valid(data)&&data.mode===p.mode&&data.datasetVersion===pkg.datasetVersion,'package')
  const rows=new Map()
  for(const table of tables)for(const x of data[table]){
    check(!rows.has(x.id)&&x.review==='draft','draft identity')
    rows.set(x.id,{table,x,used:[]})
  }
  for(const g of pkg.records){
    const row=rows.get(g.id)
    check(row&&!row.g&&row.table===g.table&&row.x.rev===g.rev,'record key')
    row.g=g
    if(g.decision==='HOLD'){
      check(g.scope==='NONE'&&same(g.allowedFields,[])&&same(g.requiredBy,[]),'hold')
      continue
    }
    const {x}=row
    const view=row.view=projectFields(x,g)
    if(x.support){
      check(g.limit?.trim()&&Array.isArray(g.showTogether)&&!x.place&&!x.geographicSupport?.length&&
        !x.counter.length&&!x.alternatives.length&&x.support.length&&
        (x.date.lo==null||x.date.hi==null||x.date.lo<=x.date.hi),'claim')
      view.limit=g.limit
      if(g.table==='relations')check(x.kind==='translation'&&x.direction==='forward'&&x.from!==x.to&&
        x.status==='documented'&&g.timeline==='DOCUMENT_DATE_OR_BOUNDS'&&
        ['from','to','kind','direction'].every(k=>x[k]===g[k]),'pair')
      else check(x.status==='attested'&&g.timeline==='SOURCE_DATE_ONLY','usage')
    }else check(!g.showTogether?.length,'context')
  }
  check(rows.size===pkg.records.length,'coverage')
  const allowed=[...rows.values()].filter(row=>row.view)
  check(pkg.allowedClaims.length&&same(pkg.allowedClaims,allowed.filter(row=>row.x.support).map(row=>row.x.id)),'claims')
  const details=new Map()
  const units=pkg.allowedClaims.map(id=>{
    const root=rows.get(id),{x}=root
    const group=new Set([id])
    // Same-screen requirements may be reciprocal. Expand to a fixed point.
    for(const key of group){
      const row=rows.get(key)
      check(row?.view,'missing or held dependency')
      row.used.push(id)
      for(const ref of [...row.g.dependencies,...(row.g.showTogether||[])])group.add(ref)
    }
    check(same(root.g.displayClosure,[...group]),'closure')
    const get=(key,type)=>{
      const r=rows.get(key)
      check(group.has(key)&&r.table===type,'reference type')
      return r
    }
    const members=type=>[...group].filter(k=>rows.get(k).table===type)
    check(members('concepts').length===1&&members('relations').length===(x.from?1:0),'topic')
    const ev=members('evidence')
    const citations=ev.map(key=>{
      const e=get(key,'evidence')
      return {...e.view,source:get(e.x.sourceId,'sources').view}
    })
    function claim(row){
      const refs=row.x.support.map(k=>{
        get(k,'evidence')
        return ev.indexOf(k)+1
      })
      check(refs.some(n=>citations[n-1].kind===(row.x.from?'argument':'passage')),'direct evidence')
      return {...row.view,refs}
    }
    const usages=[...new Set([...(x.from?[x.from,x.to]:[id]),...members('attestations')])].map(k=>{
      const a=get(k,'attestations')
      return {...claim(a),form:get(a.x.formId,'forms').view,sense:get(a.x.senseId,'senses').view}
    })
    const u={version:data.datasetVersion,digest:pkg.sha256,id,rev:x.rev,focus:true,usages,citations,
      topic:get(members('concepts')[0],'concepts').view.labels}
    if(x.from){
      // Context may include further usages. Only the two signed endpoints
      // determine the directed navigation label, regardless of closure order.
      u.relation=claim(root)
      u.endpoints=[x.from,x.to].map(key=>{
        const usage=get(key,'attestations')
        return get(usage.x.formId,'forms').view.text
      })
    }
    details.set(u,{date:x.date,from:x.from,to:x.to,evidence:ev,together:root.g.showTogether,support:x.support})
    return u
  })
  for(const r of allowed)check(r.used.length&&same(r.g.requiredBy,r.used),'reverse dependencies')
  arrange(units,details,cfg.comparisons)
  return {proposal:true,review:cfg.manifestHash,openEndLabel:p.openEndLabel,units}
}
