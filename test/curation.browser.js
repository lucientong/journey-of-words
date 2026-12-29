import test from 'node:test'
import assert from 'node:assert/strict'
import { preview } from '../scripts/curation/serve.js'
import { chromium } from 'playwright'
import { sample } from './curation-sample.js'

test('loopback only, exact routes, no cross-site reading or caching',async t=>{
  const server=await preview(...sample(t).lock())
  t.after(()=>server.close())
  assert.equal(server.address().address,'127.0.0.1')
  const base='http://127.0.0.1:'+server.address().port
  const headers={'X-Local-Reader':'1'}
  const response=await fetch(base+'/catalog.json',{headers})
  assert.equal(response.status,200)
  assert.equal(response.headers.get('Cache-Control'),'no-store')
  assert.equal(response.headers.get('Access-Control-Allow-Origin'),null)
  assert.equal((await response.json()).units.length,3)
  assert.equal((await fetch(base+'/catalog.json')).status,403)
  assert.equal((await fetch(base+'/catalog.json',{headers:{...headers,Origin:'https://other.example'}})).status,403)
  for(const path of ['/demo','/manifest','/.local/config.json','/atlas.json','/catalog.json?raw']) {
    assert.equal((await fetch(base+path,{headers})).status,404)
  }
})

test('local reader keeps complete bilingual context across filters and exact links',async t=>{
  const server=await preview(...sample(t).lock())
  t.after(()=>server.close())
  const url='http://127.0.0.1:'+server.address().port+'/'
  const browser=await chromium.launch()
  t.after(()=>browser.close())
  for(const width of [320,390,1440]) {
    const errors=[]
    const page=await browser.newPage({viewport:{width,height:850},isMobile:width<768})
    page.setDefaultTimeout(5000)
    page.on('pageerror',error=>errors.push(error.message))
    page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text())})
    page.on('request',req=>{if(!req.url().startsWith(url)) errors.push(req.url())})
    await page.goto(url)
    await page.waitForSelector('.usages .claim:nth-child(2)')
    assert.equal(await page.locator('.citation:visible').count(),3)
    assert.equal(await page.locator('#kind option[value=usage]').isDisabled(),true)
    await page.selectOption('#scope','all')
    await page.selectOption('#kind','pair')
    await page.click('#locale')
    const link=page.url()
    await page.reload()
    await page.waitForSelector('.usages .claim:nth-child(2)')
    assert.equal(await page.getAttribute('html','lang'),'en')
    assert.equal(await page.inputValue('#kind'),'pair')
    assert.match(await page.innerText('article'),/Place not listed/)
    assert.match(await page.innerText('article'),/undated/)
    assert.doesNotMatch(await page.innerText('article'),/Latn/)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    const shortcut=page.locator('.shortcuts button').first()
    await shortcut.press('Enter')
    assert.equal(await page.locator('.citation:focus').count(),1)
    await page.locator('.return:visible').press('Enter')
    assert.ok(await shortcut.evaluate(el=>el===document.activeElement))
    assert.equal(await page.locator('.limit:not([lang="zh"])').count(),0)
    await page.selectOption('#kind','usage')
    assert.equal(await page.locator('.usages .claim:visible').count(),1)
    await page.locator('#moments a').last().press('Enter')
    await page.waitForSelector('#moments a:last-child[aria-current]')
    assert.match(await page.innerText('article'),/undated/)
    assert.equal(await page.locator('#items a').count(),1)
    await page.goto(link.replace('rev=1','rev=2'))
    await page.waitForSelector('#error:visible')
    assert.equal(await page.locator('article>*').count(),0)
    await page.goto(link)
    await page.waitForSelector('.usages .claim:nth-child(2)')
    assert.equal(await page.locator('.citation:visible').count(),3)
    await page.close()
    assert.deepEqual(errors,[])
  }
})

test('static exhibit binds document dates to evidence without inferred routes',async t=>{
  const {buildPreview}=await import('../scripts/exhibit/build.js')
  const {listen}=await import('../scripts/curation/serve.js')
  const {exhibitSample}=await import('./exhibit-sample.js')
  const server=await listen(buildPreview(...exhibitSample(t).lock()),0)
  t.after(()=>server.close())
  const base='http://127.0.0.1:'+server.address().port+'/'
  const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
  t.after(()=>browser.close())
  for(const width of [320,390,1440]){
    const errors=[]
    const page=await browser.newPage({viewport:{width,height:800},isMobile:width<500,reducedMotion:'reduce'})
    page.setDefaultTimeout(5000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',req=>{if(!req.url().startsWith(base))errors.push('external request')})
    if(width===320)await page.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null})
    await page.goto(base)
    await page.waitForSelector(width===320?'#earth[data-mode=flat]':'#earth[data-mode=globe]')
    assert.equal(await page.locator('#periods a').count(),3)
    await page.click('#locale')
    assert.match(await page.innerText('#periods'),/Undated/)
    await page.locator('#periods a').last().press('Enter')
    await page.waitForFunction(()=>location.hash.includes('at=1')&&document.activeElement.tagName==='ARTICLE')
    assert.match(await page.innerText('article'),/undated/)
    assert.equal(await page.locator('.pin,.arcs path,blockquote,iframe,.translation').count(),0)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.goto(page.url().replace('rev=1','rev=2'))
    await page.waitForSelector('#error:visible')
    assert.equal(await page.locator('#exhibit:visible,article:visible').count(),0)
    await page.close()
    assert.deepEqual(errors,[])
  }
})

test('offline navigation uses only the signed pair even with a required third reading',async t=>{
  const {contextSample}=await import('./exhibit-sample.js')
  const {offline}=await import('../scripts/exhibit/offline.js')
  const {pathToFileURL}=await import('node:url')
  const {writeFileSync}=await import('node:fs')
  const sample=contextSample(t)
  const expected=sample.data.forms.slice(0,2).map(f=>f.text).join(' → ')
  const file=sample.config.root+'/index.html'
  writeFileSync(file,offline(...sample.lock()).get('index.html'))
  const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
  t.after(()=>browser.close())
  for(const width of [320,390,1440]){
    const page=await browser.newPage({offline:true,viewport:{width,height:800},isMobile:width<500})
    const errors=[]
    page.on('request',r=>{if(!r.url().startsWith('file:')) errors.push('Network request')})
    page.on('pageerror',err=>errors.push(err.message))
    page.setDefaultTimeout(5000)
    await page.goto(pathToFileURL(file).href)
    await page.selectOption('#kind','pair')
    for(const lang of ['zh','en']){
      if(lang==='en')await page.click('#locale')
      await page.reload()
      await page.waitForSelector('.usages .claim:nth-child(3)')
      assert.equal(await page.getAttribute('html','lang'),lang)
      assert.equal(await page.locator('#items a span').textContent(),expected)
      assert.equal(await page.locator('#periods a b').textContent(),expected)
      assert.equal(await page.locator('article h2').textContent(),expected)
      const option=await page.locator('#select option:checked').textContent()
      assert.ok(option.includes(expected)&&option.split('→').length===2)
      assert.match(await page.innerText('.usages'),/Context/)
      const accessible=await page.locator(width===1440?'#items a':'#select').ariaSnapshot()
      assert.ok(accessible.includes(expected)&&!accessible.includes('→ Context'))
    }
    assert.deepEqual(errors,[])
    await page.close()
  }
})
