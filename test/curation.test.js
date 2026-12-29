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
