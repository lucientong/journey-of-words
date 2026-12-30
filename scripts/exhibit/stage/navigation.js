// Bind ONLY projected, individually reviewed controls. The review IDs and
// internal relation fields must never be used as browser geometry.
import {join} from 'node:path'
import {pinned} from '../project.js'

export function navigation(config,pin,units,review,offset=0){
  const cfg=JSON.parse(pinned(config,pin))
  const manifest=JSON.parse(pinned(join(cfg.root,cfg.manifest),cfg.manifestHash))
  const requireMatch=ok=>{if(!ok)throw Error('Unresolved exhibit navigation')}
  const matches=manifest.packages.filter(p=>p.datasetVersion===units[0]?.version&&p.sha256===units[0]?.digest)
  requireMatch(matches.length===1&&cfg.manifestHash===review)
  const pkg=matches[0],grants=new Map(pkg.records.map(g=>[g.id,g]))
  const slots=new Map(units.map((u,i)=>[u.id,i]))
  requireMatch(slots.size===units.length&&units.length===pkg.allowedClaims.length)
  return units.flatMap((u,i)=>{
    const g=grants.get(u.id)
    requireMatch(u.version===pkg.datasetVersion&&u.digest===pkg.sha256&&
      (u.review??review)===review&&u.rev===g?.rev&&g.decision==='CONTENT_ONLY'&&
      pkg.allowedClaims.includes(u.id)&&g.table===(u.relation?'relations':'attestations'))
    if(!u.relation)return []
    requireMatch(g.direction==='forward'&&g.kind==='translation'&&g.from!==g.to&&u.endpoints.length===2)
    const ports=[g.from,g.to].map((id,k)=>{
      const slot=slots.get(id),node=units[slot]
      requireMatch(node&&!node.relation&&node.topic.zh===u.topic.zh&&node.topic.en===u.topic.en&&
        g.displayClosure.includes(id)&&g.dependencies.includes(id)&&
        node.usages[0].form.text===u.endpoints[k]&&
        node.usages[0].form.language===u.usages[k].form.language&&
        node.usages[0].sense.definition.zh===u.usages[k].sense.definition.zh&&
        node.usages[0].sense.definition.en===u.usages[k].sense.definition.en)
      return slot+offset
    })
    return [[i+offset,...ports]]
  })
}
