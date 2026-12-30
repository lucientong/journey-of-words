import {sample} from './curation-sample.js'

export function exhibitSample(t){
  const s=sample(t)
  const {manifest:m,pkg,data,row}=s
  m.scope='PROPOSED_PUBLIC_STATIC_CONTENT_ONLY'
  m.requiresUserReleaseApproval=true
  m.policy={mode:'historical',schemaVersion:'1.0.0',sourceReview:'draft',unlisted:'HOLD',
    combinePackages:false,firstSelectionPackage:data.datasetVersion,contentDecision:'CONTENT_ONLY',
    claimUnit:'displayClosure',key:['datasetVersion','sha256','id','rev'],openEndLabel:'unverified',
    requireExactBytes:true,requireAllDependencies:true,requireVisibleContext:true,
    requireVisibleEndpoints:true,requireShowTogether:true,
    link:{rights:'link_only',scheme:'https',target:'_blank',rel:'noopener noreferrer',
      userInitiatedOnly:true,requireDestinationRecheck:true},
    requiredSourceFields:['title','edition','credit','url'],requiredEvidenceFields:['locator'],
    requiredDateFields:['date.label','date.basis','date.note'],internalDateOnly:['date.lo','date.hi','date.precision'],
    language:{allowAutomaticTranslation:false,hideIfQualifierMissing:true,summary:['definition.zh','definition.en'],
      sourceMetadata:'as_supplied',rationaleAndNotes:'zh_only'},
    deny:'release publish_draft_package publish_manifest reuse_local_approval source_text translation_text image iframe attachment prefetch mirror place geographic_edge inferred_lineage first_use continuous_usage split extinction revival date_unknown_on_timeline'.split(' ')}
  pkg.selection='FIRST_SELECTION'
  pkg.includedInFirstSelection=true
  data.sources[0].rights=row('d.demo').rights='link_only'
  for(const e of data.evidence){
    e.original=e.translation=e.translator=null
    row(e.id).kind=e.kind
  }
  const fields={
    concepts:'LABEL labels.zh labels.en',forms:'TERM_LABEL text language script',
    senses:'ORIGINAL_SUMMARY community language definition.zh definition.en',
    sources:'CITATION_LINK title edition credit url', evidence:'SOURCE_LOCATOR kind language locator',
    attestations:'TEXTUAL_USAGE date.label date.basis date.note',
    relations:'DOCUMENT_TRANSLATION kind direction date.label date.basis date.note rationale'
  }
  for(const g of pkg.records){
    g.decision='CONTENT_ONLY'
    const [scope,...allowedFields]=fields[g.table].split(' ')
    Object.assign(g,{scope,allowedFields})
    if(g.table==='attestations'){
      g.timeline='SOURCE_DATE_ONLY'
      g.showTogether=[g.dependencies[2]]
      data.attestations.find(a=>a.id===g.id).place=null
    }
    if(g.table==='relations')g.timeline='DOCUMENT_DATE_OR_BOUNDS'
    if(pkg.allowedClaims.includes(g.id))
      g.displayClosure=pkg.records.filter(r=>r.requiredBy.includes(g.id)).map(r=>r.id)
  }
  return s
}

// Add a third usage to the required reading, never to the directed relation.
export function contextSample(t){
  const s=exhibitSample(t)
  const {data,pkg,row}=s
  data.forms.push({...data.forms[0],id:'f.3',text:'Context'})
  data.attestations.push({...data.attestations[0],id:'a.3',formId:'f.3'})
  pkg.records.push({...row('f.1'),id:'f.3',requiredBy:['a.3','r.1']},
    {...row('a.1'),id:'a.3',dependencies:['f.3','s.1','e.1'],requiredBy:['a.3','r.1'],
      displayClosure:row('a.1').displayClosure.map(k=>k==='a.1'?'a.3':k==='f.1'?'f.3':k)})
  for(const key of row('a.3').displayClosure)
    if(!row(key).requiredBy.includes('a.3'))row(key).requiredBy.push('a.3')
  row('r.1').showTogether.unshift('a.3')
  row('r.1').displayClosure.unshift('a.3','f.3')
  pkg.allowedClaims.push('a.3')
  return s
}
