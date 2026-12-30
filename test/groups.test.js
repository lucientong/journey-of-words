import test from 'node:test'
import assert from 'node:assert/strict'
import {offline} from '../scripts/exhibit/offline.js'
import {projectGroups,requiredMembers} from '../scripts/exhibit/groups.js'
import {exhibitSample} from './exhibit-sample.js'
import {groupedSample} from './groups-sample.js'

test('independently projected groups preserve shared evidence, bounds and every endpoint',t=>{
  const first=exhibitSample(t)
  const args=first.lock(), extra=groupedSample(t,first.config.manifestHash).seal()
  const original=offline(...args)
  const both=offline(...args,extra)
  assert.deepEqual(original,offline(...args))
  assert.deepEqual(both,offline(...args,extra))
  const parse=files=>JSON.parse(files.get('index.html').split('id="snapshot">')[1].split('</script>')[0])
  const units=parse(both).units
  assert.deepEqual(units.slice(0,3),parse(original).units)
  assert.equal(units.length,8)
  for(const u of units.slice(3)){
    assert.equal(u.links.length,2)
    assert.equal(u.usages.length,3)
    assert.equal(u.citations.length,3)
    assert.deepEqual(u.links[0].claim.refs,u.links[1].claim.refs)
    assert.notDeepEqual(u.links[0].endpoints,u.links[1].endpoints)
    if(u.relation){
      assert.equal(u.moment,'upper')
      assert.deepEqual(u.endpoints,u.usages.slice(0,2).map(a=>a.form.text))
    }
    if(u.id==='a.2')assert.equal(u.moment,'undated')
    assert.doesNotMatch(JSON.stringify(u),/"(sourceRecord|original|translation|translator|place|from|to|lo|hi|support|dependencies)"\s*:/)
  }
})

test('an unavailable member blocks the entire shared reading from every entry',t=>{
  const {group,row}=groupedSample(t,'first')
  for(const id of group.claims){
    assert.equal(requiredMembers(group,id,row).size,group.displayClosure.length)
    for(const k of group.displayClosure)
      assert.throws(()=>requiredMembers(group,id,key=>key===k?null:row(key)),/unavailable/)
  }
})

test('mixed input, missing qualifiers, hidden endpoints and altered timelines fail closed',t=>{
  for(const change of [
    s=>s.config.firstReview='other',
    s=>s.manifest.publicBuildApproved=true,
    s=>s.manifest.policy.combinePackages=true,
    s=>s.manifest.policy.requireFreeAccess=false,
    s=>s.map.publishApproved=true,
    s=>s.input.mapping[0].sourceRev++,
    s=>s.prior.packages[0].records[0].decision='HOLD',
    s=>s.pkg.includedInFirstSelection=true,
    s=>s.group.limit.en='',
    s=>s.group.displayClosure.pop(),
    s=>s.group.claims.pop(),
    s=>s.group.decision='HOLD',
    s=>s.row('a.1').requiredBy.pop(),
    s=>s.row('a.2').limit.zh='changed',
    s=>s.row('a.2').timeline='SOURCE_EDITION_ONLY',
    s=>s.row('r.1').from='a.3',
    s=>s.row('r.1').timeline='SOURCE_EDITION_ONLY',
    s=>s.row('r.2').showTogether.pop(),
    s=>s.row('r.2').sourceRecord.sha256='other',
    s=>s.row('e.3').allowedFields.push('original'),
    s=>s.data.evidence[0].translation={zh:'test'},
    s=>s.data.sources[0].url=s.row('d.demo').url='https://user@example.com/'
  ]){
    const s=groupedSample(t,'first')
    change(s)
    const {config,pin}=s.seal()
    assert.throws(()=>projectGroups(config,pin,'first'),/refused/,String(change))
  }
  for(const file of ['source','map','prior','report','manifest','demo','config']){
    const s=groupedSample(t,'first'), {config,pin}=s.seal()
    s.write(file,'changed')
    assert.throws(()=>projectGroups(config,pin,'first'),/digest/)
  }
})
