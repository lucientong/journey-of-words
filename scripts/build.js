import { copyFileSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { assets, files } from './files.js'
import { validate } from './validate.js'
import { tables } from '../src/model.js'
import assert from 'node:assert/strict'

const data = validate(JSON.parse(readFileSync('test/fixtures/atlas.json')))
assert.equal(data.datasetVersion,'synthetic-atlas-01')
const out = 'dist/'
for (const dir of ['assets','src']) mkdirSync(out+dir,{recursive:true})
for (const asset of [...assets,'index.html']) copyFileSync(asset,out+asset)
writeFileSync(out+'atlas.json',JSON.stringify(data))

const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const titles = ['概念','词形','义项','来源','证据','用例','关系','时段']
const content = tables.map((key,i) => {
  const records = data[key].map(x => {
    const fields = Object.entries(x).map(([k,v]) => {
      const value = typeof v === 'string' ? v : JSON.stringify(v)
      return '<dt>'+escape(k)+'</dt><dd>'+escape(value)+'</dd>'
    }).join('')
    return '<h3 id="'+x.id+'">'+x.id+'</h3><dl>'+fields+'</dl>'
  })
  return '<h2>'+titles[i]+' · '+key+'</h2>'+records.join('')
})
writeFileSync(out+'text.html',`<!doctype html><html lang="zh"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>词语的旅行 · 虚构演示</title>
<style>body{max-width:46em;margin:auto;padding:1em;font:1rem/1.6 system-ui;overflow-wrap:anywhere}dt{font-weight:bold}dd{margin:0 0 .5em 1em}h3{border-top:1px solid}</style>
<a href="./">返回图谱 / Atlas</a><h1>词语的旅行 · 虚构演示 / Synthetic demo</h1>
<p>所有记录均为虚构，仅用于交互测试。 All records are fictional.</p>
<p>${escape(data.datasetVersion)}</p>${content.join('')}</html>`)
const built = readdirSync(out,{recursive:true,withFileTypes:true}).filter(f => !f.isDirectory())
assert.equal(built.length,files.length,'Unexpected files in dist. Move extra files out before building.')
const bytes = files.reduce((total,f) => total+gzipSync(readFileSync(out+f)).length,0)
assert.ok(bytes<200*1024,'Compressed site budget exceeded')
console.log(data.datasetVersion, files.length,'files,',bytes,'bytes gzipped')
