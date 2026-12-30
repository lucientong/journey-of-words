import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {offline} from '../scripts/exhibit/offline.js'
import {navigation} from '../scripts/exhibit/stage/navigation.js'
import {loadProposal} from '../scripts/exhibit/project.js'
import {contextSample} from './exhibit-sample.js'
import {groupedSample} from './groups-sample.js'

const snapshot=files=>JSON.parse(files.get('index.html').split('id="snapshot">')[1].split('</script>')[0])

test('immersive projection keeps both reviewed slices and distinct same-spelling endpoints', t=>{
  const s=contextSample(t),args=s.lock()
  const extra=groupedSample(t,s.config.manifestHash).seal()
  const legacy=offline(...args,extra)
  const files=offline(...args,extra,'stage')
  assert.deepEqual(files,offline(...args,extra,'stage'))
  assert.deepEqual(legacy,offline(...args,extra))
  const prior=snapshot(legacy),current=snapshot(files)
  assert.equal(current.synthetic,false)
  assert.equal(prior.navigation,undefined)
  assert.deepEqual(current.units,prior.units)
  assert.equal(current.navigation.length,3)
  for(const [i,x,y] of current.navigation){
    const [edge,a,b]=[i,x,y].map(j=>current.units[j])
    assert.equal(edge.version,a.version)
    assert.equal(a.digest,b.digest)
    assert.equal(a.id,'a.1')
    assert.equal(b.id,edge.id==='r.1'?'a.2':'a.3')
    assert.deepEqual(edge.endpoints,[a.usages[0].form.text,b.usages[0].form.text])
    assert.ok(!a.relation&&!b.relation)
  }
  assert.doesNotMatch(JSON.stringify(current),/"(from|to|original|translation|dependencies|place|sourceRecord)":/)
  assert.ok([...files.values()].reduce((n,text)=>n+gzipSync(text).length,0)<200*1024)
})

test('an unresolved, changed or cross-slice control cannot acquire a visual relation',t=>{
  const args=contextSample(t).lock()
  const {units,review}=loadProposal(...args)
  for(const mutate of [
    list=>list.pop(),
    list=>list.push(list[0]),
    list=>list[0].rev++,
    list=>list[0].version='other',
    list=>list[0].digest='0'.repeat(64),
    list=>list[1].topic.en='unrelated',
    list=>list[1].usages[0].form.language='x-new',
    list=>list[1].usages[0].sense.definition.zh='changed',
    list=>list.find(u=>u.relation).endpoints[1]='Context'
  ]){
    const copy=JSON.parse(JSON.stringify(units))
    mutate(copy)
    assert.throws(()=>navigation(...args,copy,review),/Unresolved/,String(mutate))
  }
  assert.throws(()=>navigation(...args,units,'wrong'),/Unresolved/)
  assert.throws(()=>offline(args[0],'wrong',undefined,'stage'),/digest/)
})
