import assert from 'node:assert/strict'
import { test, before, after } from 'node:test'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from '../scripts/serve.js'

let server, browser, url
before(async()=>{
  mkdirSync('test-results',{recursive:true})
  server=await serve()
  url='http://127.0.0.1:'+server.address().port+'/'
  browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
  console.log('Chromium',browser.version())
})
after(async()=>{await browser?.close();server?.close()})

async function open(t,width,height,opts={}) {
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<768,
    isMobile:width<768,reducedMotion:'reduce',...opts})
  const errors=[]
  t.after(async()=>{await page.close();assert.deepEqual(errors,[])})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text())})
  page.on('request',req=>{if(!req.url().startsWith(url)) errors.push(req.url())})
  page.setDefaultTimeout(5000)
  return page
}
for(const [width,height] of [[1440,900],[1024,768],[390,844],[320,640],[844,390]]) {
  test('Entrypoint '+width,async t=>{
    const page=await open(t,width,height)
    await page.goto(url)
    await page.waitForSelector('#earth[data-mode=globe]',{state:'attached'})
    const shot=async name=>page.screenshot({path:'test-results/'+width+name+'.png',fullPage:true})
    await shot('-entry')
    assert.equal(await page.locator('html').evaluate(e=>e.scrollWidth<=e.clientWidth),true)
    assert.equal(await page.locator('.node').count(),7)
    assert.equal(await page.locator('.edge').count(),1)
    assert.match(await page.innerText('#card'),/通行符/)
    if(width<768) {
      await page.tap('[data-view=earth]')
      await page.waitForSelector('canvas')
      await shot('-earth')
    }
    assert.equal(await page.locator('.arcs path').count(),1)
    await page.click('#places')
    await page.click('#place-list [data-id="a.1"]')
    assert.match(await page.innerText('#card'),/刻纹/)
    if(width<768) await page.tap('[data-view=branch]')
    await page.locator('.node[data-id="a.2"]').press('Enter')
    assert.match(await page.innerText('#card'),/印记/)
    await page.click('#lang')
    assert.match(await page.innerText('#card'),/Seal/)
    assert.equal(await page.getAttribute('html','lang'),'en')
  })
}

async function through(page,y) {
  await page.locator('#time').evaluate((e,y)=>{
    e.value=y
    for (const type of ['input','change']) e.dispatchEvent(new Event(type))
  },y)
}
for(const mode of ['globe','flat']) test('V1–V5 + G02 ('+mode+')',async t=>{
  const page=await open(t,1440,900)
  if (mode==='flat') await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(type,...args) {
      return type.startsWith('webgl') ? null : get.call(this,type,...args)
    }
  })
  await page.goto(url)
  await page.waitForSelector('#earth[data-mode='+mode+']')
  const count=selector=>page.locator(selector).count()
  const card=()=>page.innerText('#card')
  await page.fill('#search','x-b')
  assert.equal(await count('.edge,.arcs path'),0)
  await page.locator('.outside summary').first().click()
  assert.match(await card(),/借构/)
  assert.match(await card(),/a.3/)
  await page.click('#clear')
  await through(page,120)
  assert.equal(await count('.node'),2)
  assert.equal(await count('.edge,.arcs path'),0)
  await page.click('[data-id="a.1"].node')
  await page.locator('.outside summary').click()
  assert.match(await card(),/a.1/)
  await through(page,150)
  assert.equal(await count('.node'),4)
  assert.equal(await count('.arcs path'),1)
  assert.equal(await count('.band'),1)
  await page.click('.edge')
  assert.match(await card(),/地理依据/)
  await page.check('#hyp')
  await through(page,170)
  assert.equal(await count('.edge'),1)
  assert.equal(await page.innerText('.node[data-id="a.5"]'),'?')
  await through(page,175)
  assert.equal(await count('.edge.dashed'),1)
  assert.equal(await count('.arcs path'),1)
  await through(page,180)
  assert.equal(await count('.gap'),0)
  await through(page,240)
  await page.click('.gap')
  assert.match(await card(),/缺卷/)
  await through(page,250)
  await page.click('.node[data-id="a.7"]')
  await page.click('#card .related')
  assert.match(await card(),/方向未知/)
  assert.match(await card(),/独立命名/)
  await page.click('#back')
  assert.match(await card(),/反证与异议/)
  await page.click('#undated summary')
  await page.click('#undated [data-id="a.9"]')
  assert.match(await card(),/不早于 280/)
  assert.equal(await count('.node[data-id="a.9"]'),0)
  await page.screenshot({path:'test-results/'+mode+'.png',fullPage:true})
})

for(const w of [390,320]) test('G03 guided mobile visibility '+w,async t=>{
  const page=await open(t,w,844)
  await page.goto(url)
  for(const id of ['a.2','a.3','a.5','k.2','a.7',null,'a.2']) {
    await page.tap('#tour')
    if (!id) continue
    const box=await page.locator('#graph').boundingBox()
    const target=await page.locator('#graph [data-id="'+id+'"]').boundingBox()
    assert.ok(target.x>=box.x && target.x+target.width<=box.x+box.width,id)
    assert.match(await page.innerText('#card'),new RegExp(id))
  }
})

test('V6 comparison, language, deep links and old versions',async t=>{
  const page=await open(t,1440,900)
  await page.goto(url)
  await page.click('#pin')
  await page.click('.node[data-id="a.2"]')
  await page.click('#lang')
  await page.reload()
  await page.waitForSelector('#card h3')
  assert.match(await page.innerText('#compare'),/Pass/)
  assert.match(await page.innerText('#card'),/Seal/)
  await page.goto(url+'?test#v=old&sel=a.1')
  await page.waitForSelector('#notice')
  assert.equal(await page.innerText('#card'),'')
})

test('U1 + U4 keyboard rotation, reset, context loss',async t=>{
  const page=await open(t,1440,900)
  await page.goto(url)
  await page.waitForSelector('#earth[data-mode=globe]')
  for(let i=0;i<20;i++) await page.locator('canvas').press('ArrowRight')
  assert.equal(await page.locator('.pin:visible,.arcs path').count(),0)
  await page.locator('canvas').press('Home')
  assert.equal(await page.locator('.pin:visible').count(),3)
  await page.evaluate(()=>document.querySelector('canvas').getContext('webgl').getExtension('WEBGL_lose_context').loseContext())
  await page.waitForSelector('#earth[data-mode=flat]')
  assert.match(await page.innerText('#card'),/通行符/)
  await page.locator('.node[data-id="a.1"]').press('Space')
  assert.match(await page.innerText('#card'),/刻纹/)
})

test('No JS text catalog and static file isolation',async t=>{
  const page=await open(t,390,844,{javaScriptEnabled:false})
  await page.goto(url)
  await page.locator('#loading a[href="./text.html"]').click()
  assert.match(await page.innerText('body'),/虚构演示/)
  assert.match(await page.innerText('body'),/vaa · ila/)
  for (const path of ['.git/config','prototype/01/index.html','docs/research/README.md','package.json'])
    assert.equal((await page.request.get(url+path)).status(),404)
})
