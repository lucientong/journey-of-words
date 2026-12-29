import test from 'node:test'
import assert from 'node:assert/strict'
import { validate, validateRecords } from '../scripts/validate.js'
import { checkManifest, reviewPlan, preflightHistorical } from '../scripts/review.js'
import { sourceURL, timeState } from '../src/model.js'
import demo from './fixtures/atlas.json' with {type:'json'}

// Historical-shaped records exist only in this process. No renderer sees them.
function mock() {
  return {...structuredClone(demo),mode:'historical',datasetVersion:'mock-intake-v1'}
}
function simulate(data,roots=['r.1']) {
  const {records,excluded,...header}=reviewPlan(data,roots)
  return {...header,approvals:records.map(record=>({...record,
    date:'2026-12-29',reviewer:'test-only',decision:'approved'}))}
}

test('manifest preflight has no publication authority, even after simulated signoff',()=>{
  const data=mock(), m=simulate(data,['a.1'])
  const report=checkManifest(data,m)
  assert.deepEqual(report.included,['a.1','c.t','d.demo','e.1','f.1','s.1'])
  assert.ok(report.excluded.includes('r.1'))
  assert.throws(()=>preflightHistorical(data,m),/independent approval/)
  assert.throws(()=>validate(data),/Historical import disabled/)
  assert.throws(()=>preflightHistorical(demo,simulate(demo)),/historical mode/)
  assert.throws(()=>checkManifest(data,null))
})
test('manifest covers geography, disputed claims, counterevidence, anchors and sources',()=>{
  const x=mock()
  const result=checkManifest(x,simulate(x,['r.1','r.3','k.2']))
  for (const id of ['e.geo','e.diff','e.other','e.neg','e.read','a.4','a.6','a.7','d.demo']) {
    assert.ok(result.included.includes(id),id)
  }
  assert.deepEqual(checkManifest(x,simulate(x,['e.ctx'])).included,['c.t','d.demo','e.ctx'])
})
test('reciprocal interpretations and whole split groups are atomic',()=>{
  const x=mock(), a=x.attestations[0]
  a.status='contested'
  a.alternatives=['a.alt']
  x.attestations.push({...a,id:'a.alt',alternatives:[a.id]})
  assert.ok(checkManifest(x,simulate(x,['a.1'])).included.includes('a.alt'))
  const d=mock(), edge=d.relations[0]
  Object.assign(edge,{kind:'split',groupId:'pair'})
  d.relations.push({...edge,id:'r.peer',to:'a.4'})
  assert.ok(checkManifest(d,simulate(d)).included.includes('r.peer'))
})
test('every dependency independently rejects draft or rejected status',()=>{
  for (const rec of simulate(mock()).approvals) for (const status of ['draft','rejected']) {
    const d=mock()
    const row=Object.values(d).filter(Array.isArray).flat().find(x=>x.id===rec.id)
    row.review=status
    assert.throws(()=>reviewPlan(d,['r.1']),/not reviewed/)
  }
})
const mutations={
  'missing approval':(_,m)=>m.approvals.pop(),
  'duplicate approval':(_,m)=>m.approvals[1]=m.approvals[0],
  'extra root':(_,m)=>m.roots.push('a.7'),
  'unknown root':(_,m)=>m.roots=['a.none'],
  'different version':(d)=>d.datasetVersion='older',
  'different revision':(d)=>d.sources[0].rev++,
  'changed source without rev bump':d=>d.sources[0].edition+='!',
  'mismatched approval':(_,m)=>m.approvals[0].rev++,
  'wrong rights':(_,m)=>m.approvals.find(a=>a.id==='d.demo').scope='link_only',
  'invalid review date':(_,m)=>m.approvals[0].date='2026-02-29',
  'missing reviewer':(_,m)=>m.approvals[0].reviewer=' ',
  'unapproved':(_,m)=>m.approvals[0].decision='pending',
  'unlisted field':(_,m)=>m.overrides=true,
  'missing source':d=>d.evidence[0].sourceId='d.none',
  'changed source and updated source-only review':(d,m)=>{
    d.sources[0].rev++
    const newManifest=simulate(d)
    m.packageDigest=newManifest.packageDigest
    m.approvals=m.approvals.map(a=>a.id==='d.demo'?newManifest.approvals.find(x=>x.id===a.id):a)
  }
}
for(const [why,mutate] of Object.entries(mutations)) test('reject '+why,()=>{
  const d=mock(), m=simulate(d)
  mutate(d,m)
  assert.throws(()=>checkManifest(d,m))
})
test('untrusted URLs are rejected at both validation and display boundaries',()=>{
  for(const url of ['http://example.org','javascript:alert(1)','data:text/html,test','//example.org',
    'https://alice@example.org','https://example.org:8443','https://example.org\\@bad.org',
    'https://localhost','https://127.1','https://[::1]','https://host.local','https://site.org\n/path',
    'https://bad..org/path','https://malformed.invalid%2ffoo','https://example.org/\u0001']){
    const d=mock()
    d.sources[0].url=url
    assert.equal(sourceURL(url),null,url)
    assert.throws(()=>validateRecords(d),undefined,url)
  }
  const good='https://archive.example.org/book?page=2#note'
  assert.equal(sourceURL(good),good)
})
test('link-only records retain a source reference without excerpt or translation',()=>{
  const d=mock()
  d.sources[0].rights='link_only'
  for(const e of d.evidence) e.original=e.translation=e.translator=null
  assert.ok(checkManifest(d,simulate(d,['a.1'])).included.includes('d.demo'))
  d.evidence[0].translation={zh:'测试'}
  d.evidence[0].translator='测试'
  assert.throws(()=>validateRecords(d),/link only/)
})
test('continuity cannot conflict with a documented break in the same scope',()=>{
  const d=mock(), c=d.continuities[0]
  d.continuities.push({...c,id:'k.other',kind:'documented_break'})
  assert.throws(()=>validateRecords(d),/contradictory/)
  d.continuities.at(-1).scope='Separate sample'
  validateRecords(d)
  d.attestations[1].status='hypothesis'
  assert.throws(()=>validateRecords(d),/unconfirmed anchor/)
})
test('unknown dates and intersecting intervals stay distinct',()=>{
  assert.equal(timeState(undefined,-1,1),'unknown')
  assert.equal(timeState({lo:null,hi:null},1,2),'unknown')
  assert.equal(timeState({lo:-1,hi:1},-1,1),'inside')
  assert.equal(timeState({lo:-1,hi:1},1,2),'possible')
  assert.equal(timeState({lo:null,hi:-1},1,2),'outside')
  assert.equal(timeState({lo:1,hi:null},1,2),'possible')
})
