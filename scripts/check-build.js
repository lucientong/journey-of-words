// Invoked after the normal CLI build. Rebuild without changing the input and
// require byte-identical, regular files and exactly the expected demo dataset.
import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { files } from './files.js'
import fixture from '../test/fixtures/atlas.json' with {type:'json'}

function snapshot() {
  const paths=readdirSync('dist',{recursive:true,withFileTypes:true})
    .filter(entry=>!entry.isDirectory())
    .map(entry=>{
      assert.ok(entry.isFile(),'Expected only regular files')
      return (entry.parentPath+'/'+entry.name).slice('dist/'.length)
    }).sort()
  assert.deepEqual(paths,[...files].sort())
  assert.deepEqual(JSON.parse(readFileSync('dist/atlas.json')),fixture)
  return paths.map(path=>readFileSync('dist/'+path))
}
const first=snapshot()
await import('./build.js')
const second=snapshot()
for (const [i,bytes] of first.entries()) assert.ok(bytes.equals(second[i]),'Non-reproducible build')
console.log('Verified allowlist and identical repeated builds')
