import assert from 'node:assert/strict'
import { test, before, after } from 'node:test'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from '../scripts/serve.js'
import { blank, sparse, scale } from './samples.js'
import { validate } from '../scripts/validate.js'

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
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<768,
    isMobile:width<768,reducedMotion:'reduce',...opts})
  const page=await context.newPage()
  const errors=[]
  t.after(async()=>{await context.close();assert.deepEqual(errors,[])})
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

for (const [width,height] of [[320,640],[390,844],[1024,768],[1440,900]]) {
  test('F1 distinct continuation, relation and endpoint hit targets '+width,async t=>{
    const page=await open(t,width,height)
    await page.goto(url)
    for(const id of ['k.1','r.1','a.2','a.4']) {
      const target=page.locator('#graph [data-id="'+id+'"]')
      await target.scrollIntoViewIfNeeded()
      const box=await target.boundingBox()
      assert.ok(box.width>=44 && box.height>=44)
      const cx=box.x+box.width/2, cy=box.y+box.height/2
      const hits=await page.evaluate(([cx,cy])=>{
        const ids=new Set()
        for(let y=-21;y<=21;y++) for(let x=-21;x<=21;x++)
          ids.add(document.elementFromPoint(cx+x,cy+y)?.closest('button')?.dataset.id)
        return [...ids]
      },[cx,cy])
      assert.deepEqual(hits,[id])
      if(width<768) await page.touchscreen.tap(cx,cy)
      else await page.mouse.click(cx,cy)
      assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('sel'),id)
      assert.ok((await page.innerText('#card')).includes(' · '+id+' · '))
    }
  })
}

test('F2 document links stay independent of application state',async t=>{
  const page=await open(t,390,844)
  const source='https://archive.example.org/document#card'
  await page.route('**/atlas.json',async route=>{
    const json=await (await route.fetch()).json()
    json.sources[0].url=source
    await route.fulfill({json})
  })
  await page.goto(url)
  await page.click('#lang')
  await page.fill('#search','x-b')
  await page.click('#card details summary')
  const link=page.locator('#card details a')
  assert.equal(await link.getAttribute('href'),source)
  assert.equal(await link.getAttribute('rel'),'noopener noreferrer')
  assert.equal(await link.getAttribute('target'),'_blank')
  assert.equal(await page.getAttribute('.jump','href'),page.url())
  assert.equal(new URL(page.url()).origin,new URL(url).origin)
})

for (const width of [320,360,390,430,1440]) {
  test('F2 skip and copy preserve the canonical evidence URL '+width,async t=>{
    const height=width===320?640:844
    const page=await open(t,width,height)
    if (width===320) await page.context().addInitScript(()=>{
      const get=HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext=function(type,...args) {
        return type.startsWith('webgl') ? null : get.call(this,type,...args)
      }
    })
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copied=value}}})
    })
    await page.goto(url)
    await page.waitForSelector('#card h3')
    const initial=page.url()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    assert.equal(await page.evaluate(()=>document.activeElement.id),'time')
    assert.equal(page.url(),initial)
    await page.click('#lang')
    await page.click('#pin')
    for(let i=0;i<5;i++) await page.click('#tour')
    await page.fill('#search','x-c')
    await page.check('#hyp')
    const expected=page.url()
    assert.match(expected,/sel=a.7/)
    if(width<768) await page.tap('.jump')
    else await page.locator('.skip').nth(1).press('Enter')
    assert.equal(await page.evaluate(()=>document.activeElement.id),'card')
    assert.equal(page.url(),expected)
    await page.click('#copy')
    const copied=await page.evaluate(()=>window.copied)
    assert.equal(copied,expected)
    async function restored(p) {
      await p.waitForSelector('#card h3')
      assert.equal(p.url(),expected)
      assert.match(await p.innerText('#card'),/Waymark/)
      assert.match(await p.innerText('#compare'),/Pass/)
      assert.equal(await p.inputValue('#search'),'x-c')
      assert.ok(await p.isChecked('#hyp'))
      assert.equal(await p.innerText('#year'),'250')
      assert.equal(await p.getAttribute('html','lang'),'en')
      assert.match(await p.innerText('#compare'),/Outside filters/)
      for(const link of await p.locator('.jump,.skip').all()) assert.equal(await link.getAttribute('href'),expected)
    }
    const second=await open(t,width,height)
    await second.goto(copied)
    await restored(second)
    await page.reload()
    await restored(page)
    if (width!==320 && width!==390) return

    const jump=page.locator('.jump')
    const direct=await page.context().newPage()
    await direct.goto(await jump.getAttribute('href'))
    await restored(direct)
    await direct.close()
    for (const options of [{button:'middle'},{modifiers:['ControlOrMeta']}]) {
      const [tab]=await Promise.all([page.context().waitForEvent('page',{timeout:5000}),jump.click(options)])
      await restored(tab)
      const mode=width===320?'flat':'globe'
      await tab.waitForSelector('#earth[data-mode='+mode+']',{state:'attached'})
      console.log('F2',width,mode,options,tab.url())
      await tab.close()
      assert.equal(page.url(),expected)
    }
    await jump.press('Enter')
    assert.equal(await page.evaluate(()=>document.activeElement.id),'card')
    await page.click('#clear')
    assert.notEqual(page.url(),expected)
    assert.equal(await jump.getAttribute('href'),page.url())
  })
}

for(const width of [320,390]) test('F3 date commands follow the cursor '+width,async t=>{
  const page=await open(t,width,844)
  await page.goto(url)
  await page.waitForSelector('.node')
  async function check(year) {
    assert.equal(await page.innerText('.tick.now'),String(year))
    const box=await page.locator('#graph').boundingBox()
    for(const selector of ['.cursor','.tick.now',...({240:['[data-id="a.6"].node'],250:['[data-id="a.7"].node']}[year] || [])]) {
      const item=await page.locator(selector).boundingBox()
      assert.ok(item.x>=box.x && item.x+item.width<=box.x+box.width,year+' '+selector)
    }
  }
  await page.locator('#time').press('Home')
  await check(100)
  for(const y of [120,150,160,175,240,250]) {
    await page.tap('#next')
    await check(y)
  }
  for(const y of [240,175,160,150,120,100]) {
    await page.tap('#prev')
    await check(y)
  }
  await page.locator('#time').press('End')
  await check(250)
  await through(page,240)
  await check(240)
  await page.tap('#play')
  await page.waitForFunction(()=>document.querySelector('#year').value==='250')
  await check(250)
  assert.equal(await page.innerText('#play'),'播放')
  await page.locator('#graph').evaluate(e=>e.scrollLeft=65)
  await page.tap('#lang')
  assert.equal(await page.locator('#graph').evaluate(e=>e.scrollLeft),65)
  for(const y of [120,150,175,240,250]) {
    await page.tap('#tour')
    await check(y)
  }
})

test('F4 pinned evidence states across filtering, dates, reload and language',async t=>{
  const page=await open(t,1440,900)
  await page.goto(url)
  await page.click('.node[data-id="a.5"]')
  await page.click('#pin')
  await through(page,100)
  assert.match(await page.innerText('#compare'),/筛选外/)
  await through(page,170)
  assert.match(await page.innerText('#compare'),/仅部分落入/)
  await through(page,175)
  assert.doesNotMatch(await page.innerText('#compare'),/筛选外|仅部分落入/)
  await page.click('#clear')
  await page.click('.node[data-id="a.7"]')
  await page.click('#pin')
  await page.fill('#search','x-b')
  assert.match(await page.innerText('#compare'),/筛选外/)
  await page.click('#lang')
  await page.reload()
  await page.waitForSelector('#compare h3')
  assert.match(await page.innerText('#compare'),/Outside filters/)
  assert.equal(await page.locator('.node[data-id="a.7"]').count(),0)
  await page.fill('#search','')
  assert.doesNotMatch(await page.innerText('#compare'),/Outside filters/)
  for(const [id,expected] of [['a.8',/Date unknown/],['a.9',/Open date interval/]]){
    await page.click('#pin')
    await page.click('#list')
    await page.click('#records [data-id="'+id+'"]')
    await page.click('#pin')
    assert.match(await page.innerText('#compare'),expected)
    await page.click('#list')
  }
})

async function samplePage(t,fixture,width=1440) {
  const page=await open(t,width,900)
  const json=validate(fixture)
  await page.route('**/atlas.json',route=>route.fulfill({json}))
  await page.goto(url)
  await page.waitForSelector('#card h3')
  return page
}

for (const width of [390,1440]) test('undated background, no dates, no map points '+width,async t=>{
  const p=await samplePage(t,blank(),width)
  assert.equal(await p.locator('.node,.pin,.arcs path').count(),0)
  assert.equal(await p.locator('#play').isDisabled(),true)
  assert.match(await p.innerText('#notice'),/仅收录背景/)
  assert.doesNotMatch(await p.innerText('body'),/undefined|NaN|Infinity/)
  await p.click('#lang')
  assert.match(await p.innerText('#notice'),/Context only/)
  assert.match(await p.innerText('#card'),/Context only/)
  assert.equal(new URLSearchParams(new URL(p.url()).hash.slice(1)).has('t'),false)
  await p.reload()
  await p.waitForSelector('#card h3')
  assert.match(await p.innerText('#card'),/e.ctx/)
  await p.click('#clear')
  assert.match(await p.innerText('#card'),/e.ctx/)
})

test('source and evidence fragments survive locale, filtering and reload',async t=>{
  const p=await samplePage(t,sparse())
  assert.equal(await p.locator('.pin,.edge,.arcs path').count(),0)
  assert.equal(await p.locator('#time').isDisabled(),true)
  await p.click('#card .locate')
  const hash=new URLSearchParams(new URL(p.url()).hash.slice(1))
  assert.equal(hash.get('sel'),'a.1')
  assert.equal(hash.get('e'),'e.1')
  assert.equal(hash.get('src'),'d.demo')
  const a=p.locator('#card details[open] a')
  assert.equal(await a.getAttribute('rel'),'noopener noreferrer')
  assert.equal(await a.getAttribute('target'),'_blank')
  assert.equal(await a.getAttribute('href'),'https://archive.example.org/record#page-2')
  await p.click('#lang')
  assert.match(await p.innerText('#card'),/Translation unavailable/)
  assert.doesNotMatch(await p.innerText('#card'),/虚构译文/)
  await p.reload()
  await p.waitForSelector('#card details[open]')
  assert.match(await p.innerText('#card details[open]'),/d.demo/)
  await p.fill('#search','e.ctx')
  await p.click('#evidence-count')
  assert.equal(await p.locator('#evidence-list button').count(),1)
  await p.click('#evidence-list button')
  assert.match(await p.innerText('#card'),/Context only/)
  await p.reload()
  await p.waitForSelector('#card h3')
  assert.match(await p.innerText('#card'),/e.ctx/)
})

test('reject unrelated evidence, wrong source, duplicate ID or year zero in links',async t=>{
  const p=await samplePage(t,sparse())
  let n=0
  for(const suffix of ['sel=a.1&e=e.ctx&src=d.demo','sel=a.1&e=e.1&src=d.wrong',
    'sel=a.1&sel=e.ctx','sel=a.1&t=0','e=e.1&src=d.demo']){
    await p.goto(url+'?case='+n+++'#v=synthetic-atlas-01&c=c.t&'+suffix)
    await p.waitForSelector('#notice')
    assert.equal(await p.innerText('#card'),'')
  }
})

test('unmapped and single-sided dates do not create geometry or year zero',async t=>{
  const d=sparse()
  const a=d.attestations[0]
  a.date={...a.date,lo:-1,hi:-1,label:'−1'}
  a.place={label:'Synthetic area',lat:null,lon:null,precision:'region',role:'use',note:'Synthetic'}
  d.attestations.push({...a,id:'a.later',date:{...a.date,lo:1,hi:1,label:'1'}})
  const p=await samplePage(t,d)
  await p.locator('#time').press('Home')
  assert.equal(await p.innerText('#year'),'-1')
  await p.locator('#time').press('ArrowRight')
  assert.equal(await p.innerText('#year'),'1')
  assert.equal(await p.locator('.pin,.arcs path').count(),0)
})

test('link-only reference never renders a quotation',async t=>{
  const d=sparse()
  d.sources[0].rights='link_only'
  for(const e of d.evidence) e.original=e.translation=e.translator=null
  const p=await samplePage(t,d)
  assert.equal(await p.locator('#card blockquote').count(),0)
  assert.match(await p.innerText('#card'),/仅列出处/)
  await p.click('#card .locate')
  assert.match(await p.innerText('#card details[open]'),/link_only/)
})

test('synthetic scale, 300 records, 30 lanes, 150 graph-only translations',async t=>{
  const p=await samplePage(t,scale())
  assert.equal(await p.locator('.node').count(),300)
  assert.equal(await p.locator('.lane').count(),30)
  assert.equal(await p.locator('.edge').count(),150)
  assert.equal(await p.locator('.arcs path').count(),0)
  const p95=await p.evaluate(async()=>{
    const elapsed=[]
    const frame=()=>new Promise(requestAnimationFrame)
    for(let i=0;i<30;i++){
      await frame()
      const start=performance.now()
      const node=document.querySelectorAll('.node')[i*10]
      node.click()
      await frame()
      await frame()
      if (!document.querySelector('#card').textContent.includes(' · '+node.dataset.id+' · ')) throw Error('Stale selection')
      elapsed.push(performance.now()-start)
    }
    return elapsed.sort((a,b)=>a-b)[28]
  })
  console.log('Selection to two animation frames, p95 (ms)',Math.round(p95))
  await p.fill('#search','Synthetic 299')
  assert.equal(await p.locator('.node').count(),1)
  assert.equal(await p.locator('.edge').count(),0)
  await p.click('#clear')
  assert.equal(await p.locator('.node').count(),300)
})

test('runtime refuses a historical mock, draft, missing source and unsafe link before rendering',async t=>{
  for(const mutate of [
    d=>d.mode='historical',
    d=>d.sources[0].review='draft',
    d=>d.sources[0].url='javascript:alert(1)',
    d=>d.evidence[0].sourceId='d.unknown',
    d=>d.sources[0].rights='link_only'
  ]){
    const json=sparse()
    mutate(json)
    const page=await browser.newPage()
    t.after(()=>page.close())
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/atlas.json',route=>route.fulfill({json}))
    await page.goto(url)
    await page.getByText(/Load failed/).waitFor({timeout:3000})
    assert.equal(await page.locator('main').isVisible(),false)
    assert.equal(await page.locator('#card a, #card blockquote, .node, .pin').count(),0)
    assert.deepEqual(errors,[])
  }
})

test('relation evidence keeps counterarguments even when the hypothesis layer is off',async t=>{
  const p=await open(t,1440,900)
  await p.goto(url)
  await p.click('.node[data-id="a.7"]')
  await p.click('#card .related')
  await p.locator('#card .locate').last().click()
  assert.match(p.url(),/sel=r.3/)
  assert.match(p.url(),/e=e.other/)
  await p.reload()
  await p.waitForSelector('#card details[open]')
  assert.match(await p.innerText('#card'),/独立命名/)
  assert.equal(await p.locator('.edge[data-id="r.3"]').count(),0)
})

test('one or two independent synthetic places never imply a geographic route',async t=>{
  for(const count of [1,2]) {
    const d=sparse()
    const first=d.attestations[0]
    first.place={role:'publication',label:'P1',note:'Test',precision:'point',lat:25,lon:20}
    if(count===2) d.attestations.push({...first,id:'a.2',place:{...first.place,label:'P2',lon:50}})
    const page=await samplePage(t,d)
    assert.equal(await page.locator('.pin.publication').count(),count)
    await page.locator('.pin.publication').last().click()
    assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('sel'),'a.'+count)
    assert.match(await page.innerText('#card'),/出版地/)
    assert.equal(await page.locator('.edge,.arcs path').count(),0)
  }
})
