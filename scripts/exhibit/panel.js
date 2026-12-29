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
document.addEventListener('exhibit-selection',({detail:{hits,unit,link,lang}})=>{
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
  if(!hits.length)periods.append(make('p',t('本题暂无匹配记录','No matches in this topic')))
  for(const key of new Set(hits.map(u=>u.moment))){
    const rows=hits.filter(u=>u.moment===key)
    const row=document.createElement('section')
    const first=rows[0].relation||rows[0].usages[0]
    row.append(make('h3',key==='undated'?t('无年材料','Undated'):
      key==='bounds'?t('时间范围','Date bounds'):first.date.label))
    const group=document.createElement('div')
    for(const u of rows){
      const a=document.createElement('a')
      a.href=link(u)
      const main=u.usages[0],pair=u.relation
      a.append(make('b',pair?main.form.text+' → '+u.usages[1].form.text:main.form.text),
        make('small',pair?t('文内对译','Translation in text'):main.form.language),
        make('span',pair?pair.date.label:main.sense.community+' · '+main.date.basis))
      if(u===unit)a.setAttribute('aria-current','true')
      a.onclick=e=>{
        if(e.metaKey||e.shiftKey||e.altKey||e.ctrlKey||e.button!==0)return
        if(location.hash===a.hash){e.preventDefault();read()}
        else window.addEventListener('hashchange',read,{once:true})
      }
      group.append(a)
    }
    row.append(group)
    periods.append(row)
  }
})
