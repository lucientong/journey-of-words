import assert from 'node:assert/strict'

export async function verifyCurrentEntry(page){
  const url=page.url()
  await page.locator('.list').tap()
  const entry=page.locator('dialog[open].all .all-records a[aria-current]')
  assert.equal(await entry.evaluate(a=>a.href),url+'&at=1')
  await entry.tap()
  await page.waitForSelector('dialog[open]:not(.all) article:visible')
  assert.equal(page.url(),url+'&at=1')
  assert.ok(await page.locator('article .citation:visible').count())
  await page.locator('dialog .close').tap()
  await page.waitForSelector('.list:focus')
  assert.equal(await page.locator('dialog[open]').count(),0)
}

export async function verifyDateSteps(page,touch,observe=()=>{}){
  const dates=page.locator('#events a')
  await dates.first().scrollIntoViewIfNeeded()
  await dates.first().focus()
  assert.equal(await dates.first().getAttribute('aria-current'),'true')
  const center=()=>page.evaluate(()=>{
    if(document.querySelector('#earth').dataset.mode!=='globe')return null
    const gl=document.querySelector('canvas').getContext('webgl')
    const program=gl.getParameter(gl.CURRENT_PROGRAM)
    return [...gl.getUniform(program,gl.getUniformLocation(program,'center'))]
  })
  const camera=await center()
  for(const [action,index] of [['ArrowRight',1],['ArrowLeft',0],[touch?'tap':'click',1]]){
    const expected=await dates.nth(index).evaluate(a=>a.href)
    if(action.startsWith('Arrow'))await page.keyboard.press(action)
    else await dates.nth(index)[action]()
    await page.waitForFunction(url=>location.href===url,expected)
    // Observe the settled layout without refocusing or scrolling the target.
    await page.waitForTimeout(240)
    const result=await page.evaluate(i=>{
      const a=document.querySelectorAll('#events a')[i],role=a.querySelector('small')
      const r=a.getBoundingClientRect(),v=visualViewport
      const visible=b=>b.width>0&&b.height>0&&b.top>=v.offsetTop-1&&b.bottom<=v.offsetTop+v.height+1&&
        b.left>=v.offsetLeft-1&&b.right<=v.offsetLeft+v.width+1
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
      return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,scrollY,
        visible:visible(r),role:!!role.innerText.trim()&&visible(role.getBoundingClientRect()),
        focused:a===document.activeElement,current:a.matches('[aria-current=true]')&&
          document.querySelectorAll('#events [aria-current]').length===1,
        hit:a.contains(hit),closed:!document.querySelector('dialog[open]')}
    },index)
    await observe(action,result)
    for(const flag of ['visible','role','focused','current','hit','closed'])
      assert.ok(result[flag],action+' '+flag+' '+JSON.stringify(result))
    assert.deepEqual(await center(),camera)
  }
}
