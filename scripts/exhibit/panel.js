import {globe} from './globe.js'
const $=id=>document.getElementById(id)
const make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text})
const earth=$('earth')
// A reference globe only. The review contract forbids projecting locations.
globe(earth,()=>{})
const periods=$('periods')
function read(){
  const article=document.querySelector('article')
  article.focus({preventScroll:true})
  article.scrollIntoView({block:'start'})
}
$('read').onclick=read
document.addEventListener('exhibit-selection',({detail:{hits,unit,names,link,lang}})=>{
  $('exhibit').hidden=false
  const t=(zh,en)=>lang==='zh'?zh:en
  $('series').textContent=t('文献时点与词义','Meanings in dated texts')
  $('geography').textContent=t('地理参照 · 本选集无获准地点','Reference globe · No approved locations')
  earth.querySelector('canvas').setAttribute('aria-label',t('方向键旋转地球','Rotate globe with arrow keys'))
  const labels=t(['放大','缩小','复位'],['Zoom in','Zoom out','Reset'])
  earth.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-label',labels[i]))
  $('read').textContent=t('阅读所选文献 ↓','Read selected record ↓')
  $('read').hidden=!hits.length
  periods.setAttribute('aria-label',$('series').textContent)
  periods.replaceChildren()
  $('marginalia')?.remove()
  const notes=document.createElement('nav')
  notes.id='marginalia'
  notes.setAttribute('aria-label',t('无确年与时间上界','Undated readings and upper bounds'))
  if(!hits.length)periods.append(make('p',t('本题暂无匹配记录','No matches in this topic')))
  for(const key of new Set(hits.map(u=>u.moment))){
    const rows=hits.filter(u=>u.moment===key)
    const row=document.createElement('section')
    const first=rows[0].relation||rows[0].usages[0]
    const heading=make('h3',key==='undated'?t('无年材料','Undated'):
      key==='upper'?t('时间上界','Upper bound'):key==='bounds'?t('时间范围','Date bounds'):first.date.label)
    if(typeof key==='number')heading.lang='zh'
    row.append(heading)
    const group=document.createElement('div')
    for(const u of rows){
      const a=document.createElement('a')
      a.href=link(u)
      const main=u.usages[0],pair=u.relation
      a.append(make('b',names(u)),
        make('small',pair?t('文内对译','Translation in text'):main.form.language),
        Object.assign(make('span',pair?pair.date.label:main.sense.community+' · '+main.date.basis),{lang:'zh'}))
      if(u.groupLimit&&!pair&&rows.some(v=>v!==u&&names(v)===names(u)))
        a.append(make('small',u.citations[main.refs[0]-1].locator))
      if(u===unit)a.setAttribute('aria-current','true')
      a.onclick=e=>{
        if(e.metaKey||e.shiftKey||e.altKey||e.ctrlKey||e.button!==0)return
        if(location.hash===a.hash){e.preventDefault();read()}
        else window.addEventListener('hashchange',read,{once:true})
      }
      group.append(a)
    }
    row.append(group)
    if(unit.groupLimit && (key==='undated'||key==='upper')) notes.append(row)
    else periods.append(row)
  }
  if(notes.childElementCount) periods.after(notes)
})
