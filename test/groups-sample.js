import {join} from 'node:path'
import {contextSample} from './exhibit-sample.js'

// Two translations sharing one argument, with undated and upper-bound
// records. All records, metadata and review inputs are synthetic.
export function groupedSample(t,firstReview){
  const s=contextSample(t)
  const {data,manifest:m,pkg,row,config,write}=s
  const version='synthetic-extra'
  data.datasetVersion=pkg.datasetVersion=version
  data.concepts[0].labels={zh:'虚构组',en:'Synthetic group'}
  pkg.mode='historical'
  pkg.schemaVersion='1.0.0'
  pkg.includedInFirstSelection=false
  pkg.selection='TRIAD_LOCAL_ONLY'
  const pair=data.relations[0]
  pair.date={...pair.date,lo:null,precision:'before'}
  data.relations.push({...pair,id:'r.2',to:'a.3'})
  pkg.records.push({...row('r.1'),id:'r.2',to:'a.3',dependencies:['a.1','a.3','e.3']})
  pkg.allowedClaims.push('r.2')
  const claims=pkg.allowedClaims.slice()
  const group={group:'mock',decision:'CONTENT_ONLY',allowedFields:['limit.zh','limit.en'],
    limit:{zh:'仅用于测试。',en:'Test only.'},dateRule:'test',claims,allowedClaims:claims.slice(),
    displayClosure:pkg.records.map(g=>g.id),extraContext:[]}
  pkg.groups=[group]
  const input={path:'source',datasetVersion:'synthetic-input',sha256:write('source','mock'),
    groups:[structuredClone(group)],mapping:[]}
  for(const g of pkg.records){
    const {id,rev}=g
    if(g.table==='evidence')g.allowedFields.push('note')
    if(claims.includes(id)){
      g.showTogether=claims.filter(k=>k!==id)
      g.displayClosure=group.displayClosure.slice()
      g.limit={...group.limit}
      if(g.table==='attestations')g.allowedFields=[...g.allowedFields,'rationale']
      g.timeline=g.table==='relations'?'UPPER_BOUND_ONLY':id==='a.2'?'NO_TIMELINE':'SOURCE_EDITION_ONLY'
    }
    g.requiredBy=claims.slice()
    g.groups=['mock']
    g.sourceRecord={datasetVersion:input.datasetVersion,sha256:input.sha256,id,rev}
    input.mapping.push({id,rev,sourceId:id,sourceRev:rev})
  }
  m.scope='LOCAL_STATIC_CONTENT_FIELDS_ONLY'
  m.publicBuildApproved=false
  Object.assign(m.policy,{
    groupAtomic:true,requireMapping:true,requireFreeAccess:true,requirePerLinkCredit:true,languages:['zh','en'],
    internalOnly:'date.lo date.hi date.precision from to support dependencies sourceRecord'.split(' '),
    technicalKeyOnly:['id','rev','datasetVersion','sha256'],
    deny:'original translation translator image mirror iframe geo propagation lineage first extinction revival continuous_usage cross_package_edges automatic_translation publish_manifest reuse_local_grants prefetch preview source_text publish_draft bare_relation derive_endpoints_from_context automatic_combination_with_first_selection'.split(' ')
  })
  const records=pkg.records.map(({id,rev,table})=>({id,rev,table,decision:'FACT_CHECKED_ONLY'}))
  const source={...input,records}
  const prior={reviewId:'mock',scope:'LINK_ONLY_FACT_CHECK_FOR_NEW_CANDIDATE',publishApproved:false,
    publicBuildApproved:false,packages:[source]}
  const map={inputs:[input],review:'draft',publishApproved:false,publicBuildApproved:false,
    allowedClaims:[],path:pkg.path,datasetVersion:version,inputReview:prior.reviewId,
    policy:{groupRequired:true,samePanel:true,requireSummaryAndLimit:true,requireContextAndCredits:true,defaultDecision:'HOLD'}}
  Object.assign(config,{mapping:'map',prior:'prior',priorReport:'report',groups:['mock'],firstReview})
  function seal(){
    pkg.sha256=map.sha256=write(pkg.path,data)
    const priorSha=map.reviewSha256=write('prior',prior)
    const report=map.reportSha256=config.reportHash
    m.reviewInputs={prior:priorSha,report,map:write('map',map)}
    config.manifestHash=write('manifest',m)
    return {config:join(config.root,'config'),pin:write('config',config)}
  }
  return {...s,group,input,map,prior,seal}
}
