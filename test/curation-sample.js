import { createHash } from 'node:crypto'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import fixture from './fixtures/atlas.json' with {type:'json'}
import { tables } from '../src/model.js'

export function sample(t) {
  const root=mkdtempSync(join(tmpdir(),'synthetic-review-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  function write(name,value) {
    const bytes=JSON.stringify(value)
    writeFileSync(join(root,name),bytes)
    return createHash('sha256').update(bytes).digest('hex')
  }
  const data=structuredClone(fixture)
  data.mode='historical'
  data.datasetVersion='test-local'
  for(const k of ['forms','senses','attestations'])data[k]=data[k].slice(0,2)
  data.concepts=data.concepts.slice(0,1)
  data.evidence=data.evidence.slice(0,3)
  data.evidence[2].kind='argument'
  data.sources[0].url='https://source.example/doc'
  data.continuities=[]
  const rel=data.relations[0]
  delete rel.geographicSupport
  Object.assign(rel,{to:'a.2',kind:'translation',support:['e.3']})
  data.relations=[rel]
  Object.assign(data.attestations[1],{place:null,date:{lo:null,hi:null,precision:'unknown',
    label:'undated',basis:'synthetic',note:'no dated record'}})
  for(const k of tables)for(const item of data[k])item.review='draft'

  const reviewer='Synthetic', reviewDate='2000-01-01'
  const allowedClaims=['a.1','a.2','r.1']
  const records=[]
  function grant(table,i,scope,fields,dependencies,requiredBy,extra) {
    const {id,rev}=data[table][i]
    records.push({table,id,rev,decision:'APPROVE_LIMITED',scope,allowedFields:fields.split(' '),
      dependencies,requiredBy:[...requiredBy],...extra})
  }
  grant('concepts',0,'LABEL_ONLY','labels',[],allowedClaims)
  grant('sources',0,'ATTRIBUTION_LINK_ONLY','title edition credit url',[],allowedClaims,
    {url:data.sources[0].url,rights:'excerpt'})
  for(const i of [0,1,2]) {
    const e=data.evidence[i], by=i===2?['r.1']:[allowedClaims[i],'r.1']
    grant('evidence',i,'EXACT_FRAGMENT_AND_WORKING_TRANSLATION','kind language original translation translator',
      [e.sourceId,e.conceptId],by,{sourceId:e.sourceId,role:e.kind,locator:e.locator,displayLocator:'safe'})
    if(i===2)continue
    const a=data.attestations[i]
    grant('forms',i,'LABEL_ONLY','text language',[],by,{usageNote:'withheld Latn'})
    grant('senses',i,'LABEL_ONLY','community definition language',['c.t'],by)
    grant('attestations',i,'DATED_USAGE_ONLY','date status rationale'+(i?'':' place.label place.role place.note'),
      [a.formId,a.senseId,e.id],by,{limit:'test only'})
  }
  grant('relations',0,'DOCUMENT_TRANSLATION_ONLY','kind direction date rationale status',
    ['a.1','a.2','e.3'],['r.1'],{from:rel.from,to:rel.to,kind:rel.kind,direction:rel.direction,
      limit:'paired test only',showTogether:['a.1','a.2','e.3']})
  const pkg={path:'demo',datasetVersion:data.datasetVersion,reviewer,reviewDate,allowedClaims,records}
  const manifest={manifestVersion:'1.0.0',scope:'LOCAL_CURATORIAL_REVIEW_ONLY',publishApproved:false,
    reviewer,reviewDate,overall:'PARTIAL',defaultDecision:'HOLD',reviewInputs:{memo:write('memo','note')},
    packages:[pkg],policy:{mode:'historical',schemaVersion:'1.0.0',unlisted:'HOLD',openEndLabel:'unverified',
      requireAllDependencies:true,requireExactBytes:true,requireApprovalOnPath:true,
      requireEndpointsVisible:true,requireDirectEvidence:true,denyDraftInProduct:true,hideOnMissingContext:true,
      key:['datasetVersion','sha256','id','rev'],internalDateOnly:['lo','hi','precision'],
      dateFields:['label','basis','note'],attribution:['credit','title','edition','url','locator','translator_if_present'],
      deny:['image_copy','external_publication','geographic_edge','map_pin','inferred_edge',
        'chronology_as_lineage','first_use','continuity','extinction','revival']}}
  const config={root,manifest:'manifest',report:'report',reportHash:write('report','test'),
    inputs:'.',focus:{[data.datasetVersion]:['r.1']}}
  function lock() {
    pkg.sha256=write(pkg.path,data)
    config.manifestHash=write(config.manifest,manifest)
    return [join(root,'config'),write('config',config)]
  }
  return {lock,data,pkg,manifest,config,write,row:id=>records.find(r=>r.id===id)}
}
