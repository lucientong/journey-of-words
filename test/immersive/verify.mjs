import { verifyCurrentEntry,verifyDateSteps } from './date-focus.mjs'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { mkdirSync,writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const folder='.local/simulation/'
mkdirSync(folder,{recursive:true,mode:0o700})
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const results=[]
try{
for(const [width,height] of [[320,640],[390,844],[1440,900],[1366,768]]){
for(const flat of [false,true]){
 const mobile=width<500,key=width+(flat?'-flat':'')
 const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,offline:true,reducedMotion:'reduce'})
 page.setDefaultTimeout(4000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,120))})
 page.on('request',req=>{if(!/^(file|data):/.test(req.url()))errors.push('external attempt')})
 if(flat)await page.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null})
 await page.goto(pathToFileURL(folder+'index.html').href)
 await page.waitForSelector('#earth[data-mode='+(flat?'flat':'globe')+']')
 const screenshot=label=>page.screenshot({path:folder+key+'-'+label+'.png'})
 const paint=()=>page.locator('canvas').evaluate(canvas=>{
   const gl=canvas.getContext('webgl'),p=gl.getParameter(gl.CURRENT_PROGRAM)
   const uniform=name=>gl.getUniform(p,gl.getUniformLocation(p,name))
   return JSON.stringify([...uniform('center'),uniform('radius')])
 })
 const mode=await page.evaluate(()=>{
   const gl=document.querySelector('canvas').getContext('webgl')
   const d=gl?.getExtension('WEBGL_debug_renderer_info')
   return d?gl.getParameter(d.UNMASKED_RENDERER_WEBGL):'flat'
 })
 const metric=()=>page.evaluate(()=>{
   const bottom=sel=>Math.round(document.querySelector(sel).getBoundingClientRect().bottom)
   const {width,height}=document.querySelector('#earth').getBoundingClientRect()
   return {overflow:document.documentElement.scrollWidth-innerWidth,scroll:scrollY,diameter:document.querySelector('#earth').dataset.mode==='globe'?Math.min(width,height)*.9:0,read:bottom('#read'),date:bottom('#events a'),targets:bottom('.second')}
 })
 const zh=await metric()
 await screenshot('start')
 assert.equal(zh.scroll,0)
 assert.equal(zh.overflow,0)
 assert.ok(zh.date<=height&&zh.read<=height&&zh.targets<=height)
 if(!flat)assert.ok(zh.diameter>=({320:180,390:264,1366:517,1440:575})[width])
 else {
   assert.equal(await page.locator('.controls:visible,#rotate:visible').count(),0)
   assert.match(await page.innerText('#geography'),/平面/)
 }
 assert.equal(await page.locator('.pin,.arcs path,dialog[open],article:visible').count(),0)
 assert.equal(await page.locator('#selection svg:visible').count(),2)
 let rotated
 if(width===390&&!flat)await verifyCurrentEntry(page)
 const initial=page.url()
 if(!flat){
   const canvas=page.locator('canvas')
   const {x,y,width:w,height:h}=await canvas.boundingBox()
   const start=await paint()
   await page.mouse.move(x+.82*w,y+.48*h)
   await page.mouse.down()
   await page.mouse.move(x+.2*w,y+.48*h,{steps:12})
   await page.mouse.up()
   rotated=await paint()
   assert.notEqual(rotated,start)
   await screenshot('turn')
   await page.click('[data-action=plus]')
   assert.notEqual(await paint(),rotated)
   await canvas.press('Home')
   assert.equal(await paint(),start)
   await canvas.press('ArrowRight')
   rotated=await paint()
   assert.notEqual(rotated,start)
   assert.equal(page.url(),initial)
 }
 for(const [selector,id] of [['.upper','r.1.0'],['.lower','r.2.0'],['.first','a.2.0'],['.second','a.3.0'],['.source','a.1.0']]){
   const a=page.locator('#selection '+selector)
   if(mobile)await a.tap()
   else await a.press('Enter')
   await page.waitForSelector('dialog[open] article:visible')
   assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('id'),id)
   assert.equal(await page.locator('.comparison .choice').count(),2)
   assert.equal(await page.locator('.usages .claim').count(),3)
   assert.equal(await page.locator('.citation').count(),4)
   if(selector==='.upper'){
     if(!mobile){
        const rect=await page.locator('dialog').boundingBox(),other=await page.locator('.second').boundingBox()
        assert.ok(other.x+other.width<=rect.x)
     }
     await screenshot('evidence')
   }
   await page.locator('.shortcuts button').first().press('Enter')
   await page.locator('.return:visible').press('Enter')
   assert.equal(await page.locator('.shortcuts button:focus').count(),1)
   await page.keyboard.press('Escape')
   await page.waitForSelector('#selection '+selector+':focus',{state:'attached'})
   if(!flat){await page.waitForFunction(saved=>{const gl=document.querySelector('canvas').getContext('webgl'),p=gl.getParameter(gl.CURRENT_PROGRAM);return gl.getUniform(p,gl.getUniformLocation(p,'radius'))===saved},JSON.parse(rotated)[2]);assert.equal(await paint(),rotated)}
   if(selector==='.lower')await screenshot('return')
 }
 await page.click('#locale')
 const en=await metric()
 await screenshot('en')
 console.log(key,{zh,en})
 assert.equal(en.overflow,0)
 assert.ok(en.date<=height&&en.read<=height&&en.targets<=height)
 await page.locator('#selection .lower').press('Enter')
 await page.waitForSelector('dialog[open]')
 const url=page.url()
 await page.reload()
 await page.waitForSelector('dialog[open] article')
 assert.equal(page.url(),url)
 assert.equal(await page.locator('.reading[aria-pressed=true] b').textContent(),'潮吟')
 await page.click('.close')
 await page.click('.list')
 await page.locator('.all-records a').first().press('Enter')
 await page.waitForSelector('dialog article')
 await page.click('.close')
 if(await page.isVisible('.chooser'))await page.selectOption('.chooser',{index:1})
 else await page.locator('#topics a').nth(1).click()
 await page.waitForSelector('#events a:nth-child(3)')
 if(width===1440)await page.setViewportSize({width:720,height:450})
 await verifyDateSteps(page,mobile)
 if(width===1440)await page.setViewportSize({width,height})
 await page.keyboard.press('ArrowLeft')
 await page.waitForSelector('#events a:first-child[aria-current]')
 await page.locator('#events a').nth(1).press('Enter')
 await page.waitForSelector('#events a:nth-child(2)[aria-current]')
 assert.equal(await page.locator('dialog[open]').count(),0)
 if(await page.isVisible('.chooser'))await page.selectOption('.chooser',{index:5})
 else await page.locator('#topics a').last().click()
 await page.waitForSelector('#marginalia a')
 assert.equal(await page.locator('#marginalia a').count(),2)
 await page.selectOption('#kind','pair')
 assert.equal(await page.locator('#periods a').count(),0)
 assert.equal(await page.locator('#marginalia a').count(),1)
 assert.equal(await page.locator('#selection a').count(),2)
 await page.click('#read')
 assert.equal(await page.locator('.pairs h3').count(),2)
 await page.click('.close')
 if(!flat){
   await page.evaluate(()=>document.querySelector('canvas').getContext('webgl').getExtension('WEBGL_lose_context').loseContext())
   await page.waitForSelector('#earth[data-mode=flat]')
   await page.waitForSelector('#rotate',{state:'hidden'})
   await page.click('#read')
   await page.click('.close')
 }
 await page.goto(page.url().replace('rev=1','rev=9'))
 await page.waitForSelector('#error:visible')
 assert.equal(await page.locator('#exhibit:visible,article:visible,.chooser:visible,#topics:visible').count(),0)
 assert.deepEqual(errors,[])
 results.push({key,browser:browser.version(),mode,zh,en,errors})
 await page.close()
}}
}finally{
 writeFileSync(folder+'verify.json',JSON.stringify(results,null,2))
 await browser.close()
}
