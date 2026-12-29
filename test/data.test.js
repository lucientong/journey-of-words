import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { validate } from '../scripts/validate.js'
import { edgeStyle, geographicEdge, indexOf, point, yearIndex, timeState } from '../src/model.js'
import { project } from '../src/sphere.js'
import { route } from '../src/globe.js'
import fixture from './fixtures/atlas.json' with {type:'json'}

const clone=()=>structuredClone(fixture)
test('D1 / schema, no inferred edges, background separate',()=>{
  const d=clone()
  assert.equal(validate(d).attestations.length,9)
  d.relations=[];d.continuities=[]
  assert.equal(validate(d).relations.length,0)
  assert.equal(d.evidence.filter(x=>x.kind==='context').length,1)
  assert.equal(yearIndex(1)-yearIndex(-1),1)
})
const bad = {
  'year zero':d=>d.attestations[0].date.lo=0,
  'inverted interval':d=>d.attestations[4].date.lo=190,
  'false exact':d=>d.attestations[0].date.hi++,
  longitude:d=>d.attestations[0].place.lon=200,
  'missing split group':d=>d.relations[0].kind='split',
  'missing prior loan':d=>d.relations[0].kind='reborrowing',
  'missing endpoint':d=>d.relations[0].to='a.404',
  'self edge':d=>d.relations[0].to='a.1',
  'empty evidence':d=>d.relations[0].support=[],
  'context alone':d=>d.relations[0].support=['e.ctx'],
  'passages alone':d=>d.relations[0].support=['e.1','e.3'],
  'shared argument':d=>d.relations[0].geographicSupport=['e.loan'],
  chronology:d=>Object.assign(d.relations[0].date,{lo:190,hi:190}),
  'duplicate id':d=>d.forms[1].id='f.1',
  'no dissent':d=>d.relations[2].counter=[],
  'absence as proof':d=>Object.assign(d.continuities[1],{kind:'documented_break',status:'documented'}),
  'revival with one anchor':d=>Object.assign(d.continuities[0],{kind:'revival',anchors:['a.4']}),
  'wrong anchor':d=>d.continuities[0].anchors=['a.3'],
  'draft source':d=>d.sources[0].review='draft',
  'rejected form':d=>d.forms[0].review='rejected',
  'link only excerpt':d=>d.sources[0].rights='link_only',
  'uncleared source':d=>d.sources[0].rights='uncleared',
  'uncredited translation':d=>d.evidence[0].translator=null,
  'unrecognized field':d=>d.forms[0].unknown=true,
  'unknown schema':d=>d.schemaVersion='1.1.0',
  'insecure URL':d=>d.sources[0].url='http://example.com',
  'historical import':d=>d.mode='historical'
}
for(const [key,mutate] of Object.entries(bad)) test('D2–5 rejects '+key,()=>{
  const d=clone()
  mutate(d)
  assert.throws(()=>validate(d),/synthetic-atlas-01/)
})
test('D6 competing readings, grouped splits and merges',()=>{
  const d=clone()
  const a=d.attestations[0]
  a.status='contested'
  a.alternatives=['a.other']
  d.attestations.push({...a,id:'a.other',alternatives:[a.id]})
  assert.equal(edgeStyle(d.relations[0],indexOf(validate(d))),null)
  for(const kind of ['split','merge']){
    const x=clone()
    const edge=x.relations[0]
    Object.assign(edge,{kind,groupId:'g'})
    x.relations.push({...edge,id:'r.other',...(kind==='split'?{to:'a.4'}:{from:'a.2'})})
    validate(x)
    x.relations.pop()
    assert.throws(()=>validate(x),/groupId/)
  }
})
test('G01 partial endpoint and partial relation suppress both layers',()=>{
  for(const [target,lo,hi] of [['a.1',90,110],['r.1',95,140]]){
    const d=clone(), by=indexOf(d), edge=d.relations[0]
    Object.assign(by.get(target).date,{precision:'range',lo,hi})
    validate(d)
    assert.equal(timeState(by.get(target).date,100,150),'possible')
    assert.equal(edgeStyle(edge,by,false,150,100),null)
    assert.equal(geographicEdge(edge,by,150,100),false)
    assert.equal(edgeStyle(edge,by,false,150,90),'solid')
    assert.equal(geographicEdge(edge,by,150,90),true)
  }
})
test('V2 independent geographic evidence, time and direction gates',()=>{
  const d=clone(), by=indexOf(d)
  const [r,s,h]=d.relations
  delete r.geographicSupport
  validate(d)
  assert.equal(edgeStyle(r,by),'solid')
  assert.equal(geographicEdge(r,by),false)
  assert.equal(edgeStyle(s,by,true,170),null)
  assert.equal(edgeStyle(s,by,true,175),'dashed')
  assert.equal(edgeStyle(s,by,false,175),null)
  assert.equal(edgeStyle(h,by,true),null)
  by.delete('a.1')
  assert.equal(edgeStyle(r,by),null)
  assert.equal(point({role:'archive',precision:'point'}),false)
  assert.equal(point(null),false)
})
test('U1 antimeridian, poles, antipodes and hidden hemisphere',()=>{
  const pts=route({lon:176,lat:5},{lon:-177,lat:8})
  assert.equal(pts.length,49)
  assert.ok(pts.every(p=>Math.abs(p.lon)>=176))
  assert.equal(route({lon:0,lat:0},{lon:180,lat:0}).length,0)
  assert.ok(project(0,0,Math.PI,0)[2]<0)
  assert.ok(project(0,Math.PI/2,0,Math.PI/2)[2]>.9999)
})
test('pinned borderless mask and license',()=>{
  assert.equal(createHash('sha256').update(readFileSync('assets/land.svg')).digest('hex'),
    'd1678b4aa4b1855d3a5cc5b1978238fcb6296b4883f34d65088833798c37e5c9')
  assert.match(readFileSync('assets/NOTICE.txt','utf8'),/Natural Earth. Public domain/)
})
