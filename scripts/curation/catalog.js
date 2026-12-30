// Local, read-only inspection. No production importer or review-state conversion.
import { arrange } from './readings.js'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import Ajv from 'ajv'
import { tables, sourceURL } from '../../src/model.js'
import schema from '../../schema/exhibit.json' with {type:'json'}

const structure = new Ajv().compile(schema)
const limited = 'APPROVE_LIMITED'
const roots = ['attestations','relations']
const unique = list => [...new Set(list)]
const same = (a,b) => Array.isArray(a) && Array.isArray(b) && a.length===b.length &&
  unique(b).length===b.length &&
  unique(a).length===a.length && b.every(x=>a.includes(x))
const nonempty = value => typeof value==='string' && !!value.trim()
function check(ok, reason) {
  if (!ok) throw Error('Local review refused / '+reason)
}

function pinned(path, hash) {
  const bytes=readFileSync(path)
  check(createHash('sha256').update(bytes).digest('hex')===hash,'byte digest')
  return bytes
}

function policyOf(m) {
  const p=m.policy
  check(m.manifestVersion==='1.0.0' && m.scope==='LOCAL_CURATORIAL_REVIEW_ONLY' &&
    m.overall==='PARTIAL' && m.publishApproved===false && m.defaultDecision==='HOLD' &&
    nonempty(m.reviewer) && nonempty(m.reviewDate) && p.mode==='historical' &&
    p.schemaVersion==='1.0.0' && p.unlisted==='HOLD' && nonempty(p.openEndLabel),'scope')
  check(['requireAllDependencies','requireExactBytes','requireApprovalOnPath',
    'requireEndpointsVisible','requireDirectEvidence','denyDraftInProduct','hideOnMissingContext']
    .every(key=>p[key]===true),'policy')
  check(same(p.key,['datasetVersion','sha256','id','rev']) &&
    same(p.internalDateOnly,['lo','hi','precision']) && same(p.dateFields,['label','basis','note']) &&
    same(p.attribution,['credit','title','edition','url','locator','translator_if_present']) &&
    same(p.deny,['image_copy','external_publication','geographic_edge','map_pin','inferred_edge',
      'chronology_as_lineage','first_use','continuity','extinction','revival']),'policy fields')
  return p
}

// A package-local graph. Even identical IDs in two editions never share a grant.
function project(pkg, data, focus, m, details) {
  check(structure(data) && data.mode===m.policy.mode && data.schemaVersion===m.policy.schemaVersion &&
    pkg.datasetVersion===data.datasetVersion && pkg.reviewer===m.reviewer &&
    pkg.reviewDate===m.reviewDate,'package')
  const rows=new Map()
  for (const table of tables) for (const item of data[table]) {
    check(!rows.has(item.id) && item.review==='draft','duplicate or changed review')
    rows.set(item.id,{table,item,required:[]})
  }
  for (const grant of pkg.records) {
    const row=rows.get(grant.id)
    check(row && !row.grant && row.table===grant.table && row.item.rev===grant.rev,'identity')
    check(grant.decision===limited || (grant.decision==='HOLD' && grant.scope==='NONE' &&
      same(grant.allowedFields,[]) && same(grant.requiredBy,[])),'decision')
    row.grant=grant
  }
  check(pkg.records.length===rows.size,'coverage')
  function approved(id,table) {
    const row=rows.get(id)
    check(row && row.grant.decision===limited && (!table || row.table===table),'dependency')
    return row
  }
  const allowed=pkg.records.filter(r=>r.decision===limited)
  check(same(pkg.allowedClaims,allowed.filter(r=>roots.includes(r.table)).map(r=>r.id)) &&
    same(focus,unique(focus)) && focus.every(id=>pkg.allowedClaims.includes(id)),'entry list')

  // Project only explicitly supported field sets. Never serialize the input rows.
  for (const g of allowed) {
    const row=approved(g.id), x=row.item
    const together=g.showTogether ?? []
    check(same(together,unique(together)) && (!together.length || roots.includes(g.table)),'context')
    const deps=[x.conceptId,x.sourceId,x.formId,x.senseId,x.from,x.to,...(x.support??[]),...together]
    check(same(g.dependencies,unique(deps.filter(Boolean))),'dependencies')
    const permit=(scope,fields)=>check(g.scope===scope && same(g.allowedFields,fields.split(' ')),'fields')
    const note=g.usageNote
    check(note===undefined || nonempty(note),'usage note')
    switch(g.table) {
      case 'concepts':
        permit('LABEL_ONLY','labels')
        row.view={labels:x.labels}
        break
      case 'forms':
        permit('LABEL_ONLY',g.allowedFields.includes('script')?'text language script':'text language')
        // Editorial script guidance may itself quote the withheld field.
        row.view={text:x.text,language:x.language}
        if(g.allowedFields.includes('script')) row.view.script=x.script
        break
      case 'senses':
        permit('LABEL_ONLY','community definition language')
        approved(x.conceptId,'concepts')
        row.view={community:x.community,definition:x.definition,language:x.language}
        break
      case 'sources':
        permit('ATTRIBUTION_LINK_ONLY','title edition credit url')
        check(g.rights===x.rights && g.url===x.url && sourceURL(x.url),'source')
        row.view={title:x.title,edition:x.edition,credit:x.credit,url:x.url,note}
        break
      case 'evidence': {
        const source=approved(x.sourceId,'sources').item
        approved(x.conceptId,'concepts')
        check(g.sourceId===source.id && g.role===x.kind && g.locator===x.locator &&
          ['passage','argument'].includes(x.kind),'citation')
        row.view={kind:x.kind,language:x.language,locator:x.locator,note}
        if(source.rights==='link_only') {
          permit('REFERENCE_ONLY','kind locator language')
        } else {
          check(source.rights==='excerpt' && nonempty(x.original) && x.translation &&
            nonempty(x.translator),'excerpt')
          const locator=g.allowedFields.includes('locator')
          permit('EXACT_FRAGMENT_AND_WORKING_TRANSLATION',
            'kind '+(locator?'locator ':'')+'language original translation translator')
          if(!locator) {
            check(nonempty(g.displayLocator),'display locator')
            row.view.locator=g.displayLocator
          }
          Object.assign(row.view,{original:x.original,translation:x.translation,translator:x.translator})
        }
        break
      }
      case 'attestations':
      case 'relations': {
        const relation=g.table==='relations'
        const {label,basis,note:dateNote,lo,hi}=x.date
        check((lo==null || hi==null || lo<=hi) && nonempty(g.limit) &&
          !x.counter.length && !x.alternatives.length && !x.geographicSupport?.length,'claim')
        row.view={date:{label,basis,note:dateNote},limit:g.limit,rationale:x.rationale,status:x.status}
        const support=x.support.map(id=>approved(id,'evidence'))
        check(support.some(s=>s.item.kind===(relation?'argument':'passage') &&
          s.grant.scope==='EXACT_FRAGMENT_AND_WORKING_TRANSLATION'),'direct evidence')
        for(const id of together) {
          const other=approved(id)
          check(other.table==='evidence' || (relation && [x.from,x.to].includes(id)),'context type')
        }
        if(relation) {
          permit('DOCUMENT_TRANSLATION_ONLY','kind direction date rationale status')
          check(x.kind==='translation' && x.direction==='forward' && x.status==='documented' &&
            x.from!==x.to && ['kind','direction','from','to'].every(k=>g[k]===x[k]),'relation')
          row.view.kind=x.kind
          row.view.direction=x.direction
          approved(x.from,'attestations')
          approved(x.to,'attestations')
        } else {
          permit('DATED_USAGE_ONLY','date status rationale'+(x.place?' place.label place.role place.note':''))
          check(x.status==='attested' && approved(x.formId,'forms').item.language===
            approved(x.senseId,'senses').item.language,'usage')
          if(x.place) {
            const {label,role,note}=x.place
            check(['publication','use'].includes(role),'place')
            row.view.place={label,role,note}
          }
        }
        break
      }
      default: check(false,'unsupported table')
    }
  }

  const units=pkg.allowedClaims.map(id=>{
    const root=approved(id), x=root.item
    const closure=new Set(), visiting=new Set()
    function walk(key) {
      check(!visiting.has(key),'cycle')
      if(closure.has(key)) return
      const row=approved(key)
      visiting.add(key)
      row.grant.dependencies.forEach(walk)
      visiting.delete(key)
      row.required.push(id)
      closure.add(key)
    }
    walk(id)
    const members=[...closure].map(key=>approved(key))
    const concepts=members.filter(r=>r.table==='concepts')
    check(concepts.length===1,'concept mismatch')
    // Keep paired context adjacent even when one citation is also an endpoint dependency.
    const together=root.grant.showTogether??[]
    const evidence=members.filter(r=>r.table==='evidence').sort((a,b)=>
      Number(together.includes(b.item.id))-Number(together.includes(a.item.id)))
    const refs=row=>evidence.flatMap((e,i)=>row.grant.dependencies.includes(e.item.id)?[i+1]:[])
    const relation=root.table==='relations'
    const usages=(relation?[x.from,x.to]:[id]).map(key=>{
      const row=approved(key,'attestations')
      return {...row.view,form:approved(row.item.formId).view,sense:approved(row.item.senseId).view,
        refs:refs(row)}
    })
    const citations=evidence.map(e=>({...e.view,source:approved(e.item.sourceId).view}))
    const unit={id,rev:x.rev,version:data.datasetVersion,digest:pkg.sha256,focus:focus.includes(id),
      topic:concepts[0].view.labels,usages,citations,
      relation:relation?{...root.view,refs:refs(root)}:undefined}
    details.set(unit,{date:x.date,evidence:evidence.map(e=>e.item.id),together,
      from:x.from,to:x.to,support:x.support})
    return unit
  })
  for(const g of allowed) {
    const {required}=approved(g.id)
    check(required.length && same(g.requiredBy,required),'reverse dependencies')
  }
  return units
}

export function loadCatalog(configPath,pin) {
  const cfg=JSON.parse(pinned(configPath,pin))
  const read=(path,sha)=>pinned(join(cfg.root,path),sha)
  const m=JSON.parse(read(cfg.manifest,cfg.manifestHash))
  const policy=policyOf(m)
  read(cfg.report,cfg.reportHash)
  check(Object.keys(m.reviewInputs).length,'review inputs')
  for(const [path,sha] of Object.entries(m.reviewInputs)) read(join(cfg.inputs,path),sha)
  const versions=m.packages.map(p=>p.datasetVersion)
  check(versions.length && same(versions,Object.keys(cfg.focus)),'versions')
  const details=new Map()
  const units=m.packages.flatMap(pkg=>project(pkg,JSON.parse(read(pkg.path,pkg.sha256)),
    cfg.focus[pkg.datasetVersion],m,details))
  arrange(units,details,cfg.comparisons)
  check(units.some(u=>u.focus),'empty selection')
  return {review:cfg.manifestHash,openEndLabel:policy.openEndLabel,units}
}
