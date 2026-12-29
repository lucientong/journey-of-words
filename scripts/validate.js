import Ajv from 'ajv'
import { readFileSync } from 'node:fs'
import { tables, indexOf, feasible, sourceURL } from '../src/model.js'

const schema = JSON.parse(readFileSync(new URL('../schema/exhibit.json',import.meta.url)))
const structure = new Ajv({allErrors:true}).compile(schema)

export function validate(data) {
  if (data?.mode !== 'synthetic') throw Error(data?.datasetVersion+' / mode / Historical import disabled')
  return validateRecords(data)
}

// Structural and cross-record checks alone never authorize an export.
export function validateRecords(data) {
  function fail(item,field,reason) {
    throw Error([data?.datasetVersion,item?.id,field,reason].join(' / '))
  }
  if (!structure(data)) {
    const e = structure.errors[0]
    const [,key,i] = e.instancePath.split('/')
    fail(data?.[key]?.[i],e.instancePath, e.message + ' ' + JSON.stringify(e.params))
  }
  const by = indexOf(data)
  const seen = new Set()
  function refs(item,field) {
    return [item[field]].flat().map(id => {
      if (id === item.id || !by.has(id)) fail(item,field,'missing or self reference ' + id)
      return by.get(id)
    })
  }
  for (const item of tables.flatMap(k => data[k])) {
    if (seen.has(item.id)) fail(item,'id','duplicate')
    seen.add(item.id)
    if (item.review !== 'reviewed') fail(item,'review','not reviewed')
    const d = item.date
    if (d && (d.lo !== null && d.hi !== null && d.lo > d.hi ||
        d.precision === 'exact' && d.lo !== d.hi ||
        [d.lo,d.hi].some(y => y !== null && !Number.isSafeInteger(y)))) fail(item,'date','invalid bounds')
    if (item.language && !/^x-([a-z0-9]{1,8}-)*[a-z0-9]{1,8}$/i.test(item.language)) {
      try { Intl.getCanonicalLocales(item.language) }
      catch { fail(item,'language','invalid language tag') }
    }
    if (item.conceptId) refs(item,'conceptId')
  }
  for (const source of data.sources) {
    if (source.rights === 'uncleared') fail(source,'rights','uncleared')
    if (source.url && !sourceURL(source.url)) fail(source,'url','unsafe')
  }
  for (const e of data.evidence) {
    const [source] = refs(e,'sourceId')
    if (!!e.translation !== !!e.translator) fail(e,'translation','translator pairing')
    if (source.rights === 'link_only' && (e.original || e.translation)) fail(e,'original','link only')
    if (source.rights === 'excerpt' && e.kind === 'passage' && !e.original) fail(e,'original','missing passage')
  }
  for (const x of [...data.attestations,...data.continuities,...data.relations]) {
    const support = refs(x,'support'), counter = refs(x,'counter')
    const geo = x.geographicSupport ? refs(x,'geographicSupport') : []
    const alternatives = refs(x,'alternatives')
    if (support.some(e => counter.includes(e) || e.kind === 'context' ||
        e.kind === 'negative' && x.kind !== 'evidence_gap')) fail(x,'support','ineligible evidence')
    if (x.status === 'contested' && !counter.length && !alternatives.length) fail(x,'counter','missing dissent')
    if (alternatives.some(y => !y.alternatives.includes(x.id) || y.status !== 'contested' ||
        x.status !== 'contested' || !y.support.length)) fail(x,'alternatives','unpaired contest')
    let sense
    if (x.from) {
      const [a] = refs(x,'from'), [b] = refs(x,'to')
      sense = by.get(a.senseId)
      if (a === b || sense.conceptId !== by.get(b.senseId).conceptId) fail(x,'to','incompatible endpoints')
      if (x.direction === 'forward' && !feasible(a.date,x.date,b.date)) fail(x,'date','impossible order')
      if (geo.some(e => e.kind !== 'argument' || support.includes(e) || counter.includes(e)))
        fail(x,'geographicSupport','independent argument required')
      if (x.kind === 'split' || x.kind === 'merge') {
        const group = data.relations.filter(y => y.groupId === x.groupId)
        const shared = x.kind === 'split' ? 'from' : 'to'
        const distinct = shared === 'to' ? 'from' : 'to'
        if (group.length < 2 || group.some(y => y.kind !== x.kind || y[shared] !== x[shared]) ||
          new Set(group.map(y => y[distinct])).size !== group.length) fail(x,'groupId','incomplete branch')
      }
      if (x.earlierRelationIds) {
        const previous = refs(x,'earlierRelationIds')
        const language = id => by.get(by.get(id).formId).language
        if (x.kind !== 'reborrowing' || previous.some(y => y.status !== 'documented' ||
          !['lexical_borrowing','semantic_borrowing','reborrowing','calque'].includes(y.kind) ||
          y.direction !== 'forward' || y.date.hi === null || x.date.lo === null || y.date.hi >= x.date.lo ||
          by.get(by.get(y.from).senseId).conceptId !== sense.conceptId) ||
          language(previous[0].from) !== language(x.to) || language(previous.at(-1).to) !== language(x.from) ||
          previous.slice(1).some((y,i) => language(previous[i].to) !== language(y.from) ||
            y.date.lo === null || previous[i].date.hi >= y.date.lo)) fail(x,'earlierRelationIds','invalid return')
      }
    } else {
      const [form] = refs(x,'formId')
      sense = refs(x,'senseId')[0]
      if (sense.language !== form.language) fail(x,'formId','language mismatch')
      if (x.anchors) {
        const anchors = refs(x,'anchors')
        if (anchors.some(a => a.formId !== form.id || a.senseId !== sense.id)) fail(x,'anchors','mismatch')
        if (x.status==='documented' && anchors.some(a=>a.status!=='attested'))
          fail(x,'anchors','unconfirmed anchor')
        if (x.kind==='continued_use' && x.status==='documented' && data.continuities.some(y=>
          y.kind==='documented_break' && y.status==='documented' && y.formId===x.formId &&
          y.senseId===x.senseId && y.scope===x.scope &&
          Math.max(x.date.lo??-Infinity,y.date.lo??-Infinity)<=Math.min(x.date.hi??Infinity,y.date.hi??Infinity)))
          fail(x,'scope','contradictory continuity')
        if (x.kind === 'revival' && !anchors.some(a => anchors.some(b => a.date.hi !== null &&
            b.date.lo !== null && a.date.hi < b.date.lo))) fail(x,'anchors','missing early and late examples')
      } else if (!support.some(e => e.kind === 'passage' && e.language === form.language)) {
        fail(x,'support','passage required')
      }
    }
    if ([...support,...counter,...geo].some(e => e.conceptId !== sense.conceptId)) fail(x,'support','wrong concept')
    if (x.kind && x.kind !== 'evidence_gap' && !support.some(e => e.kind === 'argument'))
      fail(x,'support','argument required')
  }
  return data
}
