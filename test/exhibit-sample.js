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
