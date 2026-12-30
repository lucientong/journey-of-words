// Build-time preflight only. No research directory traversal or record promotion.
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { indexOf, tables } from '../src/model.js'
import { validateRecords } from './validate.js'

// Only an independently checked manifest digest may be added here in a future
// code review. A data file cannot grant its own publisher permission.
const approvedManifests = new Map()
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')

const references = ['conceptId','sourceId','formId','senseId','from','to','anchors',
  'support','counter','alternatives','geographicSupport','earlierRelationIds']

function dependencyIds(roots,by,groups) {
  const ids=new Set(roots)
  // A Set handles reciprocal readings and grouped branches without recursion.
  for (const id of ids) {
    const record=by.get(id)
    assert.ok(record,'Unknown review dependency '+id)
    for (const field of references) {
      for (const ref of [record[field]??[]].flat()) ids.add(ref)
    }
    if (record.groupId) for (const peer of groups.get(record.groupId)) ids.add(peer)
  }
  return [...ids].sort()
}

// Input is a proposed reviewed bundle, never a mixture of draft and reviewed rows.
// Return identifiers and fingerprints only, never source text or reviewer details.
export function reviewPlan(data,roots) {
  validateRecords(data)
  assert.ok(Array.isArray(roots) && roots.length && new Set(roots).size===roots.length,'Invalid roots')
  const by=indexOf(data)
  const groups=new Map()
  for (const r of data.relations) if (r.groupId) {
    if (!groups.has(r.groupId)) groups.set(r.groupId,[])
    groups.get(r.groupId).push(r.id)
  }
  for (const id of roots) assert.ok(typeof id==='string' && /^[aerk]\./.test(id),'Invalid root '+id)
  const ids=dependencyIds(roots,by,groups)
  const included=new Set(ids)
  const selected={schemaVersion:data.schemaVersion,datasetVersion:data.datasetVersion,mode:data.mode}
  for (const key of tables) selected[key]=data[key].filter(x=>included.has(x.id))
  assert.equal(selected.concepts.length,1,'Select a single concept per exhibit')
  validateRecords(selected)
  const records=ids.map(id=>{
    const item=by.get(id)
    const scope=item.rights ?? (item.sourceId ? by.get(item.sourceId).rights : 'display')
    return {id,rev:item.rev,scope,dependencies:digest(dependencyIds([id],by,groups).map(k=>by.get(k)))}
  })
  return {
    schemaVersion:data.schemaVersion,datasetVersion:data.datasetVersion,mode:data.mode,
    packageDigest:digest(data),roots:[...roots].sort(),records,
    excluded:[...by.keys()].filter(id=>!included.has(id)).sort()
  }
}

export function checkManifest(data,manifest) {
  const plan=reviewPlan(data,manifest?.roots)
  const {approvals,...header}=manifest
  const {excluded,records,...binding}=plan
  assert.deepEqual(header,binding,'Manifest does not match the reviewed bundle')
  assert.ok(Array.isArray(approvals) && approvals.length===records.length,'Incomplete approval list')
  const expected=new Map(records.map(r=>[r.id,r]))
  for (const {reviewer,date,decision,...row} of approvals) {
    assert.ok(expected.has(row.id),'Duplicate or unlisted approval '+row.id)
    assert.deepEqual(row,expected.get(row.id),'Stale revision, dependency or scope '+row.id)
    assert.ok(typeof reviewer==='string' && reviewer.trim() && decision==='approved','Invalid review '+row.id)
    assert.ok(typeof date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date),'Invalid review date '+row.id)
    expected.delete(row.id)
  }
  return {included:records.map(r=>r.id),excluded}
}

// Even a well-formed manifest is untrusted until the independent pin exists.
// No manifest, including a simulated approval, enables the synthetic site to publish history.
export function preflightHistorical(data,manifest) {
  assert.equal(data.mode,'historical','Expected historical mode')
  const result=checkManifest(data,manifest)
  assert.equal(approvedManifests.get(data.datasetVersion),digest(manifest),'No independent approval for this manifest')
  return result
}
