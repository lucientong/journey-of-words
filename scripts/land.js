// Convert the pinned Natural Earth Land layer to a borderless equirectangular mask.
// Rebuild only when updating geography. Offline builds consume the checked-in SVG.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const input = readFileSync(process.argv[2])
assert.equal(createHash('sha256').update(input).digest('hex'),
  'e874b27a51d146452be360cafb3cc50c86001074a67d534113e6534682f9826b')
const { features } = JSON.parse(input)
const polygons = features.flatMap(({geometry: g}) =>
  g.type === 'Polygon' ? [g.coordinates] : g.coordinates)

function path(ring) {
  // 0.025 degree quantization. Drop duplicate and collinear samples.
  const points = []
  for (const [lon,lat] of ring) {
    const x = Math.round(40 * (180 + lon))
    const y = Math.round(40 * (90 - lat))
    const a = points.at(-2), b = points.at(-1)
    if (b && b[0] === x && b[1] === y) continue
    if (a && (x-a[0])*(y-b[1]) === (y-a[1])*(x-b[0])) points.pop()
    points.push([x,y])
  }
  if (points.length < 4) return ''
  points.pop()
  return 'M' + points.map(([x,y],i) => {
    if (!i) return x + ' ' + y + 'l'
    const [u,v] = points[i-1]
    return (x-u) + ' ' + (y-v)
  }).join(' ').replace('l ', 'l').replaceAll(' -','-') + 'z'
}
const d = polygons.flatMap(p => p.map(path)).join('')
writeFileSync('assets/land.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="4096" height="2048" viewBox="0 0 14400 7200"><path fill="white" fill-rule="evenodd" d="' + d + '"/></svg>\n')
