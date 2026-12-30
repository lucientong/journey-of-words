// Only ordering and grouping leave this module. Numerical date bounds stay internal.
export function arrange(units,details,groups=[]) {
  const same=(a,b)=>a.version===b.version && a.digest===b.digest
  const info=u=>details.get(u)
  const times=units.map(u=>info(u).date)
  const years=[...new Set(times.filter(t=>t.lo!=null && t.lo===t.hi).map(t=>t.lo))].sort((a,b)=>a-b)
  for(const u of units) {
    const d=info(u).date
    u.moment=d.lo==null && d.hi==null?'undated':
      d.lo!=null && d.lo===d.hi?years.indexOf(d.lo):'bounds'
  }
  // An editorial comparison selects existing, independently approved relations.
  // Membership never follows a spelling, shared year or geographic proximity.
  for(const {version,choices} of groups) {
    const requireMatch=ok=>{if(!ok) throw Error('Invalid comparison context')}
    const find=id=>units.find(u=>u.version===version && u.id===id)
    const pairs=choices.map(c=>find(c.id))
    requireMatch(pairs.length===2 && new Set(pairs).size===2 && pairs.every(u=>u?.relation))
    const first=pairs[0]
    const endpoints=[find(info(first).from),...pairs.map(u=>find(info(u).to))]
    const members=[...endpoints,...pairs]
    requireMatch(new Set(endpoints).size===3 && members.every(u=>u && !u.reading &&
      same(u,first) && u.focus===first.focus && u.moment===first.moment &&
      u.topic.zh===first.topic.zh && u.topic.en===first.topic.en) &&
      pairs.every(u=>info(u).from===endpoints[0].id) && endpoints.every(u=>!u.relation))
    const anchors=choices.map(c=>c.anchor)
    requireMatch(typeof first.moment==='number' && new Set(anchors).size===2 && pairs.every((u,i)=>
      anchors.every(a=>info(u).together.includes(a)) && info(u).support.includes(anchors[i])))
    const ids=[...new Set([...anchors,...members.flatMap(u=>info(u).evidence)])]
    const citations=ids.map(id=>{
      const u=members.find(item=>info(item).evidence.includes(id))
      requireMatch(u && u.citations[info(u).evidence.indexOf(id)])
      return u.citations[info(u).evidence.indexOf(id)]
    })
    requireMatch(citations[0].source.url===citations[1].source.url)
    const bind=(u,claim)=>{
      const refs=claim.refs.map(n=>ids.indexOf(info(u).evidence[n-1])+1)
      requireMatch(claim.limit && refs.length && refs.every(n=>n>0))
      return {...claim,refs}
    }
    const reading={
      usages:endpoints.map(u=>bind(u,u.usages[0])),
      choices:pairs.map((u,i)=>({id:u.id,anchor:i+1,claim:bind(u,u.relation)})),
      citations
    }
    for(const u of members) u.reading=reading
  }
  return units
}
