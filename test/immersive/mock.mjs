// Isolated visual experiment. No input path or real review is accepted.
import {mkdirSync,writeFileSync,lstatSync} from 'node:fs'
import {resolve} from 'node:path'
import {offline} from '../../scripts/exhibit/offline.js'
import {exhibitSample} from '../exhibit-sample.js'
import {groupedSample} from '../groups-sample.js'
import {tables} from '../../src/model.js'
const out='.local/simulation'
mkdirSync(out,{recursive:true,mode:0o700})
if(!lstatSync('.local').isDirectory()||!lstatSync(out).isDirectory())throw Error('Expected a local directory')
const clean=[]
const t={after:f=>clean.push(f)}
try {
  const first=exhibitSample(t)
  const {data,pkg}=first
  const original=structuredClone({data,records:pkg.records,claims:pkg.allowedClaims})
  for(const table of tables)data[table]=[]
  pkg.records=[]
  pkg.allowedClaims=[]
  const topics=[
    ['潮声','Tides','Marea','汐音','海潮退去时，留在石隙间的声音。','The sound of a receding tide between stones.'],
    ['星图','Stars','Luma','星笺','刻在陶片上的夜空图案。','A night sky traced on a piece of pottery.'],
    ['灯影','Lanterns','Soli','烛迹','灯火投在纸窗上的轮廓。','The outline of a lamp against a paper window.'],
    ['风信','Winds','Aeri','风书','用来辨别季节的第一阵风。','A wind that marks the change of season.'],
    ['雾港','Harbours','Nava','泊湾','晨雾散去时才看得见的港湾。','A harbour revealed as the morning fog lifts.']
  ]
  topics.forEach(([zh,en,term,other,desc,definition],i)=>{
    const ids=new Set(original.records.map(g=>g.id))
    const {data:d,claims,records}=JSON.parse(JSON.stringify(original,(_,v)=>ids.has(v)?v+'.'+i:v))
    d.concepts[0].labels={zh,en}
    d.forms[0].text=term
    d.forms[1].text=other
    d.senses[0].definition={zh:desc,en:definition}
    d.senses[1].definition={zh:'模拟译名「'+other+'」。',en:'A fictional equivalent, '+other+'.'}
    for(const [j,item] of [d.attestations[0],d.relations[0],d.attestations[1]].entries()){
      const n=1024+i*83+(i?j*48:0)
      item.date={lo:n,hi:n,label:String(n),precision:'exact',basis:'模拟文献',note:'虚构年表'}
    }
    d.relations[0].rationale='模拟文献中的一组对译，仅供测试。'
    if(i===0){
      // Exact directed comparison, including two distinct citations from one source.
      const a='a.3.0',f='f.3.0',e='e.4.0',r='r.2.0',sense='s.3.0'
      const grant=id=>records.find(g=>g.id===id)
      d.forms.push({...d.forms[1],id:f,text:'潮吟'})
      d.senses.push({...d.senses[1],id:sense,definition:{zh:'模拟译名「潮吟」。',en:'A fictional equivalent, 潮吟.'}})
      d.attestations.push({...d.attestations[1],id:a,formId:f,senseId:sense})
      d.evidence.push({...d.evidence[2],id:e,locator:'虚构条目 4'})
      d.relations.push({...d.relations[0],id:r,to:a,support:[e]})
      records.push({...grant('f.2.0'),id:f},{...grant('s.2.0'),id:sense},
        {...grant('a.2.0'),id:a,dependencies:[f,sense,'e.2.0']},
        {...grant('e.3.0'),id:e,locator:'虚构条目 4'},
        {...grant('r.1.0'),id:r,to:a,dependencies:['a.1.0',a,e]})
      claims.push(a,r)
      for(const row of records)row.requiredBy=[]
      for(const id of claims){
        const g=grant(id)
        if(g.table==='relations'){
          g.showTogether=['a.1.0','a.2.0',a,'e.3.0',e]
          g.limit='只表示模拟文献中的一项选择。'
        }else g.limit='模拟文献中的词形。'
        const closure=new Set([id])
        for(const key of closure){
          const v=grant(key)
          v.requiredBy.push(id)
          for(const k of [...v.dependencies,...v.showTogether||[]])closure.add(k)
        }
        g.displayClosure=[...closure]
      }
      first.config.comparisons=[{version:data.datasetVersion,choices:[{id:'r.1.0',anchor:'e.3.0'},{id:r,anchor:e}]}]
    }
    for(const table of tables)data[table].push(...d[table])
    pkg.records.push(...records)
    pkg.allowedClaims.push(...claims)
  })
  const args=first.lock()
  const extra=groupedSample(t,first.config.manifestHash)
  extra.data.concepts[0].labels={zh:'纹记',en:'Marks'}
  extra.data.forms[1].text='印纹'
  extra.data.forms[2].text='刻痕'
  for(const pair of extra.data.relations)pair.date.label='不晚于 140（模拟）'
  const files=offline(...args,extra.seal(),'simulation')
  for(const [name,body] of files)writeFileSync(out+'/'+name,body,{mode:0o600})
  console.log(resolve(out,'index.html'))
} finally { for(const cleanup of clean)cleanup() }
