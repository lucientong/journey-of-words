export const tables = ['concepts','forms','senses','sources','evidence','attestations','relations','continuities']
export const indexOf = data => new Map(tables.flatMap(key => data[key].map(item => [item.id,item])))
export const bounded = date => date.lo !== null && date.hi !== null
export const point = p => p?.precision === 'point' && ['use','publication'].includes(p.role)
export const yearIndex = y => y < 0 ? y + 1 : y
export const feasible = (a,r,b) =>
  Math.max(a.lo ?? -Infinity,r.lo ?? -Infinity) <= Math.min(b.hi ?? Infinity,r.hi ?? Infinity)

export function timeState({lo,hi}, start, end) {
  if (lo === null && hi === null) return 'unknown'
  if (lo > end && lo !== null || hi < start && hi !== null) return 'outside'
  if (lo === null || hi === null || lo < start || hi > end) return 'possible'
  return 'inside'
}

// Called only on validated packages. A hidden endpoint can never be bypassed.
export function edgeStyle(edge, visible, hypotheses = false, end = Infinity, start = -Infinity) {
  const a = visible.get(edge.from), b = visible.get(edge.to)
  if (!a || !b || edge.direction !== 'forward') return null
  if (![a,b,edge].every(x => x.review === 'reviewed' && timeState(x.date,start,end) === 'inside')) return null
  if (!feasible(a.date,edge.date,b.date)) return null
  if (edge.status !== 'documented') return hypotheses ? 'dashed' : null
  return a.status === 'attested' && b.status === 'attested' ? 'solid' : null
}

export function geographicEdge(edge, visible, end = Infinity, start = -Infinity) {
  if (!edge.geographicSupport?.length || edgeStyle(edge,visible,false,end,start) !== 'solid') return false
  if (!['lexical_borrowing','semantic_borrowing','calque','reborrowing'].includes(edge.kind)) return false
  const {place:a} = visible.get(edge.from), {place:b} = visible.get(edge.to)
  return [a,b].every(p => point(p) && p.role === 'use') &&
    (a.lat !== b.lat || (Math.abs(a.lat) !== 90 && (a.lon-b.lon)%360 !== 0))
}
