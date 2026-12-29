import test from 'node:test'
import assert from 'node:assert/strict'
import {exhibitSample} from './exhibit-sample.js'
import {buildPreview} from '../scripts/exhibit/build.js'
import {loadCatalog} from '../scripts/curation/catalog.js'
import {validate} from '../scripts/validate.js'
import {preflightHistorical} from '../scripts/review.js'

test('proposal produces a deterministic, link-only in-memory snapshot, never a release',t=>{
  const s=exhibitSample(t), args=s.lock()
  const routes=buildPreview(...args)
  assert.deepEqual(routes,buildPreview(...args))
  const raw=routes.get('/catalog.json')[1]
  assert.doesNotMatch(raw,/"(original|translation|translator|place|lat|lon|rights|lo|hi|precision|reviewInputs|provenance|intro)"\s*:/)
  const {units}=JSON.parse(raw)
  assert.equal(units.length,3)
  assert.equal(units[1].moment,'undated')
  assert.equal(units[2].usages.length,2)
  assert.equal(units[2].citations.length,3)
  assert.throws(()=>validate(s.data))
  assert.throws(()=>preflightHistorical(s.data,s.manifest))
  assert.throws(()=>loadCatalog(...args))
  for(const file of ['demo','manifest','memo','config']){
    const x=exhibitSample(t),locked=x.lock()
    x.write(file,'changed')
    assert.throws(()=>buildPreview(...locked),/digest/)
  }
})

test('every required member must survive the forward and reverse closure checks',t=>{
  const initial=exhibitSample(t)
  for(const id of initial.pkg.allowedClaims)for(const key of initial.row(id).displayClosure){
    const x=exhibitSample(t)
    x.row(id).displayClosure=x.row(id).displayClosure.filter(v=>v!==key)
    assert.throws(()=>buildPreview(...x.lock()),/closure/)
    const y=exhibitSample(t)
    y.row(key).requiredBy=y.row(key).requiredBy.filter(v=>v!==id)
    assert.throws(()=>buildPreview(...y.lock()),/reverse/)
  }
})

test('re-pinning cannot elevate a draft or mix supplement, local-only and proposal rights',t=>{
  for(const change of [
    s=>s.manifest.scope='LOCAL_CURATORIAL_REVIEW_ONLY',
    s=>s.manifest.publishApproved=true,
    s=>s.manifest.requiresUserReleaseApproval=false,
    s=>s.manifest.policy.combinePackages=true,
    s=>s.manifest.policy.requireShowTogether=false,
    s=>s.pkg.selection='SUPPLEMENT_ONLY',
    s=>s.pkg.datasetVersion='other',
    s=>s.row('a.1').rev++,
    s=>s.row('a.1').showTogether.push('missing'),
    s=>s.row('a.1').decision='HOLD',
    s=>s.row('r.1').to='a.1',
    s=>s.row('a.2').limit='',
    s=>s.row('e.1').allowedFields.push('original'),
    s=>s.row('e.1').dependencies.pop(),
    s=>s.row('e.1').locator='stale',
    s=>s.data.evidence[0].original='forbidden',
    s=>s.data.evidence[0].translation={zh:'禁止'},
    s=>s.data.evidence[0].review='reviewed',
    s=>s.data.sources[0].url=s.row('d.demo').url='https://user@invalid.example/',
    s=>s.data.sources[0].rights=s.row('d.demo').rights='excerpt'
  ]){
    const s=exhibitSample(t)
    change(s)
    assert.throws(()=>buildPreview(...s.lock()),/Preview refused/,String(change))
  }
})

test('offline snapshot preserves context without converting it into an endpoint',async t=>{
  const {contextSample}=await import('./exhibit-sample.js')
  const {offline}=await import('../scripts/exhibit/offline.js')
  const s=contextSample(t)
  s.data.forms[0].text='</script><script>alert(1)</script>'
  const args=s.lock()
  const pair=JSON.parse(buildPreview(...args).get('/catalog.json')[1]).units.find(u=>u.relation)
  assert.deepEqual(pair.endpoints,s.data.forms.slice(0,2).map(f=>f.text))
  assert.equal(pair.usages[2].form.text,'Context')
  const files=offline(...args)
  assert.deepEqual(files,offline(...args))
  assert.deepEqual([...files.keys()],['index.html','NOTICE.txt','LICENSE'])
  assert.ok(!files.get('index.html').includes(s.data.forms[0].text))
  s.row('r.1').to='a.3'
  assert.throws(()=>offline(...s.lock()),/pair/)
})
