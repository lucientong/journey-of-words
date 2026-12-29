import test from 'node:test'
import assert from 'node:assert/strict'
import { tables } from '../src/model.js'
import { validate } from '../scripts/validate.js'
import { preflightHistorical } from '../scripts/review.js'
import { loadCatalog } from '../scripts/curation/catalog.js'
import { sample } from './curation-sample.js'

test('preview projects complete units, omits internal fields and cannot authorize production',t=>{
  const {lock,data,manifest}=sample(t)
  const catalog=loadCatalog(...lock())
  assert.equal(catalog.units.length,3)
  const pair=catalog.units.find(u=>u.focus)
  assert.equal(pair.usages.length,2)
  assert.equal(pair.citations.length,3)
  assert.equal(pair.usages[1].date.label,'undated')
  assert.equal(pair.usages[1].place,undefined)
  const serialized=JSON.stringify(catalog)
  assert.doesNotMatch(serialized,/"(lo|hi|precision|lat|lon|script|reading|reviewed|intro|provenance)"|Latn/)
  for(const e of data.evidence) {
    assert.ok(serialized.includes(e.original))
    assert.ok(!serialized.includes(e.locator))
  }
  assert.throws(()=>validate(data),/Historical import disabled/)
  assert.throws(()=>preflightHistorical(data,manifest))
  assert.ok(tables.every(k=>data[k].every(row=>row.review==='draft')))
})

test('each exact byte pin is independently required',t=>{
  for(const path of ['config','report','manifest','memo','demo']) {
    const {lock,write}=sample(t), args=lock()
    write(path,'changed')
    assert.throws(()=>loadCatalog(...args),/byte digest/)
  }
})

test('even re-pinned invalid inputs cannot omit context or widen permitted fields',t=>{
  for(const change of [
    x=>x.manifest.publishApproved=true,
    x=>x.manifest.policy.requireEndpointsVisible=false,
    x=>x.pkg.datasetVersion='other',
    x=>x.pkg.allowedClaims.pop(),
    x=>x.row('e.3').decision='HOLD',
    x=>x.row('a.2').rev++,
    x=>x.row('a.1').requiredBy.pop(),
    x=>x.row('r.1').dependencies.pop(),
    x=>x.row('r.1').showTogether.push('f.1'),
    x=>x.row('r.1').direction='reverse',
    x=>x.row('a.1').limit='',
    x=>x.row('e.1').role='argument',
    x=>x.row('e.1').locator='other',
    x=>x.row('e.1').displayLocator='',
    x=>x.row('e.1').allowedFields.push('note'),
    x=>x.row('e.1').allowedFields.pop(),
    x=>x.row('d.demo').url=x.data.sources[0].url='https://user@source.example/',
    x=>x.row('d.demo').rights=x.data.sources[0].rights='link_only',
    x=>x.data.evidence[0].review='reviewed',
    x=>x.data.evidence[0].translator=null,
    x=>x.data.attestations[0].date.lo=102,
    x=>x.row('e.1').role=x.data.evidence[0].kind='argument',
    x=>x.pkg.records.pop()
  ]) {
    const x=sample(t)
    change(x)
    assert.throws(()=>loadCatalog(...x.lock()),/Local review refused/,String(change))
  }
})

test('comparison config cannot manufacture a second approved relation',t=>{
  const {config,lock}=sample(t)
  config.comparisons=[{version:'test-local',choices:[{id:'r.1',anchor:'e.3'},{id:'r.1',anchor:'e.2'}]}]
  assert.throws(()=>loadCatalog(...lock()),/Invalid comparison/)
})

test('two explicit readings retain every citation and reject broken context',async()=>{
  const {arrange}=await import('../scripts/curation/readings.js')
  function inputs(){
    const version='mock',topic={zh:'甲',en:'Test'}
    const list=[],details=new Map()
    const choices=[{id:'r.1',anchor:'e.4'},{id:'r.2',anchor:'e.5'}]
    const together=choices.map(c=>c.anchor)
    for(let i=1;i<=5;i++){
      const pair=i>3
      const evidence=pair?together:['e.'+i]
      const item={version,digest:'test',topic,id:pair?'r.'+(i-3):'a.'+i,focus:true,
        usages:[{limit:'usage',refs:[1]}],
        citations:evidence.map(key=>({locator:key,source:{url:'https://source.example/'}}))}
      if(pair)item.relation={refs:[1,2],limit:'relation'}
      list.push(item)
      details.set(item,{date:{lo:100,hi:100},evidence,from:'a.1',to:'a.'+(i-2),together,support:['e.'+i]})
    }
    return [list,details,[{version,choices}]]
  }
  const units=arrange(...inputs())
  for(const u of units) {
    assert.equal(u.reading.usages.length,3)
    assert.equal(u.reading.citations.length,5)
    for(const c of u.reading.choices)assert.equal(u.reading.citations[c.anchor-1].locator,c.id==='r.1'?'e.4':'e.5')
  }
  for(const change of [
    (list,meta)=>meta.get(list[3]).together=[],
    (list,meta)=>meta.get(list[3]).support=[],
    (list,meta)=>meta.get(list[2]).date.lo=null,
    list=>list[2].digest='other',
    list=>list[1].usages[0].limit='',
    list=>list[4].relation.refs=[0],
    list=>list.splice(0,1)
  ]) {
    const args=inputs()
    change(...args)
    assert.throws(()=>arrange(...args),/Invalid comparison/)
  }
})
